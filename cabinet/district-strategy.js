(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const scope = $('dc-strategy-list');
  if (!scope) return;

  const modes = ['Обычная Яма', 'Яма боссов', 'Яма банд'];
  const formatter = new Intl.NumberFormat('ru-RU');
  const shortDate = new Intl.DateTimeFormat('ru-RU', {
    timeZone:'Asia/Yakutsk', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'
  });
  const buttonTitle = 'Ветки и состав';
  const score = n => Number.isSafeInteger(n) ? formatter.format(n) : '—';
  const lower = s => String(s ?? '').toLocaleLowerCase('ru-RU');
  const stockAmount = r => (r.income || []).find(v => v.currency_id === 'cur_alliance')?.quantity;
  const stamp = at => at ? shortDate.format(new Date(at * 1000)) : '—';
  let request = null, active = false, generation = 0, pending = null, data = null, expanded = null;
  const routeSelections = new Map();

  function el(tag, value, className) {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function caseSettings() {
    const inputs = modes.map((_, i) => $('dc-strategy-rate-' + i));
    const manual = inputs.some(input => input.value !== '');
    const rates = manual ? inputs.map(input => input.valueAsNumber) : data.benchmark ? modes.map(() => data.benchmark.rate) : [];
    const scored = rates.length > 0 && rates.every(n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000) && rates.some(n => n > 0);
    return {rates: scored ? rates : null, manual, replenish:$('dc-strategy-reset').checked, transfer:$('dc-strategy-transfer').checked};
  }

  function resetCount(endsAt) {
    // The limit resets at 21:00 in Yakutsk (12:00 UTC).
    const seconds = 86400, offset = 43200;
    const now = Math.max(Date.now() / 1000, data.generated_at);
    const next = (Math.floor((now - offset) / seconds) + 1) * seconds + offset;
    return Math.max(0, Math.min(7, Math.ceil((endsAt - next) / seconds)));
  }

  function reachable(route, rows, rates, resets) {
    let day = 0, budget = rows.map(row => row?.[0] ?? null);
    let points = 0;
    const used = [0, 0, 0], steps = [];
    for (const node of route) {
      const {kind, entries, start_round, rounds} = node;
      if (kind === null) break;
      const limit = rows[kind]?.[2];
      if (!Number.isSafeInteger(limit) || limit < start_round - 1 + Math.max(rounds, 1)) break;
      while ((budget[kind] ?? -1) < entries && day < resets) {
        day += 1;
        budget = rows.map(row => row?.[1] ?? null);
      }
      if ((budget[kind] ?? -1) < entries) break;
      budget[kind] -= entries;
      used[kind] += entries;
      steps.push(node.id);
      if (rates) points += rates[kind] * entries;
    }
    return {steps, used, points, full: steps.length === route.length};
  }

  function branchesFor(row) {
    const nodes = new Map(row.graph.nodes.map(node => [node.id, node]));
    return row.graph.routes.map(ids => ids.map(id => nodes.get(id)));
  }

  function scenario(row, settings) {
    if (!row.graph) return null;
    const allRoutes = branchesFor(row);
    const key = row.graph.operation + ':' + row.id;
    const chosen = routeSelections.get(key);
    const routes = chosen === undefined || !allRoutes[chosen] ? allRoutes : [allRoutes[chosen]];
    const resets = settings.replenish ? resetCount(row.ends_at) : 0;
    const players = [];
    for (const player of data.players) {
      const other = player.standings.filter(r => r.district !== row.id);
      if (player.ambiguous || player.slot === row.id || player.standings.some(r => r.district === row.id)) continue;
      if (!settings.transfer && (other.length || player.slot)) continue;
      let best = null;
      for (const route of routes) {
        const path = reachable(route, player.rows, settings.rates, resets);
        if (!best || path.points > best.points || (path.points === best.points && path.steps.length > best.steps.length)) best = path;
      }
      if (best?.steps.length) players.push({...best, name:player.name, other, slot:player.slot, slotKnown:player.slot_known});
    }
    players.sort((a,b) => b.points - a.points || a.other.length - b.other.length || a.name.localeCompare(b.name, 'ru'));
    let sum = 0;
    const team = [];
    if (settings.rates && row.gap !== null) {
      for (const player of players) {
        if (sum >= row.gap || !player.points) break;
        sum += player.points;
        team.push(player);
      }
    }
    return {players, team, sum, allRoutes, chosen, resets, key};
  }

  function ranking(row) {
    if (!row.top.length) return el('p', row.fresh ? 'Пока нет кланов с очками.' : 'Рейтинг не получен.', 'dc-note');
    const list = el('ol', undefined, 'dc-strategy-podium');
    for (const clan of row.top) {
      const item = el('li');
      if (clan.ours) item.className = 'dc-strategy-ours';
      item.append(el('span', score(clan.rank), 'dc-strategy-rank'), el('span', clan.name, 'dc-strategy-clanname'),
                  el('b', score(clan.points)));
      list.append(item);
    }
    return list;
  }

  function pathLabel(route) {
    const stock = [0, 0, 0];
    for (const node of route) {
      if (node.kind !== null) stock[node.kind] += node.entries;
    }
    return route.map(node => node.id).join(' → ') + ' · О ' + score(stock[0]) + ' / Б ' + score(stock[1]) + ' / Банд ' + score(stock[2]);
  }

  function eligibleSummary(row, result, rates) {
    if (row.gap === 0) return 'ТК впереди';
    if (!rates || row.gap === null || !result) return '';
    if (result.sum >= row.gap) return 'По сценарию · ' + score(result.team.length) + ' чел.';
    return 'По сценарию не хватает ' + score(row.gap - result.sum);
  }

  function renderBranchDetails(box, row, result, settings) {
    if (!row.graph) {
      box.append(el('p', 'Ожидаем ветки текущей операции от игрового сборщика.', 'dc-note'));
      return;
    }
    const graph = row.graph, routes = result?.allRoutes ?? branchesFor(row);
    const controls = el('div', undefined, 'dc-controls dc-strategy-branch-control');
    const select = el('select');
    select.setAttribute('aria-label', 'Ветка округа ' + row.name);
    select.append(new Option('Подобрать ветку каждому игроку', 'auto'));
    for (let i=0; i<routes.length; i++) select.append(new Option(pathLabel(routes[i]), String(i)));
    const graphKey = graph.operation + ':' + row.id;
    const chosen = routeSelections.get(graphKey);
    select.value = String(chosen ?? 'auto');
    select.onchange = () => {
      if (select.value === 'auto') routeSelections.delete(graphKey);
      else routeSelections.set(graphKey, Number(select.value));
      render();
      scope.querySelector('.dc-strategy-branch-control select')?.focus({preventScroll:true});
    };
    controls.append(select);
    box.append(el('p', score(routes.length) + ' веток · игровой снимок ' + stamp(graph.captured_at), 'dc-note'), controls);
    const currentRoute = routes[chosen ?? 0];
    if (currentRoute) {
      const note = el('details', undefined, 'dc-strategy-steps');
      note.append(el('summary', chosen === undefined ? 'Самая короткая по заходам ветка' : 'Узлы выбранной ветки'));
      const steps = el('ol');
      for (const node of currentRoute) {
        steps.append(el('li', node.kind === null ? 'Узел ' + node.id + ' · ' + node.mode :
          'Узел ' + node.id + ' · ' + modes[node.kind] + ' ×' + score(node.entries) + ' · старт с раунда ' + score(node.start_round)));
      }
      note.append(steps);
      box.append(note);
    }
    if (!result) {
      box.append(el('p', 'Расчёт по проходкам игроков доступен руководству клана.', 'dc-note'));
      return;
    }
    if (settings.replenish) box.append(el('p', 'Полных пополнений в сценарии · ' + score(result.resets), 'dc-note'));
    box.append(el('p', 'Турнир до ' + stamp(row.ends_at) + ' (Якутск)', 'dc-note'));
    const full = result.players.filter(p => p.full).length;
    box.append(el('p', 'По свежим проходкам могут начать ' + score(result.players.length) + ' · пройти ветку целиком ' + score(full), 'dc-note'));
    if (!settings.rates) {
      const edit = el('button', 'Задать очки за заход', 'dc-strategy-button');
      edit.type = 'button';
      edit.onclick = () => {
        $('dc-strategy-settings').open = true;
        $('dc-strategy-rate-0').focus();
      };
      box.append(edit);
      return;
    }
    if (!settings.manual) box.append(el('p', 'Ориентир · ' + score(data.benchmark.rate) + ' очков за заход по замерам ТК. Вклад зависит от фактического результата боя.', 'dc-note'));
    if (row.gap === null || row.gap === 0) return;
    if (!result.team.length) {
      box.append(el('p', 'По доступным веткам в этом сценарии вклад пока не рассчитан.', 'dc-note'));
      return;
    }
    const title = result.sum >= row.gap
      ? 'Состав · ' + score(result.team.length) + ' чел. · ≈ ' + score(result.sum) + ' очков'
      : 'Доступный состав · ' + score(result.team.length) + ' чел. · ≈ ' + score(result.sum) + ' очков';
    box.append(el('h5', title));
    const list = el('ol', undefined, 'dc-strategy-team');
    const names = new Map(data.districts.map(r => [r.id, r.name]));
    for (const player of result.team) {
      const item = el('li');
      item.append(el('strong', player.name + ' · ≈ ' + score(player.points)),
        el('span', 'Узлы ' + player.steps.join(' → ') + ' · О ' + score(player.used[0]) + ' / Б ' + score(player.used[1]) + ' / Банд ' + score(player.used[2])));
      if (player.other.length) {
        const locations = player.other.map(r => (names.get(r.district) ?? r.district) + ' · ' + score(r.points) + ' очков');
        item.append(el('span', 'При переходе под риском сброса · ' + locations.join(', '), 'dc-plan-state warn'));
      } else if (player.slot) {
        item.append(el('span', 'Открыт другой округ · ' + (names.get(player.slot) ?? player.slot), 'dc-plan-state warn'));
      } else if (!player.slotKnown) {
        item.append(el('span', 'Активный округ по HK неизвестен', 'dc-note'));
      }
      list.append(item);
    }
    box.append(list);
  }

  function render() {
    scope.replaceChildren();
    if (!data) return;
    const settings = caseSettings(), selectedSort = $('dc-strategy-sort').value, q = lower($('dc-strategy-search').value).trim();
    const rows = data.districts.filter(row => !q || lower([row.city, row.name, ...row.top.map(clan=>clan.name)].join(' ')).includes(q));
    const results = new Map(rows.map(row => [row.id, data.can_plan && (expanded === row.id || settings.rates) ? scenario(row, settings) : null]));
    if (selectedSort === 'gap') rows.sort((a,b)=>(a.gap ?? Infinity) - (b.gap ?? Infinity));
    if (selectedSort === 'income') rows.sort((a,b)=>(stockAmount(b) ?? -1) - (stockAmount(a) ?? -1));
    if (selectedSort === 'people' && settings.rates) {
      const needed = row => {
        if (row.gap === 0) return 0;
        const result = results.get(row.id);
        return result && row.gap !== null && result.sum >= row.gap ? result.team.length : Infinity;
      };
      rows.sort((a,b) => needed(a) - needed(b) || (a.gap ?? Infinity) - (b.gap ?? Infinity));
    }
    if (!rows.length) scope.append(el('p','Округа по этому запросу не найдены.', 'dc-note'));
    $('dc-strategy-settings').hidden = !data.can_plan;
    $('dc-strategy-benchmark').textContent = data.benchmark
      ? 'Фактические замеры ТК · ' + score(data.benchmark.samples) + ' · ' + score(data.benchmark.rate) + '–' + score(data.benchmark.high) + ' очков за заход. По умолчанию взята нижняя граница наблюдений.'
      : 'Пока мало сопоставимых снимков очков и пройденных узлов. Для расчёта можно ввести свои значения.';
    $('dc-strategy-status').textContent = 'Округов ' + score(rows.length) + ' из ' + score(data.districts.length)
      + ' · ветки текущего турнира ' + score(data.districts.filter(row=>row.graph).length) + ' из ' + score(data.districts.length)
      + (data.can_plan ? (settings.replenish ? ' · сценарий с пополнением в 21:00' : ' · сценарий на текущих проходках') : '');
    for (const row of rows) {
      const card = el('article', undefined, 'dc-strategy-card');
      const heading = el('div', undefined, 'dc-strategy-heading');
      const amount = stockAmount(row);
      heading.append(el('h4', row.city + ' — ' + row.name), el('span', amount === undefined ? 'Доход —' : score(amount) + '/час', 'dc-income'));
      card.append(heading, ranking(row));
      const info = el('div', undefined, 'dc-strategy-info');
      if (row.gap !== null) info.append(el('b', row.gap ? 'До обгона ' + score(row.gap) + ' очков' : 'ТК впереди'));
      else info.append(el('span', row.fresh ? 'Очки для обгона уточняются' : 'Ожидаем свежий рейтинг'));
      info.append(el('span', 'Снимок ' + stamp(row.ranking_at)));
      const isExpanded = expanded === row.id;
      const result = results.get(row.id);
      const summary = eligibleSummary(row, result, settings.rates);
      if (summary && row.gap !== 0) info.append(el('strong', summary, 'dc-strategy-estimate'));
      card.append(info);
      const button = el('button', isExpanded ? 'Свернуть' : buttonTitle, 'dc-strategy-button');
      button.type = 'button';
      button.dataset.districtBranch = row.id;
      button.setAttribute('aria-expanded', String(isExpanded));
      button.onclick = () => {
        expanded = isExpanded ? null : row.id;
        render();
        [...scope.querySelectorAll('[data-district-branch]')].find(n => n.dataset.districtBranch === row.id)?.focus({preventScroll:true});
      };
      card.append(button);
      if (isExpanded) {
        card.classList.add('dc-strategy-expanded');
        const details = el('div', undefined, 'dc-strategy-branch');
        renderBranchDetails(details, row, result, settings);
        card.append(details);
      }
      scope.append(card);
    }
  }

  async function refresh() {
    if (!active || !request || document.hidden || pending) return;
    const epoch = generation;
    const client = request;
    const task = Promise.resolve().then(() => client('/district-strategy'));
    pending = task;
    try {
      const next = await task;
      if (!active || epoch !== generation) return;
      if (next?.schema_version !== 1 || !Array.isArray(next.districts) || !Array.isArray(next.players)) throw Error('Invalid strategy');
      const changed = !data || JSON.stringify([next.districts,next.players,next.can_plan,next.benchmark]) !== JSON.stringify([data.districts,data.players,data.can_plan,data.benchmark]);
      data = next;
      if (changed) render();
    } catch (error) {
      if (!active || epoch !== generation) return;
      if (error?.status === 401 || error?.status === 403) clear();
      $('dc-strategy-status').textContent = data ? 'Обновление не удалось. Показан последний снимок.' : 'Не удалось загрузить топ-3 округов.';
    } finally {
      if (pending === task) pending = null;
    }
  }

  function select(enabled, fn) {
    if (active === enabled && request === fn) return;
    active = enabled;
    request = fn;
    generation++;
    pending = null;
    if (enabled) void refresh();
  }

  function clear() {
    data = null;
    expanded = null;
    routeSelections.clear();
    scope.replaceChildren();
    $('dc-strategy-settings').hidden = true;
    $('dc-strategy-status').textContent = 'Загрузка…';
  }

  $('dc-strategy-search').oninput = render;
  $('dc-strategy-sort').onchange = render;
  $('dc-strategy-settings').oninput = render;
  window.hkDistrictStrategy = {select, refresh, clear};
})();
