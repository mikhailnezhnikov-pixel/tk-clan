/* Telegram shell only. All identity, permissions and mutations use the cabinet API. */
(() => {
  'use strict';
  const tg = window.Telegram?.WebApp;
  const active = Boolean(tg?.initData) || new URL(location.href).searchParams.get('miniapp') === '1';
  const $ = id => document.getElementById(id);
  let initialized = false;
  function onTab(name) {
    if (!active) return;
    document.body.classList.remove('tk-miniapp-more');
    const more = $('tk-miniapp-more');
    if (more) { more.setAttribute('aria-expanded', 'false'); more.classList.toggle('active', !['overview','clan-shop','rewards'].includes(name)); }
    try { if (name === 'overview') tg?.BackButton?.hide(); else tg?.BackButton?.show(); } catch (_) {}
  }
  function setup() {
    if (!active || initialized) return;
    initialized = true;
    document.body.classList.add('tk-miniapp');
    const nav = document.createElement('nav');
    nav.className = 'tk-miniapp-nav'; nav.setAttribute('aria-label', 'Кабинет клана');
    nav.innerHTML = '<button type="button" data-cab-tab="overview" class="active">Профиль</button>' +
      '<button type="button" data-cab-tab="clan-shop">Магазин</button>' +
      '<button type="button" data-cab-tab="rewards">Награды</button>' +
      '<button type="button" id="tk-miniapp-more" aria-expanded="false" aria-controls="tk-cab-all-tabs">Ещё</button>';
    const dashboard = $('dashboard');
    dashboard?.prepend(nav);
    const tabs = document.querySelector('.cab-tabs'); if (tabs) tabs.id = 'tk-cab-all-tabs';
    $('tk-miniapp-more')?.addEventListener('click', () => {
      const expanded = document.body.classList.toggle('tk-miniapp-more');
      $('tk-miniapp-more').setAttribute('aria-expanded', String(expanded));
    });
    const head = document.querySelector('.cabinet-head');
    if (head) {
      head.querySelector('h1').textContent = 'Кабинет Top King';
      head.querySelector('.lead').textContent = 'Профиль · магазин · награды';
    }
    $('logout').textContent = 'Закрыть кабинет';
    const safeArea = () => {
      const a = tg?.safeAreaInset || {}, c = tg?.contentSafeAreaInset || {};
      for (const edge of ['top','bottom','left','right']) {
        const n = Math.max(0, Number(a[edge]) || 0) + Math.max(0, Number(c[edge]) || 0);
        document.documentElement.style.setProperty('--tk-safe-' + edge, n + 'px');
      }
    };
    safeArea();
    try {
      tg?.ready(); tg?.expand();
      tg?.setHeaderColor?.('#07080b'); tg?.setBackgroundColor?.('#07080b');
      tg?.onEvent?.('safeAreaChanged', safeArea); tg?.onEvent?.('contentSafeAreaChanged', safeArea);
      tg?.BackButton?.onClick(() => document.querySelector('.tk-miniapp-nav [data-cab-tab="overview"]')?.click());
    } catch (_) { /* Older Telegram clients still retain ordinary tab navigation. */ }
  }
  function showError(message, showLogin) {
    showLogin(message, true);
    const slot = $('telegram-slot'); if (!slot) return;
    slot.replaceChildren();
    const bot = document.createElement('a'); bot.className = 'button primary';
    bot.href = 'https://t.me/TopKingClanCabinetBot?start=cabinet'; bot.textContent = 'Открыть бота';
    const website = document.createElement('a'); website.className = 'button ghost';
    website.href = './'; website.textContent = 'Войти на сайте';
    slot.append(bot, website);
  }
  async function start({request, setSession, loadDashboard, showLogin}) {
    if (!active) return false;
    setup();
    setSession(''); // Signed Telegram identity always wins over a cached browser login.
    if (!tg?.initData) {
      showError('Откройте кабинет кнопкой в боте Telegram. Для браузера доступен обычный вход на сайте.', showLogin);
      return true;
    }
    $('login-message').textContent = 'Проверяю доступ участника…';
    try {
      const data = await request('/login', {method:'POST', body:JSON.stringify({init_data:tg.initData})});
      if (data.ok !== true || typeof data.token !== 'string' || !data.token) throw new Error('invalid_login_response');
      setSession(data.token);
      await loadDashboard();
    } catch (error) {
      setSession('');
      showError(error.code === 'telegram_id_not_allowed'
        ? 'Доступ к кабинету ещё не разрешён руководством клана. Обратитесь к КЛ.'
        : error.status === 429
          ? 'Слишком много попыток входа. Подождите и откройте кабинет заново.'
          : 'Не удалось подтвердить вход. Закройте кабинет и откройте его заново кнопкой в боте.', showLogin);
    }
    return true;
  }
  function close(showLogin) {
    try { tg?.close?.(); } catch (_) {}
    showError('Кабинет закрыт. Чтобы войти снова, откройте его кнопкой в боте.', showLogin);
  }
  window.TKClanMiniApp = Object.freeze({active, start, onTab, close});
  setup();
})();
