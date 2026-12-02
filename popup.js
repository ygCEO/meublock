const hostEl = document.getElementById('host');
const enabledEl = document.getElementById('enabled');
const countEl = document.getElementById('count');
const listEl = document.getElementById('list');
const listTitleEl = document.getElementById('listTitle');

function normalizeHost(host) {
  return host.toLowerCase().replace(/^www\./, '');
}

function isAllowed(allow, host) {
  return allow.some((entry) => host === entry || host.endsWith(`.${entry}`));
}

async function getAllowlist() {
  const { allow = [] } = await chrome.storage.sync.get('allow');
  return allow;
}

function renderList(allow) {
  listTitleEl.hidden = allow.length === 0;
  listEl.replaceChildren(
    ...allow.map((entry) => {
      const item = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = entry;
      const remove = document.createElement('button');
      remove.textContent = 'remover';
      remove.addEventListener('click', async () => {
        const next = (await getAllowlist()).filter((other) => other !== entry);
        await chrome.storage.sync.set({ allow: next });
        init();
      });
      item.append(name, remove);
      return item;
    })
  );
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const allow = await getAllowlist();
  renderList(allow);

  let url = null;
  try {
    url = new URL(tab.url);
  } catch {
    // tab.url is missing on pages the extension cannot access
  }
  if (!url || !/^https?:$/.test(url.protocol)) {
    document.getElementById('current').hidden = true;
    document.getElementById('unsupported').hidden = false;
    return;
  }

  const host = normalizeHost(url.hostname);
  hostEl.textContent = host;
  enabledEl.checked = !isAllowed(allow, host);

  const key = `count:${tab.id}`;
  const stored = await chrome.storage.session.get(key);
  const count = stored[key] || 0;
  countEl.textContent = count
    ? `${count} tentativa(s) bloqueada(s) nesta página.`
    : 'Nenhuma tentativa bloqueada nesta página.';

  enabledEl.onchange = async () => {
    const current = await getAllowlist();
    const next = enabledEl.checked
      ? current.filter((entry) => !(host === entry || host.endsWith(`.${entry}`)))
      : [...current, host];
    await chrome.storage.sync.set({ allow: next });
    // Content scripts only change on the next load, so reload to apply now.
    setTimeout(() => chrome.tabs.reload(tab.id), 300);
    renderList(next);
  };
}

init();
