// Runs in the extension's isolated world at document_start, top frame only.
// 1. Cancels script-initiated redirects to login pages that happen without a
//    user gesture (the "open article -> thrown at a login screen" trap).
// 2. Hides the legacy Google One Tap container.
// 3. Relays block events to the service worker for the toolbar badge.
(() => {
  if (window.top !== window) return;

  const LOGIN_HOST =
    /^(login|logon|signin|sign-in|sso|auth|oauth|accounts?|identity|idp|passport|appleid|entrar|acesso)[.-]|(^|\.)auth0\.com$/i;
  const LOGIN_PATH =
    /\/(login|log-in|logon|signin|sign-in|sign_in|entrar|authorize|oauth2?|sso|authentication|auth)(\/|\.|$)/i;

  function isLoginUrl(raw) {
    let url;
    try {
      url = new URL(raw, location.href);
    } catch {
      return false;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return LOGIN_HOST.test(url.hostname) || LOGIN_PATH.test(url.pathname);
  }

  function send(message) {
    try {
      chrome.runtime.sendMessage(message).catch(() => {});
    } catch {
      // Extension was reloaded; this page keeps the old script. Ignore.
    }
  }

  document.addEventListener('meublock:blocked', () => send({ type: 'blocked' }));

  const style = document.createElement('style');
  style.textContent =
    '#credential_picker_container, #credential_picker_iframe { display: none !important; }';
  (document.head || document.documentElement).appendChild(style);

  if (!window.navigation) return;

  // A page that already is a login page may move freely between login steps.
  const startedOnLogin = isLoginUrl(location.href);

  navigation.addEventListener('navigate', (event) => {
    if (startedOnLogin || !event.cancelable) return;
    if (event.hashChange || event.destination.sameDocument) return;
    if (event.navigationType !== 'push' && event.navigationType !== 'replace') return;
    if (event.userInitiated || navigator.userActivation.isActive) return;

    const target = event.destination.url;
    if (!isLoginUrl(target)) return;

    event.preventDefault();
    send({ type: 'blocked' });
    showToast(target);
  });

  let toastHost = null;

  function showToast(target) {
    if (toastHost) toastHost.remove();
    toastHost = document.createElement('div');
    toastHost.style.cssText = 'all: initial; position: fixed; z-index: 2147483647; right: 16px; bottom: 16px;';
    const root = toastHost.attachShadow({ mode: 'closed' });

    const css = document.createElement('style');
    css.textContent = `
      .box { font: 13px/1.4 system-ui, sans-serif; color: #f4f4f5; background: #18181b;
             border: 1px solid #3f3f46; border-radius: 10px; padding: 12px 14px; max-width: 320px;
             box-shadow: 0 6px 24px rgba(0,0,0,.35); }
      .title { font-weight: 600; margin-bottom: 4px; }
      .dest { color: #a1a1aa; word-break: break-all; margin-bottom: 10px; }
      .row { display: flex; gap: 8px; flex-wrap: wrap; }
      button { font: inherit; cursor: pointer; border-radius: 6px; padding: 5px 10px;
               border: 1px solid #52525b; background: #27272a; color: inherit; }
      button:hover { background: #3f3f46; }
      button.close { margin-left: auto; }
    `;

    const box = document.createElement('div');
    box.className = 'box';

    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = 'MeuBlock: redirecionamento para login bloqueado';

    const dest = document.createElement('div');
    dest.className = 'dest';
    dest.textContent = new URL(target, location.href).hostname;

    const row = document.createElement('div');
    row.className = 'row';

    const go = document.createElement('button');
    go.textContent = 'Ir para o login';
    go.addEventListener('click', () => {
      location.href = target; // the click is a user gesture, so the guard lets it through
    });

    const allow = document.createElement('button');
    allow.textContent = 'Permitir neste site';
    allow.addEventListener('click', () => {
      send({ type: 'allow-site', host: location.hostname });
      location.href = target;
    });

    const close = document.createElement('button');
    close.className = 'close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Fechar');
    close.addEventListener('click', () => toastHost.remove());

    row.append(go, allow, close);
    box.append(title, dest, row);
    root.append(css, box);
    document.documentElement.appendChild(toastHost);

    const current = toastHost;
    setTimeout(() => current.remove(), 15000);
  }
})();
