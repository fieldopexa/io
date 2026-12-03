(() => {
  const desktop = document.querySelector('.tab[data-tab="chat"]');
  const mobile = document.querySelector('[data-mobile-tab="chat"]');
  if (!desktop && !mobile) return;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
  }

  const dialog = element('dialog');
  dialog.setAttribute('aria-labelledby', 'instawin-title');
  dialog.style.cssText = 'width:min(48rem,92vw);max-height:85vh;padding:1.25rem;border:1px solid #8a929e;border-radius:12px;overflow:auto;color:CanvasText;background:Canvas';
  const title = element('h2', 'Instawin Premium');
  title.id = 'instawin-title';
  const status = element('p');
  status.setAttribute('role', 'status');
  const search = element('input');
  search.type = 'search';
  search.placeholder = 'Search outlet code, site name or terminal';
  search.setAttribute('aria-label', search.placeholder);
  search.style.width = '100%';
  const results = element('section');
  const details = element('section');
  const dashboard = element('section');
  const card = button('', openAccounts);
  card.style.cssText = 'display:grid;gap:.4rem;width:100%;padding:1rem;text-align:left;border:1px solid #8a929e;border-radius:10px;background:Canvas;color:CanvasText;font:inherit;cursor:pointer';
  card.append(element('strong', 'Account Details'),
    element('span', 'Find site details, Operator, Cashier, Finance and terminal accounts.'));
  dashboard.append(card);

  const accounts = element('section');
  const back = button('Back to Instawin Premium', showDashboard);
  accounts.append(back, element('h3', 'Account Details'), status, search, results, details);
  accounts.hidden = true;
  dialog.append(title, button('Close', () => dialog.close()), dashboard, accounts);
  document.body.append(dialog);

  let session;
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = 'Copied.';
    } catch {
      status.textContent = 'Clipboard access was denied.';
    }
  }

  function field(container, label, value, secret = false) {
    if (typeof value !== 'string' || !value) return;
    const line = element('div');
    const text = element('span', secret ? '••••••••' : value);
    line.append(element('strong', label + ' '), text, ' ');
    if (secret) {
      const toggle = button('Show', () => {
        const show = toggle.textContent === 'Show';
        text.textContent = show ? value : '••••••••';
        toggle.textContent = show ? 'Hide' : 'Show';
        toggle.setAttribute('aria-pressed', String(show));
      });
      toggle.setAttribute('aria-pressed', 'false');
      line.append(toggle, ' ');
    }
    line.append(button('Copy', () => copy(value)));
    container.append(line);
  }

  function editableField(container, label, value, outlet, term, edit) {
    const secret = edit.field === 'Password';
    field(container, label, value, secret);
    if (!session?.canEdit) return;
    const form = element('form');
    form.hidden = true;
    const input = element('input');
    input.type = secret ? 'password' : 'text';
    input.autocomplete = 'off';
    input.maxLength = 1000;
    input.setAttribute('aria-label', 'New ' + label);
    if (!secret) input.value = value || '';
    const save = element('button', 'Save');
    save.type = 'submit';
    form.append(input, save, button('Cancel', () => {
      form.hidden = true;
      input.value = secret ? '' : value || '';
      toggle.focus();
    }));
    const toggle = button('Edit ' + label, () => {
      form.hidden = false;
      input.focus();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (save.disabled) return;
      if (!input.value && !window.confirm('Clear this account field?')) return;
      save.disabled = true;
      try {
        await apiPost('instawinAccounts', { outletCode: outlet.id, edit: { ...edit, value: input.value } }, { authRequest: true });
        if (!form.isConnected) return;
        status.textContent = 'Account updated.';
        await openOutlet(outlet, term);
      } catch (error) {
        if (form.isConnected) status.textContent = error?.message || 'Could not save the account.';
      } finally {
        save.disabled = false;
      }
    });
    container.append(toggle, form);
  }

  function table(container, caption, headers) {
    const wrapper = element('div');
    wrapper.style.overflowX = 'auto';
    const grid = element('table');
    grid.style.width = '100%';
    grid.append(element('caption', caption));
    const head = grid.createTHead().insertRow();
    for (const label of headers) {
      const column = element('th', label);
      column.scope = 'col';
      head.append(column);
    }
    wrapper.append(grid);
    container.append(wrapper);
    return grid.createTBody();
  }

  function siteDetails(view, outlet) {
    const { siteId, siteName, domain, platforms, category, aioName } = outlet.data;
    const rows = table(view, 'Site Details', ['Field', 'Value']);
    for (const [label, value] of [
      ['ID', siteId], ['Branch Code', outlet.id], ['Site Name', siteName], ['Domain', domain],
      ['Platforms', Array.isArray(platforms) ? platforms.join(', ') : platforms],
      ['Category', category], ['AIO Name', aioName]
    ]) {
      const row = rows.insertRow();
      const heading = element('th', label);
      heading.scope = 'row';
      row.append(heading);
      const cell = row.insertCell();
      if (label === 'ID' && typeof value === 'string' && value) field(cell, label, value);
      else cell.textContent = value || '—';
    }
  }

  function searchOutlets() {
    results.replaceChildren();
    details.replaceChildren();
    if (!session?.outlets) return;
    const term = search.value.trim().toLowerCase();
    for (const outlet of session.outlets) {
      const identifiers = Array.isArray(outlet.data.terminalNames) ? outlet.data.terminalNames : [];
      if (![outlet.id, outlet.data.siteName, ...identifiers].some(value => String(value ?? '').toLowerCase().includes(term))) continue;
      const row = element('div');
      row.append(button(outlet.id + ' · ' + (outlet.data.siteName || ''), () => openOutlet(outlet, term)));
      results.append(row);
    }
    if (!results.children.length) results.append(element('p', 'No matching outlets.'));
  }

  async function openOutlet(outlet, term) {
    const active = session;
    const view = element('section');
    details.replaceChildren(view);
    view.append(element('h3', outlet.id + ' · ' + (outlet.data.siteName || '')));
    siteDetails(view, outlet);
    const loading = element('p', 'Loading account details…');
    view.append(loading);
    try {
      const { backoffice, terminals } = await apiPost('instawinAccounts', { outletCode: outlet.id }, { authRequest: true });
      if (session !== active || !view.isConnected) return;
      loading.remove();
      const roles = ['Operator', 'Cashier', 'Finance'];
      const accounts = active.canEdit ? roles.map(role =>
        backoffice.find(account => account.role.toLowerCase() === role.toLowerCase()) || { role }
      ) : backoffice;
      const operators = table(view, 'Domain Operators', ['Role', 'Username', 'Password']);
      const orderedRoles = new Map(roles.map((role, index) => [role.toLowerCase(), index]));
      accounts.sort((a, b) => (orderedRoles.get(a.role.toLowerCase()) ?? roles.length)
        - (orderedRoles.get(b.role.toLowerCase()) ?? roles.length));
      if (!accounts.length) view.append(element('p', 'No backoffice accounts imported.'));
      for (const account of accounts) {
        const row = operators.insertRow();
        row.insertCell().textContent = account.role;
        editableField(row.insertCell(), 'Username', account.username, outlet, term, { role: account.role, field: 'Username' });
        editableField(row.insertCell(), 'Password', account.password, outlet, term, { role: account.role, field: 'Password' });
      }

      const filter = element('input');
      filter.type = 'search';
      filter.placeholder = 'Find a terminal';
      filter.setAttribute('aria-label', 'Find a terminal');
      view.append(filter);
      const rows = table(view, 'Machine Passwords', ['Terminal', 'Site', 'Machine', 'Password', 'Actions']);
      const empty = element('p', 'No matching terminals.');
      view.append(empty);
      const terminalDocs = terminals;
      terminalDocs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      if (term && terminalDocs.some(terminal => terminal.name.toLowerCase().includes(term))) filter.value = term;

      function renderTerminals() {
        rows.replaceChildren();
        for (const terminal of terminalDocs) {
          const { name, siteId, machineId, username, password } = terminal;
          if (!name.toLowerCase().includes(filter.value.trim().toLowerCase())) continue;
          const row = rows.insertRow();
          row.insertCell().textContent = name;
          editableField(row.insertCell(), 'Site ID', siteId, outlet, term, { terminal: name, field: 'Site ID' });
          editableField(row.insertCell(), 'Machine ID', machineId, outlet, term, { terminal: name, field: 'Machine ID' });
          editableField(row.insertCell(), 'Password', password, outlet, term, { terminal: name, field: 'Password' });
          const actions = row.insertCell();
          editableField(actions, 'Username', username, outlet, term, { terminal: name, field: 'Username' });
          const values = [siteId, machineId, username, password].filter(value => typeof value === 'string' && value);
          if (values.length) actions.append(button('Copy all', () => copy(values.join('\n'))));
        }
        empty.hidden = rows.rows.length > 0;
      }
      filter.addEventListener('input', renderTerminals);
      renderTerminals();
    } catch {
      loading.textContent = 'Account details could not be loaded. Check your access and try again.';
    }
  }

  search.addEventListener('input', searchOutlets);
  function showDashboard() {
    session = undefined;
    results.replaceChildren();
    details.replaceChildren();
    search.value = '';
    status.textContent = '';
    accounts.hidden = true;
    dashboard.hidden = false;
    if (dialog.open) card.focus();
  }

  dialog.addEventListener('close', () => {
    if (!dialog.open) showDashboard();
  });

  function open() {
    if (dialog.open) return;
    showDashboard();
    dialog.showModal();
    card.focus();
  }

  function openAccounts() {
    if (session) return;
    dashboard.hidden = true;
    accounts.hidden = false;
    back.focus();
    const active = {};
    session = active;
    status.textContent = 'Checking your Instawin access…';
    search.disabled = true;
    void connectAccounts(active);
  }

  async function connectAccounts(active) {
    if (session !== active) return;
    try {
      if (typeof currentUser === 'undefined' || !currentUser?.username) {
        status.textContent = 'Sign in to FSM first.';
        return;
      }
      const response = await apiPost('instawinAccounts', {}, { authRequest: true });
      if (session !== active) return;
      if (!Array.isArray(response.outlets)) {
        status.textContent = 'Account Details will be available after secure FSM login setup.';
        return;
      }
      active.outlets = response.outlets;
      active.canEdit = response.canEdit === true;
      status.textContent = active.outlets.length ? '' : 'No outlets have been imported yet.';
      search.disabled = false;
      searchOutlets();
      search.focus();
    } catch (error) {
      if (session !== active) return;
      const message = error?.message || '';
      status.textContent = /unknown action|invalid action|unsupported action|pending secure FSM login/i.test(message)
        ? 'Account Details will be available after secure FSM login setup.'
        : message || 'Could not connect to Instawin. Go back and try again.';
    }
  }

  if (desktop) {
    const item = button('Instawin Premium', open);
    item.className = desktop.className;
    desktop.after(item);
  }
  if (mobile) {
    const item = button('Instawin Premium', open);
    item.className = mobile.className;
    mobile.after(item);
  }
})();
