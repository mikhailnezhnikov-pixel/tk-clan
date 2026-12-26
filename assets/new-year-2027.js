/* TOP KING · one New Year in Moscow. The regular site is the fallback. */
(() => {
  'use strict';
  const start = Date.parse('2026-12-26T00:00:00+03:00');
  const midnight = Date.parse('2027-01-01T00:00:00+03:00');
  const end = Date.parse('2027-01-14T00:00:00+03:00');
  if (Date.now() < start || Date.now() >= end) return;

  const root = document.documentElement;
  const layout = document.currentScript.dataset.layout || 'inside';
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('new-year-2027.css', document.currentScript.src).href;
  sheet.setAttribute('blocking', 'render');
  const meta = document.querySelector('meta[name="theme-color"]');
  const oldColor = meta?.content;
  const snowKey = 'tk-new-year-snow';
  let home, timer, observer;

  const words = {
    ru: {
      before: 'С наступающим,', after: 'С Новым годом,',
      wish: 'Пусть лапок хватает на все Ямы, а на ярмарке S+ выпадает с первой прокрутки. Спасибо, что вы с нами!',
      alt: 'Герои Top King у новогодней ёлки с подарками. Над заснеженным замком сияет салют.',
      snow: 'Снег', stop: 'Выключить снег', play: 'Включить снег'
    },
    en: {
      before: 'Happy New Year,', after: 'Happy New Year,',
      wish: 'May you have enough paws for every Pit and find an S+ on your first spin at the fair. Thanks for being on our team!',
      alt: 'The Top King clan gathers by the tree and presents as fireworks light up the snowy castle.',
      snow: 'Snow', stop: 'Turn snow off', play: 'Turn snow on'
    },
    fa: {
      before: 'پیشاپیش سال نو مبارک،', after: 'سال نو مبارک،',
      wish: 'امیدواریم برای همهٔ گودال‌ها پنجهٔ کافی داشته باشید و در اولین چرخش بازار، کسب‌وکار ⁦S+⁩ نصیبتان شود. ممنون که کنار ما هستید!',
      alt: 'اعضای تاپ کینگ کنار درخت سال نو و هدیه‌ها جمع شده‌اند و آتش‌بازی آسمان قلعهٔ برفی را روشن می‌کند.',
      snow: 'برف', stop: 'توقف بارش برف', play: 'شروع بارش برف'
    }
  };
  const labels = () => words[root.lang] || words.ru;

  function snow(enabled) {
    home.hero.classList.toggle('ny-snow', enabled);
    home.button.setAttribute('aria-pressed', String(enabled));
    home.button.setAttribute('aria-label', labels().snow);
    home.button.title = enabled ? labels().stop : labels().play;
  }

  function greeting() {
    if (!home) return;
    const message = labels();
    home.line.textContent = Date.now() < midnight ? message.before : message.after;
    home.lead.textContent = message.wish;
    home.scene.setAttribute('aria-label', message.alt);
    snow(home.hero.classList.contains('ny-snow'));
  }

  // The existing language switcher restores the ordinary translated text first.
  // Keep the actual nodes so the 14 January change needs neither a reload nor a login.
  function localize() {
    const title = document.querySelector('main > .hero .hero-copy #hero-title');
    if (!title) return;
    const hero = title.closest('.hero');
    if (!home) {
      const scene = document.createElement('div');
      scene.className = 'ny-scene';
      scene.setAttribute('role', 'img');
      hero.prepend(scene);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ny-snow-toggle';
      hero.append(button);
      const tab = hero.querySelector('.winter-tab');
      const actions = hero.querySelector('.hero-actions');
      if (tab && actions) actions.append(tab);
      const line = document.createElement('span');
      line.className = 'ny-wish';
      const name = document.createElement('span');
      name.className = 'ny-name';
      name.dir = 'ltr';
      name.textContent = 'TOP KING!';
      const year = document.createElement('span');
      year.className = 'ny-year';
      year.textContent = '2027';
      const lead = hero.querySelector('.hero-copy > .lead');
      home = { hero, title, lead, tab, scene, button, line, name, year };
      let enabled = true;
      try { enabled = localStorage.getItem(snowKey) !== 'off'; } catch {}
      snow(enabled);
      button.addEventListener('click', () => {
        const on = !hero.classList.contains('ny-snow');
        snow(on);
        try { localStorage.setItem(snowKey, on ? 'on' : 'off'); } catch {}
      });
      if ('IntersectionObserver' in window) {
        observer = new IntersectionObserver(([entry]) => {
          hero.classList.toggle('ny-away', !entry.isIntersecting);
        });
        observer.observe(hero);
      }
    }
    if (!title.contains(home.year)) home.normalTitle = Array.from(title.childNodes);
    if (home.lead.textContent !== labels().wish) home.normalLead = home.lead.textContent;
    title.replaceChildren(home.year, home.line, home.name);
    greeting();
  }

  function restore() {
    clearTimeout(timer);
    window.removeEventListener('pageshow', sync);
    document.removeEventListener('visibilitychange', sync);
    document.removeEventListener('tk-language-change', localize);
    observer?.disconnect();
    if (home) {
      home.scene.remove();
      home.button.remove();
      home.hero.classList.remove('ny-snow', 'ny-away', 'ny-hidden');
      home.title.replaceChildren(...home.normalTitle);
      home.lead.textContent = home.normalLead;
      if (home.tab) home.title.before(home.tab);
    }
    if (meta) meta.content = oldColor;
    delete root.dataset.tkNewYear;
    sheet.remove();
  }

  function sync() {
    clearTimeout(timer);
    const now = Date.now();
    if (now >= end || now < start) return restore();
    if (home) home.hero.classList.toggle('ny-hidden', document.hidden);
    greeting();
    timer = setTimeout(sync, (now < midnight ? midnight : end) - now);
  }

  // A missing stylesheet must not change the usual page or its navigation.
  sheet.addEventListener('error', restore, { once: true });
  root.dataset.tkNewYear = layout;
  if (meta) meta.content = '#071526';
  if (layout === 'home') document.addEventListener('tk-language-change', localize);
  window.addEventListener('pageshow', sync);
  document.addEventListener('visibilitychange', sync);
  document.head.append(sheet);
  sync();
})();
