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
    element('span', 'Find outlet, Operator, Finance and terminal accounts.'));
  dashboard.append(card);

  const accounts = element('section');
  const back = button('Back to Instawin Premium', showDashboard);
  accounts.append(back, element('h3', 'Account Details'), status, search, results, details);
  accounts.hidden = true;
  dialog.append(title, button('Close', () => dialog.close()), dashboard, accounts);
  document.body.append(dialog);

  let session;
  let cleanup = Promise.resolve();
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
    const loading = element('p', 'Loading account details…');
    view.append(loading);
    const { db, sdk } = active;
    const path = ['instawinOutlets', outlet.id];
    try {
      const [backoffice, terminals] = await Promise.all([
        sdk.getDocsFromServer(sdk.collection(db, ...path, 'backoffice')),
        sdk.getDocsFromServer(sdk.collection(db, ...path, 'terminals'))
      ]);
      if (session !== active || !view.isConnected) return;
      loading.remove();
      view.append(element('h4', 'Backoffice accounts'));
      if (backoffice.empty) view.append(element('p', 'No backoffice accounts imported.'));
      for (const account of backoffice.docs) {
        const data = account.data();
        view.append(element('h5', data.role || account.id));
        field(view, 'Username', data.username);
        field(view, 'Password', data.password, true);
      }
      view.append(element('h4', 'Terminal accounts'));
      const filter = element('input');
      filter.type = 'search';
      filter.placeholder = 'Find a terminal';
      filter.setAttribute('aria-label', 'Find a terminal');
      const rows = element('div');
      const terminalDocs = [...terminals.docs].sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
      if (term && terminalDocs.some(doc => String(doc.data().name || doc.id).toLowerCase().includes(term))) filter.value = term;
      function renderTerminals() {
        rows.replaceChildren();
        for (const terminal of terminalDocs) {
          const data = terminal.data();
          const name = String(data.name || terminal.id);
          if (!name.toLowerCase().includes(filter.value.trim().toLowerCase())) continue;
          const entry = element('details');
          entry.append(element('summary', name));
          field(entry, 'Site ID', data.siteId);
          field(entry, 'Machine ID', data.machineId);
          field(entry, 'Username', data.username);
          field(entry, 'Password', data.password, true);
          const values = [data.siteId, data.machineId, data.username, data.password].filter(value => typeof value === 'string' && value);
          if (values.length) entry.append(button('Copy terminal credentials', () => copy(values.join('\n'))));
          rows.append(entry);
        }
        if (!rows.children.length) rows.append(element('p', 'No matching terminals.'));
        if (rows.children.length === 1 && rows.firstElementChild.tagName === 'DETAILS') rows.firstElementChild.open = true;
      }
      filter.addEventListener('input', renderTerminals);
      view.append(filter, rows);
      renderTerminals();
    } catch {
      loading.textContent = 'Account details could not be loaded. Check your access and try again.';
    }
  }

  search.addEventListener('input', searchOutlets);
  function showDashboard() {
    const previous = session;
    session = undefined;
    results.replaceChildren();
    details.replaceChildren();
    search.value = '';
    status.textContent = '';
    accounts.hidden = true;
    dashboard.hidden = false;
    if (previous) {
      cleanup = previous.connection.then(async () => {
        if (previous.auth) await previous.signOut(previous.auth);
      }).catch(() => {});
    }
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
    active.connection = cleanup.then(() => connectAccounts(active));
  }

  async function connectAccounts(active) {
    if (session !== active) return;
    try {
      if (typeof currentUser === 'undefined' || !currentUser?.username) {
        status.textContent = 'Sign in to FSM first.';
        return;
      }
      const [app, auth, sdk] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js')
      ]);
      const firebaseApp = app.getApps().find(value => value.name === 'fsm-instawin')
        || app.initializeApp(window.FSM_CHAT_FIREBASE_CONFIG, 'fsm-instawin');
      const instance = auth.getAuth(firebaseApp);
      await auth.setPersistence(instance, auth.inMemoryPersistence);
      if (session !== active) return;
      const response = await apiPost('chatSSO', {});
      if (session !== active) return;
      Object.assign(active, { auth: instance, signOut: auth.signOut });
      await auth.signInWithCustomToken(instance, response.customToken);
      if (session !== active) return;
      Object.assign(active, { sdk, db: sdk.getFirestore(firebaseApp) });
      const snapshot = await sdk.getDocsFromServer(sdk.collection(active.db, 'instawinOutlets'));
      if (session !== active) return;
      active.outlets = snapshot.docs.map(doc => ({ id: doc.id, data: doc.data() }));
      status.textContent = active.outlets.length ? '' : 'No outlets have been imported yet.';
      search.disabled = false;
      searchOutlets();
      search.focus();
    } catch (error) {
      if (session === active) status.textContent = error?.code === 'permission-denied'
        ? 'Your FSM account does not have Instawin access.'
        : 'Could not connect to Instawin. Go back and try again.';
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
