(() => {
  if (window.__autoCookieLoaded) return;
  window.__autoCookieLoaded = true;

  const IS_TOP = window === window.top;

  // Внутри iframe работаем только у известных провайдеров cookie-баннеров.
  const CMP_FRAME_HOSTS =
    /(^|\.)(privacy-mgmt\.com|sp-prod\.net|sourcepoint\.com|consensu\.org|cookielaw\.org|trustarc\.com|quantcast\.com|usercentrics\.eu)$/i;
  if (!IS_TOP && !CMP_FRAME_HOSTS.test(location.hostname)) return;

  // Адрес «главной» страницы (для iframe — адрес вкладки)
  let TOP_URL;
  try {
    const anc = location.ancestorOrigins;
    TOP_URL = new URL(!IS_TOP && anc && anc.length ? anc[anc.length - 1] : location.href);
  } catch (_) {
    TOP_URL = new URL(location.href);
  }
  const TOP_HOST = TOP_URL.hostname;

  // ---------- Известные системы cookie-баннеров ----------
  const CMPS = [
    { name: 'OneTrust', banner: '#onetrust-banner-sdk', accept: '#onetrust-accept-btn-handler' },
    { name: 'Cookiebot', banner: '#CybotCookiebotDialog', accept: '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll, #CybotCookiebotDialogBodyButtonAccept' },
    { name: 'Didomi', banner: '#didomi-notice, .didomi-popup-container', accept: '#didomi-notice-agree-button' },
    { name: 'Quantcast', banner: '.qc-cmp2-container', accept: '.qc-cmp2-summary-buttons button[mode="primary"]' },
    { name: 'Usercentrics', shadowHost: '#usercentrics-root, #usercentrics-cmp-ui', accept: '[data-testid="uc-accept-all-button"], button#accept' },
    { name: 'TrustArc', banner: '#truste-consent-track', accept: '#truste-consent-button' },
    { name: 'Cookie Notice', banner: '#cookie-notice', accept: '#cn-accept-cookie' },
    { name: 'CookieYes', banner: '.cky-consent-container', accept: '.cky-btn-accept' },
    { name: 'Complianz', banner: '.cmplz-cookiebanner', accept: '.cmplz-btn.cmplz-accept' },
    { name: 'Osano', banner: '.osano-cm-window', accept: '.osano-cm-accept-all' },
    { name: 'Google Consent', banner: '.fc-consent-root', accept: '.fc-cta-consent' },
    { name: 'iubenda', banner: '#iubenda-cs-banner', accept: '.iubenda-cs-accept-btn' },
    { name: 'Klaro', banner: '.klaro .cookie-notice, .klaro .cookie-modal', accept: '.cm-btn-accept-all, .cm-btn-success' },
    { name: 'Cookie Script', banner: '#cookiescript_injected', accept: '#cookiescript_accept' },
    { name: 'Moove GDPR', banner: '#moove_gdpr_cookie_info_bar', accept: '.moove-gdpr-infobar-allow-all' },
    { name: 'Sourcepoint', frameOnly: true, banner: 'body', accept: 'button.sp_choice_type_11' },
  ];

  // ---------- Словари ----------
  const COOKIE_RE = /cookie|куки|consent|gdpr|персональных данных|datenschutz/i;

  const ACCEPT_RE = new RegExp(
    '^(' +
      [
        'accept', 'accept all', 'accept all cookies', 'accept cookies', 'accept and close', 'accept & close',
        'allow all', 'allow all cookies', 'allow cookies', 'agree', 'i agree', 'agree and continue',
        'agree and close', 'i accept', 'yes i agree', 'ok', 'okay', 'got it', 'continue',
        'принять', 'принять все', 'принять всё', 'принять все cookie', 'принять cookie', 'принимаю',
        'согласен', 'согласна', 'я согласен', 'я согласна', 'согласиться', 'хорошо', 'понятно',
        'ок', 'окей', 'разрешить все', 'разрешить всё', 'продолжить',
        'alle akzeptieren', 'akzeptieren', 'zustimmen', 'alle zulassen', 'einverstanden',
        'tout accepter', 'accepter', "j'accepte", 'accepter et fermer',
        'aceptar', 'aceptar todo', 'aceptar todas', 'accetta', 'accetta tutti', 'accetto',
        'aceitar', 'aceitar todos', 'kabul et', 'akceptuję', 'zaakceptuj wszystkie', 'прийняти', 'прийняти все',
      ].join('|') +
      ')$',
    'i'
  );
  const ALL_RE = /all|все|всё|alle|tout|todo|tutti|wszystkie/i;

  // Фразы, которых не бывает в нормальном cookie-баннере
  const DANGER = [
    [/win\s*\+\s*r|windows\s*\+\s*r|ctrl\s*\+\s*v|powershell|cmd\.exe|mshta|командн\w* строк|окно\s*«?выполнить|run dialog/i,
      'Просит нажать клавиши или выполнить команду — это атака «ClickFix», НЕ делайте этого'],
    [/я не робот|i'?m not a robot|verify (that )?you are (a )?human|подтвердите,? что вы (не робот|человек)/i,
      'Похоже на фальшивую капчу, спрятанную в cookie-баннер'],
    [/разреши\w* уведомлени|включите уведомлени|allow notifications|enable notifications|push-уведомлени|push notifications/i,
      'Просит разрешить уведомления — частая уловка спамеров'],
    [/скачайте|download (now|the app|our app|file)|установите (приложение|расширение|программу)|install (the |our )?(app|extension|software)/i,
      'Предлагает что-то скачать или установить'],
    [/обновите (ваш )?браузер|update your browser|browser is (outdated|out of date)|браузер устарел/i,
      'Пугает устаревшим браузером — типичный приём мошенников'],
    [/вирус|virus|заражен|infected|malware/i, 'Пугает вирусами'],
    [/вы выиграли|you('ve| have)? won|ваш приз|claim your prize|получите подарок/i, 'Обещает выигрыш или приз'],
    [/номер карты|card number|\bcvv\b|\bcvc\b/i, 'Упоминает данные банковской карты'],
    [/casino|казино/i, 'Реклама казино'],
  ];

  const BAD_TLDS = new Set([
    'zip', 'mov', 'xyz', 'top', 'click', 'loan', 'work', 'gq', 'tk', 'ml', 'cf', 'ga', 'buzz', 'rest',
    'cam', 'icu', 'monster', 'bar', 'cyou', 'sbs', 'country', 'kim', 'support', 'quest',
  ]);
  const DL_EXT = /\.(exe|msi|apk|bat|cmd|scr|ps1|vbs|js|jar|dmg|pkg|zip|rar|7z|iso)$/i;

  // ---------- Помощники ----------
  const norm = (s) =>
    (s || '').toLowerCase().replace(/[\s ]+/g, ' ').replace(/[!.,✓✔×»«"“”]/g, '').trim();

  function visible(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  function baseDomain(host) {
    const p = host.toLowerCase().split('.');
    if (p.length <= 2) return p.join('.');
    const sld = p[p.length - 2];
    const take = p[p.length - 1].length === 2 && /^(co|com|net|org|gov|edu|ac|ne|or|msk|spb)$/.test(sld) ? 3 : 2;
    return p.slice(-take).join('.');
  }

  const rootOf = (banner) => banner.shadowRoot || banner;
  const textOf = (banner) => (banner.shadowRoot ? banner.shadowRoot.textContent : banner.innerText) || '';

  // ---------- Проверка безопасности ----------
  function assess(banner, btn) {
    const r = [];

    // Сам сайт
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$|\.localhost$/.test(TOP_HOST);
    if (TOP_URL.protocol === 'http:' && !local) r.push('Сайт открыт без HTTPS — соединение не защищено');
    if (!local && (/^\d{1,3}(\.\d{1,3}){3}$/.test(TOP_HOST) || TOP_HOST.includes(':')))
      r.push('Сайт открыт по IP-адресу, а не по нормальному домену');
    if (TOP_HOST.split('.').some((l) => l.startsWith('xn--')))
      r.push('Домен записан в punycode — может маскироваться под известный сайт');
    const tld = TOP_HOST.split('.').pop();
    if (BAD_TLDS.has(tld)) r.push(`Доменная зона .${tld} часто используется мошенниками`);

    // Кнопка «принять»
    const a = btn.closest('a[href]');
    if (a) {
      const href = a.getAttribute('href').trim();
      if (/^javascript:/i.test(href)) {
        if (!/^javascript:\s*(void\s*\(?\s*0\s*\)?)?\s*;?\s*$/i.test(href))
          r.push('Кнопка «принять» запускает скрипт через ссылку');
      } else if (href && !href.startsWith('#')) {
        try {
          const u = new URL(a.href);
          if (!/^https?:$/.test(u.protocol)) r.push(`Кнопка «принять» открывает необычный адрес (${u.protocol})`);
          else if (baseDomain(u.hostname) !== baseDomain(TOP_HOST))
            r.push(`Кнопка «принять» ведёт на другой сайт: ${u.hostname}`);
          if (DL_EXT.test(u.pathname)) r.push('Кнопка «принять» скачивает файл');
        } catch (_) {}
      }
      if (a.hasAttribute('download')) r.push('Кнопка «принять» скачивает файл');
      if (a.target === '_blank') r.push('Кнопка «принять» открывает новую вкладку/окно');
    }
    const form = btn.form || btn.closest('form');
    if (form && form.getAttribute('action')) {
      try {
        const u = new URL(form.action);
        if (baseDomain(u.hostname) !== baseDomain(TOP_HOST)) r.push(`Баннер отправляет данные на другой сайт: ${u.hostname}`);
      } catch (_) {}
    }

    // Содержимое баннера
    const text = textOf(banner);
    for (const [re, why] of DANGER) if (re.test(text)) r.push(why);

    const inputs = [...rootOf(banner).querySelectorAll('input, textarea')].filter(
      (i) =>
        visible(i) &&
        (i.tagName === 'TEXTAREA' || /^(text|password|email|tel|number|search)$/.test((i.type || '').toLowerCase()))
    );
    if (inputs.some((i) => i.type === 'password')) r.push('В баннере есть поле для пароля!');
    else if (inputs.length) r.push('В баннере есть поле для ввода данных — у cookie-баннеров такого не бывает');

    // Подмена кнопки / clickjacking
    if (parseFloat(getComputedStyle(btn).opacity) < 0.15 || parseFloat(getComputedStyle(banner).opacity) < 0.15)
      r.push('Кнопка или баннер почти невидимы');
    const br = btn.getBoundingClientRect();
    const cx = br.left + br.width / 2, cy = br.top + br.height / 2;
    if (cx > 0 && cy > 0 && cx < innerWidth && cy < innerHeight) {
      const topEl = document.elementFromPoint(cx, cy);
      if (topEl && !btn.contains(topEl) && !topEl.contains(btn) && !banner.contains(topEl) && topEl !== banner)
        r.push('Кнопку перекрывает посторонний элемент (возможен clickjacking)');
    }

    return [...new Set(r)];
  }

  // ---------- Поиск баннеров ----------
  function findAcceptButton(container) {
    const els = rootOf(container).querySelectorAll(
      'button, [role="button"], a, input[type="button"], input[type="submit"]'
    );
    const matches = [];
    for (const el of els) {
      if (!visible(el)) continue;
      const label = norm(el.innerText || el.value || el.getAttribute('aria-label'));
      if (label.length > 40 || !ACCEPT_RE.test(label)) continue;
      matches.push({ el, label });
    }
    if (!matches.length) return null;
    return (matches.find((m) => ALL_RE.test(m.label)) || matches[0]).el;
  }

  function findKnown() {
    const out = [];
    for (const cmp of CMPS) {
      if (cmp.frameOnly && IS_TOP) continue;
      let banner, btn;
      if (cmp.shadowHost) {
        banner = document.querySelector(cmp.shadowHost);
        btn = banner?.shadowRoot?.querySelector(cmp.accept);
      } else {
        banner = document.querySelector(cmp.banner);
        btn = banner && (banner.querySelector(cmp.accept) || document.querySelector(cmp.accept));
      }
      if (banner && btn && visible(btn)) out.push({ banner, btn, cmp: cmp.name });
    }
    return out;
  }

  const GENERIC_SEL =
    '[id*="cookie" i],[class*="cookie" i],[id*="consent" i],[class*="consent" i],[id*="gdpr" i],' +
    '[class*="gdpr" i],[aria-label*="cookie" i],[aria-label*="consent" i],[role="dialog"],' +
    '[role="alertdialog"],[aria-modal="true"],dialog[open]';

  function findGeneric() {
    if (!document.body) return [];
    const cands = new Set(document.querySelectorAll(GENERIC_SEL));
    for (const el of document.body.querySelectorAll(':scope > *, :scope > * > *')) {
      const p = getComputedStyle(el).position;
      if (p === 'fixed' || p === 'sticky') cands.add(el);
    }
    const byBtn = new Map();
    for (const el of cands) {
      if (el === document.body || el === document.documentElement || el.id === '__autocookie_ui') continue;
      if (handled.has(el) || !visible(el)) continue;
      const text = el.innerText || '';
      if (text.length > 3000 || !COOKIE_RE.test(text)) continue;
      const btn = findAcceptButton(el);
      if (!btn) continue;
      const prev = byBtn.get(btn);
      if (!prev || el.contains(prev)) byBtn.set(btn, el); // берём самый внешний контейнер
    }
    return [...byBtn].map(([btn, banner]) => ({ banner, btn, cmp: 'обычный баннер' }));
  }

  // ---------- Действия ----------
  const handled = new WeakSet();
  const handledBtns = new WeakSet();
  let settings = { enabled: true, disabledSites: [], trustedSites: [] };
  let clicks = 0;

  function report(status, cmp, reasons) {
    try {
      chrome.runtime.sendMessage({ type: 'report', status, cmp, reasons, host: TOP_HOST }).catch(() => {});
    } catch (_) {}
  }

  function handle({ banner, btn, cmp }) {
    if (handled.has(banner) || handledBtns.has(btn)) return;
    handled.add(banner);
    handledBtns.add(btn);

    const reasons = assess(banner, btn);
    const trusted = settings.trustedSites.includes(TOP_HOST);

    if (reasons.length && !trusted) {
      markSuspicious(banner, btn, cmp, reasons);
      report('suspicious', cmp, reasons);
      return;
    }
    if (clicks >= 3) return; // защита от бесконечных циклов
    clicks++;
    btn.click();
    report('accepted', cmp, trusted ? reasons : []);
  }

  // ---------- Пометка подозрительных ----------
  let panelList = null;

  function ensurePanel() {
    if (panelList) return panelList;
    const host = document.createElement('div');
    host.id = '__autocookie_ui';
    host.style.cssText = 'all:initial;position:fixed;top:12px;right:12px;z-index:2147483647;';
    const sh = host.attachShadow({ mode: 'closed' });
    sh.innerHTML = `
      <style>
        .p{font:14px/1.4 system-ui,Segoe UI,Arial,sans-serif;background:#fff1f2;color:#111;border:3px solid #e11d48;
           border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,.35);padding:12px 14px;max-width:360px}
        h3{margin:0 0 6px;font-size:15px;color:#be123c}
        ul{margin:6px 0 10px 18px;padding:0} li{margin:3px 0}
        .item{border-top:1px solid #fecdd3;padding-top:8px;margin-top:8px}
        .src{font-size:12px;color:#555}
        button{font:inherit;border-radius:8px;padding:6px 10px;cursor:pointer;border:1px solid #999;background:#fff;margin-right:6px}
        button.x{position:absolute;top:6px;right:8px;border:none;background:none;font-size:18px;padding:2px 6px}
      </style>
      <div class="p" style="position:relative">
        <button class="x" title="Скрыть">×</button>
        <h3>⚠ Подозрительный cookie-баннер</h3>
        <div class="src">Автоматически <b>не принят</b>. Баннер обведён красной рамкой.</div>
        <div class="list"></div>
      </div>`;
    sh.querySelector('.x').onclick = () => host.remove();
    (document.body || document.documentElement).appendChild(host);
    panelList = sh.querySelector('.list');
    return panelList;
  }

  function markSuspicious(banner, btn, cmp, reasons) {
    const outline = (el, w) => {
      el.style.setProperty('outline', `${w}px dashed #e11d48`, 'important');
      el.style.setProperty('outline-offset', '-2px', 'important');
    };
    outline(banner, 5);
    outline(btn, 3);

    const list = ensurePanel();
    const item = document.createElement('div');
    item.className = 'item';
    item.innerHTML = `<div class="src">Источник: ${cmp}</div><ul></ul>
      <button class="acc">Всё равно принять</button><button class="hide">Оставить как есть</button>`;
    const ul = item.querySelector('ul');
    for (const why of reasons) {
      const li = document.createElement('li');
      li.textContent = why;
      ul.appendChild(li);
    }
    item.querySelector('.acc').onclick = () => {
      btn.click();
      report('manual', cmp, []);
      item.remove();
    };
    item.querySelector('.hide').onclick = () => item.remove();
    list.appendChild(item);
  }

  // ---------- Запуск ----------
  function scan() {
    if (!settings.enabled || settings.disabledSites.includes(TOP_HOST)) return;
    const found = findKnown();
    if (!found.length && (IS_TOP || CMP_FRAME_HOSTS.test(location.hostname))) found.push(...findGeneric());
    for (const f of found) handle(f);
  }

  let timer = null;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(scan, 400);
  };

  chrome.storage.local.get(['enabled', 'disabledSites', 'trustedSites']).then((s) => {
    settings = {
      enabled: s.enabled !== false,
      disabledSites: s.disabledSites || [],
      trustedSites: s.trustedSites || [],
    };
    if (!settings.enabled || settings.disabledSites.includes(TOP_HOST)) return;
    scan();
    const obs = new MutationObserver(schedule);
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    // Баннеры почти всегда появляются в первые секунды — дальше не тратим ресурсы
    setTimeout(() => obs.disconnect(), 45000);
  });
})();
