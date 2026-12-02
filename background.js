// Service worker: keeps content-script registration and network rules in sync
// with the per-site allowlist, and maintains the per-tab badge counter.

const ALLOW_RULE_ID = 1000;
const MATCHES = ['http://*/*', 'https://*/*'];
const SCRIPTS = [
  { id: 'meublock-main', js: ['main.js'], world: 'MAIN', allFrames: true },
  { id: 'meublock-guard', js: ['guard.js'], world: 'ISOLATED', allFrames: false },
];

function normalizeHost(host) {
  return String(host || '').toLowerCase().replace(/^www\./, '');
}

async function getAllowlist() {
  const { allow = [] } = await chrome.storage.sync.get('allow');
  return allow;
}

async function applyAllowlist() {
  const allow = await getAllowlist();

  const ids = SCRIPTS.map((script) => script.id);
  const registered = await chrome.scripting.getRegisteredContentScripts({ ids });
  if (registered.length) {
    await chrome.scripting.unregisterContentScripts({ ids: registered.map((script) => script.id) });
  }
  const excludeMatches = allow.flatMap((host) => [`*://${host}/*`, `*://*.${host}/*`]);
  await chrome.scripting.registerContentScripts(
    SCRIPTS.map((script) => ({
      ...script,
      matches: MATCHES,
      ...(excludeMatches.length ? { excludeMatches } : {}),
      runAt: 'document_start',
      persistAcrossSessions: true,
    }))
  );

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [ALLOW_RULE_ID],
    addRules: allow.length
      ? [
          {
            id: ALLOW_RULE_ID,
            priority: 2,
            action: { type: 'allow' },
            condition: {
              urlFilter: '||accounts.google.com/gsi/',
              initiatorDomains: allow,
              resourceTypes: ['sub_frame'],
            },
          },
        ]
      : [],
  });
}

// Registration calls must not overlap (duplicate-id errors), so run them in sequence.
let pending = Promise.resolve();
function scheduleApply() {
  pending = pending.then(applyAllowlist).catch((error) => console.error('MeuBlock:', error));
  return pending;
}

chrome.runtime.onInstalled.addListener(scheduleApply);
chrome.runtime.onStartup.addListener(scheduleApply);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.allow) scheduleApply();
});

async function bumpBadge(tabId) {
  const key = `count:${tabId}`;
  const stored = await chrome.storage.session.get(key);
  const count = (stored[key] || 0) + 1;
  await chrome.storage.session.set({ [key]: count });
  await chrome.action.setBadgeBackgroundColor({ tabId, color: '#b91c1c' });
  await chrome.action.setBadgeText({ tabId, text: String(count) });
}

chrome.runtime.onMessage.addListener((message, sender) => {
  const tabId = sender.tab && sender.tab.id;
  if (message.type === 'blocked' && tabId != null) {
    bumpBadge(tabId).catch(() => {});
  } else if (message.type === 'allow-site') {
    const host = normalizeHost(message.host);
    if (host) {
      getAllowlist().then((allow) => {
        if (!allow.includes(host)) chrome.storage.sync.set({ allow: [...allow, host] });
      });
    }
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'loading') chrome.storage.session.remove(`count:${tabId}`);
});
chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`count:${tabId}`);
});
