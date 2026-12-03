// In Api.gs, immediately after var user = requireSession_(body.token):
// if (action === 'instawinAccounts') return json_(instawinAccounts_(user, body));
// Set INSTAWIN_SHEET_ID to the private workbook ID and add INSTAWIN_AUTH_READY only after securing FSM authentication.

function instawinAccounts_(user, body) {
  const canEdit = user.role === 'management';
  if (user.role !== 'fse' && !canEdit) throw new Error('Your FSM account does not have Instawin access.');

  if (PropertiesService.getScriptProperties().getProperty('INSTAWIN_AUTH_READY') !== 'true') {
    throw new Error('Instawin access is pending secure FSM login setup.');
  }
  const sheetId = (PropertiesService.getScriptProperties().getProperty('INSTAWIN_SHEET_ID') || '').trim();
  if (!sheetId) throw new Error('Instawin account storage is not configured.');
  const ss = SpreadsheetApp.openById(sheetId);

  if (body.edit) {
    if (!canEdit) throw new Error('Only Management can edit Instawin accounts.');
    return instawinEdit_(ss, body.outletCode, body.edit);
  }

  const outlets = instawinRows_(ss, 'Instawin Outlets', [
    'Outlet Code', 'Site Name', 'Operator Username', 'Operator Password',
    'Cashier Username', 'Cashier Password', 'Finance Username', 'Finance Password',
    'Site ID', 'Domain', 'Platforms', 'Category', 'AIO Name'
  ]);
  const terminals = instawinRows_(ss, 'Instawin Terminals', [
    'Outlet Code', 'Terminal', 'Site ID', 'Machine ID', 'Password', 'Username'
  ]);
  const outletCode = String(body.outletCode || '').trim().toUpperCase();
  if (!outletCode) {
    const names = new Map();
    for (const terminal of terminals) {
      const code = terminal['Outlet Code'].trim().toUpperCase();
      if (!names.has(code)) names.set(code, []);
      names.get(code).push(terminal.Terminal);
    }
    return { status: 'ok', canEdit, outlets: outlets.map(row => {
      const id = row['Outlet Code'].trim().toUpperCase();
      return { id, data: {
        siteName: row['Site Name'], siteId: row['Site ID'], domain: row.Domain,
        platforms: row.Platforms, category: row.Category, aioName: row['AIO Name'],
        terminalNames: names.get(id) || []
      }};
    })};
  }

  const outlet = outlets.find(row => row['Outlet Code'].trim().toUpperCase() === outletCode);
  if (!outlet) throw new Error('Outlet not found.');
  const backoffice = ['Operator', 'Cashier', 'Finance'].map(role => ({
    role, username: outlet[role + ' Username'], password: outlet[role + ' Password']
  })).filter(account => account.username || account.password);

  return { status: 'ok', backoffice, terminals: terminals
    .filter(row => row['Outlet Code'].trim().toUpperCase() === outletCode && row.Terminal)
    .map(row => ({
      name: row.Terminal, siteId: row['Site ID'], machineId: row['Machine ID'],
      username: row.Username, password: row.Password
    })) };
}

function instawinRows_(ss, name, fields) {
  const sheet = ss.getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  const [header, ...rows] = sheet.getDataRange().getDisplayValues();
  const byHeader = new Map(header.map((label, index) => [label.trim().toLowerCase(), index]));
  if (!byHeader.has('outlet code')) throw new Error('Missing Outlet Code column in ' + name + '.');
  return rows.map(row => Object.fromEntries(fields.map(field =>
    [field, row[byHeader.get(field.toLowerCase())] || '']
  ))).filter(row => row['Outlet Code'].trim());
}

function instawinEdit_(ss, outletCode, edit) {
  const code = String(outletCode || '').trim().toUpperCase();
  const terminal = String(edit.terminal || '');
  const role = String(edit.role || '');
  const field = String(edit.field || '');
  if (!code || typeof edit.value !== 'string' || edit.value.length > 1000 || /[\r\n]/.test(edit.value)) {
    throw new Error('Invalid account value.');
  }
  const fields = terminal ? ['Site ID', 'Machine ID', 'Username', 'Password'] : ['Username', 'Password'];
  if (!fields.includes(field) || (!terminal && !['Operator', 'Cashier', 'Finance'].includes(role))) {
    throw new Error('Invalid account field.');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = ss.getSheetByName(terminal ? 'Instawin Terminals' : 'Instawin Outlets');
    if (!sheet) throw new Error('Account worksheet is missing.');
    const [header, ...rows] = sheet.getDataRange().getDisplayValues();
    const labels = header.map(label => label.trim().toLowerCase());
    const branch = labels.indexOf('outlet code');
    const machine = labels.indexOf('terminal');
    const target = (terminal ? field : role + ' ' + field).toLowerCase();
    const matches = rows.map((row, index) => ({ row, index })).filter(({ row }) =>
      String(row[branch] || '').trim().toUpperCase() === code && (!terminal || row[machine] === terminal)
    );
    if (matches.length !== 1) throw new Error('Account record is missing or duplicated.');
    let column = labels.indexOf(target);
    if (column < 0) {
      column = header.length;
      if (column >= sheet.getMaxColumns()) sheet.insertColumnAfter(column);
      sheet.getRange(1, column + 1).setValue(terminal ? field : role + ' ' + field);
    }
    const cell = sheet.getRange(matches[0].index + 2, column + 1);
    if (edit.value === '') cell.clearContent();
    else cell.setRichTextValue(SpreadsheetApp.newRichTextValue().setText(edit.value).build());
    SpreadsheetApp.flush();
    return { status: 'ok' };
  } finally {
    lock.releaseLock();
  }
}
