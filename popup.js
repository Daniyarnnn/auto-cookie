const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = '';
  try { host = new URL(tab.url).hostname; } catch (_) {}
  $('host').textContent = host || 'Служебная страница';

  // Статус вкладки
  const key = 'tab_' + tab.id;
  const events = ((await chrome.storage.session.get(key))[key] || {}).events || [];
  const box = $('status');
  const susp = events.filter((e) => e.status === 'suspicious');
  const manual = events.some((e) => e.status === 'manual');
  const ok = events.filter((e) => e.status === 'accepted' || e.status === 'manual');

  if (susp.length && !manual) {
    const d = el('div', 'status bad');
    d.appendChild(el('b', null, '⚠ Найден подозрительный баннер — не принят'));
    for (const e of susp) {
      d.appendChild(el('div', null, 'Источник: ' + e.cmp));
      const ul = el('ul');
      e.reasons.forEach((r) => ul.appendChild(el('li', null, r)));
      d.appendChild(ul);
    }
    box.appendChild(d);
  } else if (ok.length) {
    box.appendChild(el('div', 'status ok', '✓ Cookie приняты автоматически (' + ok.map((e) => e.cmp).join(', ') + ')'));
  } else {
    box.appendChild(el('div', 'status none', 'На этой странице cookie-баннер не найден'));
  }

  // Настройки
  const s = await chrome.storage.local.get(['enabled', 'disabledSites', 'trustedSites']);
  const disabledSites = s.disabledSites || [];
  const trustedSites = s.trustedSites || [];
  $('enabled').checked = s.enabled !== false;
  $('siteOff').checked = disabledSites.includes(host);
  $('trusted').checked = trustedSites.includes(host);
  if (!host) { $('siteOff').disabled = true; $('trusted').disabled = true; }

  const toggle = (list, on) => (on ? [...new Set([...list, host])] : list.filter((h) => h !== host));

  $('enabled').onchange = (e) => chrome.storage.local.set({ enabled: e.target.checked });
  $('siteOff').onchange = (e) => chrome.storage.local.set({ disabledSites: toggle(disabledSites, e.target.checked) });
  $('trusted').onchange = (e) => chrome.storage.local.set({ trustedSites: toggle(trustedSites, e.target.checked) });
})();
