// Хранит статус по каждой вкладке и рисует значок на иконке расширения:
//   ✓ (зелёный)  — баннер принят автоматически
//   !  (красный) — найден подозрительный баннер, НЕ принят

const key = (tabId) => 'tab_' + tabId;

function computeState(events) {
  let lastSusp = -1, lastOk = -1;
  events.forEach((e, i) => {
    if (e.status === 'suspicious') lastSusp = i;
    if (e.status === 'accepted' || e.status === 'manual') lastOk = i;
  });
  if (lastSusp > -1 && !events.slice(lastSusp + 1).some((e) => e.status === 'manual')) return 'suspicious';
  if (lastOk > -1) return 'accepted';
  return 'none';
}

async function updateBadge(tabId, events) {
  const state = computeState(events);
  const text = state === 'suspicious' ? '!' : state === 'accepted' ? '✓' : '';
  const color = state === 'suspicious' ? '#dc2626' : '#16a34a';
  try {
    await chrome.action.setBadgeText({ tabId, text });
    if (text) await chrome.action.setBadgeBackgroundColor({ tabId, color });
  } catch (_) { /* вкладка уже закрыта */ }
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type !== 'report' || !sender.tab) return;
  const tabId = sender.tab.id;
  chrome.storage.session.get(key(tabId)).then((o) => {
    const s = o[key(tabId)] || { host: msg.host, events: [] };
    s.host = msg.host;
    s.events.push({
      status: msg.status,
      cmp: msg.cmp,
      reasons: msg.reasons || [],
      time: Date.now(),
    });
    s.events = s.events.slice(-15);
    chrome.storage.session.set({ [key(tabId)]: s });
    updateBadge(tabId, s.events);
  });
});

// Новая страница во вкладке — сбрасываем статус
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (info.status === 'loading' && info.url) {
    chrome.storage.session.remove(key(tabId));
    chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(key(tabId)));
