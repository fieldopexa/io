(() => {
  const panel = document.getElementById('inventory-view-instawin');
  const assets = document.getElementById('panel-inventory');
  if (!panel || !assets) return;

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(label, action) {
    const node = element('button', label);
    node.type = 'button';
    node.className = 'btn-secondary';
    node.addEventListener('click', action);
    return node;
  }

  const status = panel.querySelector('[role="status"]');
  const search = panel.querySelector('input[type="search"]');
  const results = panel.querySelector('.instawin-directory');
  const details = panel.querySelector('.instawin-details');
  const count = panel.querySelector('.instawin-count');
  const retry = panel.querySelector('.instawin-retry');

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

  function table(container, caption, headers) {
    const wrapper = element('div');
    wrapper.className = 'table-scroll';
    const grid = element('table');
    grid.className = 'mini-table';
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
    const outlets = session.outlets.filter(outlet => {
      const identifiers = Array.isArray(outlet.data.terminalNames) ? outlet.data.terminalNames : [];
      return [outlet.id, outlet.data.siteName, ...identifiers]
        .some(value => String(value ?? '').toLowerCase().includes(term));
    });
    count.textContent = outlets.length + (term ? ' matching' : '') + (outlets.length === 1 ? ' outlet' : ' outlets');
    if (!outlets.length) {
      results.append(element('p', term ? 'No matching outlets.' : 'No outlets have been imported yet.'));
      return;
    }
    const rows = table(results, 'Outlet directory', ['Outlet Code', 'Site Name', '']);
    for (const outlet of outlets) {
      const row = rows.insertRow();
      row.insertCell().textContent = outlet.id;
      row.insertCell().textContent = outlet.data.siteName || '—';
      const open = button('View details', () => openOutlet(outlet, term));
      open.setAttribute('aria-label', 'View details for ' + outlet.id);
      row.insertCell().append(open);
    }
  }

  async function openOutlet(outlet, term) {
    const active = session;
    const view = element('section');
    details.replaceChildren(view);
    const heading = element('h3', outlet.id + (outlet.data.siteName ? ' · ' + outlet.data.siteName : ''));
    heading.tabIndex = -1;
    view.append(heading);
    heading.focus();
    siteDetails(view, outlet);
    const loading = element('p', 'Loading account details…');
    view.append(loading);
    try {
      const { backoffice, terminals } = await apiPost('instawinAccounts', { outletCode: outlet.id }, { authRequest: true });
      if (session !== active || !view.isConnected) return;
      loading.remove();
      const roles = ['Operator', 'Cashier', 'Finance'];
      const accounts = backoffice;
      const operators = table(view, 'Domain Account', ['Role', 'Username', 'Password']);
      const orderedRoles = new Map(roles.map((role, index) => [role.toLowerCase(), index]));
      accounts.sort((a, b) => (orderedRoles.get(a.role.toLowerCase()) ?? roles.length)
        - (orderedRoles.get(b.role.toLowerCase()) ?? roles.length));
      if (!accounts.length) view.append(element('p', 'No backoffice accounts imported.'));
      for (const account of accounts) {
        const row = operators.insertRow();
        row.insertCell().textContent = account.role;
        field(row.insertCell(), 'Username', account.username);
        field(row.insertCell(), 'Password', account.password, true);
      }

      const filter = element('input');
      filter.type = 'search';
      filter.placeholder = 'Find a terminal';
      filter.setAttribute('aria-label', 'Find a terminal');
      view.append(filter);
      const rows = table(view, 'Machine Account', ['Terminal', 'Site', 'Machine', 'Password', 'Actions']);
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
          field(row.insertCell(), 'Site ID', siteId);
          field(row.insertCell(), 'Machine ID', machineId);
          field(row.insertCell(), 'Password', password, true);
          const actions = row.insertCell();
          field(actions, 'Username', username);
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
  function syncView() {
    if (!panel.classList.contains('active') || !assets.classList.contains('active')) {
      session = undefined;
      results.replaceChildren();
      details.replaceChildren();
      search.value = '';
      count.textContent = '';
      status.textContent = '';
      retry.hidden = true;
      return;
    }
    if (session) return;
    const active = {};
    session = active;
    status.textContent = 'Checking your Instawin access…';
    search.disabled = true;
    retry.hidden = true;
    void connectAccounts(active);
  }

  retry.addEventListener('click', () => {
    session = undefined;
    syncView();
  });

  const observer = new MutationObserver(syncView);
  for (const target of [panel, assets]) observer.observe(target, { attributes: true, attributeFilter: ['class'] });
  syncView();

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
      status.textContent = active.outlets.length ? '' : 'No outlets have been imported yet.';
      search.disabled = false;
      searchOutlets();
      retry.hidden = true;
    } catch (error) {
      if (session !== active) return;
      const message = error?.message || '';
      status.textContent = /unknown action|invalid action|unsupported action|pending secure FSM login/i.test(message)
        ? 'Account Details will be available after secure FSM login setup.'
        : message || 'Could not connect to Instawin. Try again.';
      retry.hidden = false;
    }
  }

})();
