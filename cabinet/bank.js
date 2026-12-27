/* Private clan ledger. The API owns the calendar and all posted amounts. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const panel = byId('bank'), body = byId('bank-content'), state = byId('bank-state');
  const refresh = byId('bank-refresh'), entries = byId('bank-entries');
  const titles = new Map([['opening', 'Начальный остаток'], ['development', 'Развитие скрипта']]);
  let request, active, rollover;

  function status(message) {
    state.textContent = message;
    state.hidden = !message;
    window.TopKingCabinetI18n?.scan?.(state);
  }

  function date(el, value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Invalid date');
    el.dateTime = value;
    el.dir = 'ltr';
    el.textContent = value.split('-').reverse().join('.');
  }

  function stars(el, amount, signed = false) {
    if (!Number.isSafeInteger(amount)) throw new Error('Invalid amount');
    const sign = amount < 0 ? '−' : signed ? '+' : '';
    el.textContent = sign + String(Math.abs(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
    el.classList.add('bank-value');
    el.classList.toggle('bank-negative', amount < 0);
    el.classList.toggle('bank-positive', signed && amount > 0);
    el.dir = 'ltr';
  }

  function render(data) {
    if (!data.ok || !Array.isArray(data.entries) || !data.entries.length ||
        !Number.isSafeInteger(data.refresh_in) || data.refresh_in < 1 ||
        data.next?.kind !== 'development') throw new Error('Invalid bank statement');
    const rows = document.createDocumentFragment();
    for (const entry of data.entries) {
      if (!titles.has(entry.kind)) throw new Error('Unknown entry');
      const row = document.createElement('tr');
      const day = document.createElement('time');
      date(day, entry.date);
      row.insertCell().append(day);
      row.insertCell().textContent = titles.get(entry.kind);
      stars(row.insertCell(), entry.amount, true);
      const closing = row.insertCell();
      const label = document.createElement('span');
      label.textContent = 'Остаток';
      const value = document.createElement('bdi');
      stars(value, entry.balance);
      closing.append(label, value);
      rows.append(row);
    }
    date(byId('bank-date'), data.as_of);
    stars(byId('bank-balance'), data.balance);
    stars(byId('bank-issued'), data.issued);
    date(byId('bank-next-date'), data.next.date);
    stars(byId('bank-next-amount'), data.next.amount);
    stars(byId('bank-projection'), data.next.balance);
    entries.replaceChildren(rows);
    window.TopKingCabinetI18n?.scan?.(body);
    body.hidden = false;
  }

  function resetValues() {
    body.hidden = true;
    entries.replaceChildren();
    for (const el of body.querySelectorAll('time, .bank-value')) {
      el.textContent = '';
      el.removeAttribute('datetime');
    }
  }

  async function load() {
    if (!request || active || panel.hidden) return;
    clearTimeout(rollover);
    const controller = active = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    refresh.disabled = true;
    panel.setAttribute('aria-busy', 'true');
    if (body.hidden) status('Загружаем операции…');
    try {
      const data = await request('/bank', {signal: controller.signal});
      if (active !== controller) return;
      render(data);
      status('');
      // Browsers overflow setTimeout above ~24.85 days. Recheck on wake too.
      rollover = setTimeout(() => {
        if (!document.hidden) load();
      }, Math.min(data.refresh_in * 1000, 2147483647));
    } catch (error) {
      if (active !== controller) return;
      resetValues();
      status([401,403].includes(error.status) ? 'Для доступа к банку войдите в кабинет заново.'
        : 'Не удалось загрузить операции. Нажмите «Обновить».');
    } finally {
      clearTimeout(timeout);
      if (active === controller) {
        active = null;
        refresh.disabled = false;
        panel.removeAttribute('aria-busy');
      }
    }
  }

  function clear() {
    if (!request) return;
    request = null;
    clearTimeout(rollover);
    active?.abort();
    active = null;
    panel.removeAttribute('aria-busy');
    refresh.disabled = false;
    resetValues();
    status('');
  }

  refresh.addEventListener('click', load);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  window.addEventListener('pageshow', event => { if (event.persisted) load(); });
  window.hkCabinetBank = {open(api) { request = api; load(); }, clear};
})();
