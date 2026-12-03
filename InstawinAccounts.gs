// In Api.gs, immediately after var user = requireSession_(body.token):
// if (action === 'instawinAccounts') return json_(instawinAccounts_(user, body));
// Set INSTAWIN_SHEET_ID to the private workbook ID and INSTAWIN_READERS to the approved FSM usernames.

function instawinAccounts_(user, body) {
  const key = String(user.username || '').trim().toLowerCase();
  const allowed = (PropertiesService.getScriptProperties().getProperty('INSTAWIN_READERS') || '')
    .split(',').map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!key || !allowed.includes(key)) throw new Error('Your FSM account does not have Instawin access.');

  const sheetId = (PropertiesService.getScriptProperties().getProperty('INSTAWIN_SHEET_ID') || '').trim();
  if (!sheetId) throw new Error('Instawin account storage is not configured.');
  const ss = SpreadsheetApp.openById(sheetId);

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
    return { status: 'ok', outlets: outlets.map(row => {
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
