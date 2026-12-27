/* Private clan ledger. The API owns the calendar, posting rights and all balances. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const panel = byId('bank'), body = byId('bank-content'), state = byId('bank-state');
  const refresh = byId('bank-refresh'), entries = byId('bank-entries');
  const form = byId('bank-editor'), fields = byId('bank-fields'), add = byId('bank-add');
  const save = byId('bank-save'), day = byId('bank-day'), amount = byId('bank-amount');
  const reason = byId('bank-reason'), preview = byId('bank-preview');
  const feedback = byId('bank-form-message'), notice = byId('bank-notice');
  const titles = new Map([['opening', 'Начальный остаток'], ['development', 'Развитие скрипта'],
    ['income', 'Приход'], ['expense', 'Расход']]);
  let request, active, rollover, statement, attempt;

  function message(el, text = '') {
    el.textContent = text;
    el.hidden = !text;
    window.TopKingCabinetI18n?.scan?.(el);
  }

  function date(el, value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Invalid date');
    el.dateTime = value;
    el.dir = 'ltr';
    el.textContent = value.split('-').reverse().join('.');
  }

  function stars(el, value, signed = false) {
    if (!Number.isSafeInteger(value)) throw new Error('Invalid amount');
    const sign = value < 0 ? '−' : signed ? '+' : '';
    el.textContent = sign + String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f');
    el.classList.add('bank-value');
    el.classList.toggle('bank-long', Math.abs(value) >= 1e9);
    el.classList.toggle('bank-negative', value < 0);
    el.classList.toggle('bank-positive', signed && value > 0);
    el.dir = 'ltr';
  }

  function readAmount() {
    const raw = amount.value.trim().replace(/[ \u00a0\u202f]/g, '');
    const value = Number(raw);
    return /^\d+$/.test(raw) && Number.isSafeInteger(value) && value > 0 ? value : null;
  }

  function updatePreview() {
    const value = readAmount(), income = form.elements.kind.value === 'income';
    const result = statement?.balance + (income ? value : -value);
    if (value && Number.isSafeInteger(result)) stars(preview, result);
    else {
      preview.className = '';
      preview.textContent = '—';
    }
  }

  function closeForm() {
    form.hidden = true;
    form.reset();
    fields.disabled = false;
    attempt = null;
    preview.className = '';
    preview.textContent = '—';
    message(feedback);
    add.hidden = !statement?.can_manage;
  }

  function openForm() {
    if (!statement?.can_manage || active || !form.hidden) return;
    add.hidden = true;
    form.hidden = false;
    message(notice);
    day.value = statement.as_of;
    updatePreview();
    form.querySelector('input:checked').focus({preventScroll: true});
  }

  function render(data) {
    if (!data.ok || !Array.isArray(data.entries) || !data.entries.length ||
        !Number.isSafeInteger(data.refresh_in) || data.refresh_in < 1 ||
        data.next?.kind !== 'development') throw new Error('Invalid bank statement');
    const rows = document.createDocumentFragment();
    for (const entry of data.entries) {
      if (!titles.has(entry.kind)) throw new Error('Unknown entry');
      const row = document.createElement('tr');
      const when = document.createElement('time');
      date(when, entry.date);
      row.insertCell().append(when);
      const what = row.insertCell();
      if (entry.kind === 'income' || entry.kind === 'expense') {
        const label = document.createElement('span');
        label.className = 'bank-tag bank-' + entry.kind;
        label.textContent = titles.get(entry.kind);
        const text = document.createElement('bdi');
        text.className = 'bank-reason';
        text.translate = false;
        text.textContent = entry.reason;
        const byline = document.createElement('small');
        byline.className = 'bank-byline';
        const author = document.createElement('bdi');
        author.className = 'bank-author';
        if (typeof entry.author === 'string' && entry.author.trim()) {
          const caption = document.createElement('span');
          caption.textContent = 'Автор записи';
          author.translate = false;
          author.textContent = entry.author;
          byline.append(caption, ' · ', author);
        } else {
          author.textContent = 'Автор неизвестен';
          byline.append(author);
        }
        what.append(label, text, byline);
      } else {
        what.textContent = titles.get(entry.kind);
        if (entry.kind === 'development') {
          const schedule = document.createElement('small');
          schedule.className = 'bank-byline';
          schedule.textContent = 'По расписанию';
          what.append(schedule);
        }
      }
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
    stars(byId('bank-received'), data.received ?? 0);
    stars(byId('bank-issued'), data.issued);
    date(byId('bank-next-date'), data.next.date);
    stars(byId('bank-next-amount'), data.next.amount);
    stars(byId('bank-projection'), data.next.balance);
    entries.replaceChildren(rows);
    if (!form.hidden && statement?.revision !== data.revision) {
      message(feedback, 'История изменилась. Проверьте последние записи перед сохранением.');
    }
    statement = data;
    if (data.can_manage !== true) closeForm();
    day.min = data.opened_on || '';
    day.max = data.as_of;
    add.hidden = data.can_manage !== true || !form.hidden;
    if (!form.hidden) updatePreview();
    window.TopKingCabinetI18n?.scan?.(body);
    body.hidden = false;
    message(state);
    clearTimeout(rollover);
    rollover = setTimeout(() => {
      if (!document.hidden) load();
    }, Math.min(data.refresh_in * 1000, 2147483647));
  }

  function resetValues() {
    statement = null;
    clearTimeout(rollover);
    closeForm();
    body.hidden = true;
    message(notice);
    entries.replaceChildren();
    for (const el of body.querySelectorAll('time, .bank-value')) {
      el.textContent = '';
      el.removeAttribute('datetime');
    }
    day.removeAttribute('min');
    day.removeAttribute('max');
  }

  function busy(controller, posting = false) {
    active = controller;
    refresh.disabled = add.disabled = save.disabled = !!controller;
    fields.disabled = posting;
    if (controller) panel.setAttribute('aria-busy', 'true');
    else panel.removeAttribute('aria-busy');
  }

  async function load() {
    if (!request || active || panel.hidden) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    busy(controller);
    if (body.hidden) message(state, 'Загружаем операции…');
    try {
      const data = await request('/bank', {signal: controller.signal});
      if (active !== controller) return;
      render(data);
    } catch (error) {
      if (active !== controller) return;
      const denied = [401,403].includes(error.status);
      if (!denied && !form.hidden) {
        message(feedback, 'Не удалось обновить историю. Проверьте соединение и нажмите «Обновить».');
        return;
      }
      resetValues();
      message(state, denied ? 'Для доступа к банку войдите в кабинет заново.'
        : 'Не удалось загрузить операции. Нажмите «Обновить».');
    } finally {
      clearTimeout(timeout);
      if (active === controller) busy(null);
    }
  }

  function newRequestId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  async function submit(event) {
    event.preventDefault();
    if (active || !request || form.hidden || !statement?.can_manage) return;
    const input = {kind: form.elements.kind.value, date: day.value, amount: readAmount(), reason: reason.value.trim()};
    if (!input.amount) {
      amount.focus();
      return message(feedback, 'Укажите целое число звёзд больше нуля.');
    }
    if (!input.reason) {
      reason.focus();
      return message(feedback, 'Укажите, за что внесены или выданы звёзды.');
    }
    // A lost response must be safe to retry, even if a refresh already sees the new entry.
    const fingerprint = JSON.stringify(input);
    if (attempt?.fingerprint !== fingerprint) {
      attempt = {fingerprint, body: JSON.stringify({...input, revision: statement.revision, request_id: newRequestId()})};
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    let reload = false;
    busy(controller, true);
    message(feedback);
    try {
      const data = await request('/bank/entries', {method: 'POST', body: attempt.body, signal: controller.signal});
      if (active !== controller) return;
      render(data);
      closeForm();
      message(notice, data.replayed ? 'Эта операция уже учтена.' : 'Операция сохранена.');
      add.focus({preventScroll: true});
    } catch (error) {
      if (active !== controller) return;
      if (error.status === 401) {
        resetValues();
        message(state, 'Для доступа к банку войдите в кабинет заново.');
      } else if (error.status === 403) {
        resetValues();
        message(notice, 'Вносить операции могут только управляющие.');
        reload = true;
      } else if (error.status === 409) {
        attempt = null;
        message(feedback, 'История изменилась. Проверьте последние записи перед сохранением.');
        reload = true;
      } else if (error.status === 400) {
        attempt = null;
        message(feedback, 'Проверьте дату, целое число звёзд и пояснение.');
        reload = true;
      } else {
        message(feedback, 'Сохранение не подтверждено. Повторите сохранение с теми же данными — дубля не будет.');
      }
    } finally {
      clearTimeout(timeout);
      if (active === controller) {
        busy(null);
        if (reload) load();
      }
    }
  }

  function clear() {
    if (!request) return;
    request = null;
    active?.abort();
    busy(null);
    resetValues();
    message(state);
  }

  add.addEventListener('click', openForm);
  byId('bank-cancel').addEventListener('click', () => { closeForm(); add.focus(); });
  form.addEventListener('input', updatePreview);
  form.addEventListener('submit', submit);
  refresh.addEventListener('click', load);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  window.addEventListener('pageshow', event => { if (event.persisted) load(); });
  window.hkCabinetBank = {
    open(api) { request = api; load(); },
    sync(manager) {
      if (request && !panel.hidden && (form.hidden || !manager)) load();
    },
    clear
  };
})();
