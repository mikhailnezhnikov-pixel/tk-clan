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
  const income = r => (r.income || []).find(v => v.currency_id === 'cur_alliance')?.quantity;
  const stamp = at => at ? shortDate.format(new Date(at * 1000)) : '—';
  const range = (low, high) => score(low) + (high === low ? '' : '–' + score(high));
  let request = null, active = false, generation = 0, pending = null, data = null, expanded = null;
  let selected = null, edited = false;
  const routeSelections = new Map();

  function el(tag, value, className) {
    const node = document.createElement(tag);
    if (value !== undefined) node.textContent = value;
    if (className) node.className = className;
    return node;
  }

  function branchesFor(row) {
    const nodes = new Map(row.graph.nodes.map(node => [node.id, node]));
    return row.graph.routes.map(ids => ids.map(id => nodes.get(id)));
  }

  function fullBudget(path) {
    const entries = [0,0,0], start = [0,0,0], rounds = [0,0,0];
    for (const step of path) {
      if (step.kind === null) return null;
      entries[step.kind] += step.entries;
      start[step.kind] = Math.max(start[step.kind],step.start_round);
      rounds[step.kind] = Math.max(rounds[step.kind],step.rounds);
    }
    const total = entries.reduce((a,b)=>a+b,0);
    return total ? {entries, start, rounds, total} : null;
  }

  function comparableBudgets(player, routes) {
    const finished = new Set(player.finished);
    const valid = routes.filter(path => path.length >= finished.size && path.slice(0,finished.size).every(node=>finished.has(node.id)));
    const distinct = new Map();
    for (const path of valid) {
      const budget = fullBudget(player.exact ? path.slice(0,finished.size) : path);
      if (budget) distinct.set(JSON.stringify(budget),budget);
    }
    return [...distinct.values()];
  }

  function reachable(route, budget) {
    const remaining = [...budget.entries];
    const nodes = [];
    let used = 0;
    for (const step of route) {
      const {kind,entries,start_round,rounds} = step;
      if (kind === null || entries > remaining[kind] || start_round > budget.start[kind] || rounds > budget.rounds[kind]) break;
      remaining[kind] -= entries;
      used += entries;
      nodes.push(step.id);
    }
    return {used,nodes};
  }

  function comparePlayer(player, target, routes, sourceRoutes) {
    if (player.district === target.id) return {player, low:0, high:0, already:true};
    const budgets = sourceRoutes ? comparableBudgets(player, sourceRoutes) : [];
    if (!budgets.length) return {player, missing:true};
    let low = null, high = null;
    for (const budget of budgets) {
      let best = {used:0,nodes:[]};
      for (const route of routes) {
        const path = reachable(route,budget);
        if (path.used>best.used || path.used===best.used && path.nodes.length>best.nodes.length) best=path;
      }
      const points = Number(BigInt(player.points) * BigInt(best.used) / BigInt(budget.total));
      if (!low || points < low.points) low = {points, nodes:best.nodes};
      if (!high || points > high.points) high = {points, nodes:best.nodes};
    }
    return {player,low:low.points,high:high.points,firstPath:low.nodes,lastPath:high.nodes};
  }

  function scenario(row, players, routesById) {
    const allRoutes = routesById.get(row.id);
    if (!allRoutes || !players.length) return null;
    const chosen = routeSelections.get(row.graph.operation + ':' + row.id);
    const routes = allRoutes[chosen] ? [allRoutes[chosen]] : allRoutes;
    const contributions = players.map(player => comparePlayer(player,row,routes,routesById.get(player.district)));
    const known = contributions.filter(c=>!c.missing);
    if (!known.length) return {contributions,low:null,high:null};
    const low = known.reduce((sum,c)=>sum+c.low,0), high = known.reduce((sum,c)=>sum+c.high,0);
    return {contributions,low,high};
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
    const stock = fullBudget(route)?.entries;
    const ids = route.map(node=>node.id).join(' → ');
    return stock ? ids + ' · О ' + score(stock[0]) + ' / Б ' + score(stock[1]) + ' / Банд ' + score(stock[2]) : ids;
  }

  function addPlayerControls(players, labels) {
    const select = $('dc-strategy-player'), previous = select.value;
    select.replaceChildren(new Option('Игроки с очками в текущем турнире',''));
    for (const player of data.team_players) {
      if (!selected.has(player.key)) select.append(new Option(player.nickname,player.key));
    }
    if ([...select.options].some(option=>option.value===previous)) select.value=previous;
    $('dc-strategy-add').disabled = !select.value;
    const sum = players.reduce((total,row)=>total+row.points,0);
    $('dc-strategy-team-summary').textContent = 'Состав для перехода · ' + score(players.length) + ' чел. · ' + score(sum) + ' очков сейчас';
    const team = $('dc-strategy-team');
    team.replaceChildren();
    for (const player of players) {
      const name = labels.get(player.key) ?? player.nickname;
      const button = el('button', name + ' ×', 'dc-strategy-button');
      button.type='button';
      button.setAttribute('aria-label','Убрать из состава: '+name);
      button.onclick=()=>{
        selected.delete(player.key);
        edited=true;
        render();
        $('dc-strategy-player').focus({preventScroll:true});
      };
      team.append(button);
    }
    const missing = (data.preset || []).filter(p=>!p.key || !data.team_players.some(row=>row.key===p.key)).map(p=>p.name);
    $('dc-strategy-missing').textContent = !edited && missing.length ? 'Без подтверждённого ника или результата · '+missing.join(', ') : '';
  }

  function renderBranchDetails(box, row, result, routes, districts, labels) {
    if (!routes) {
      box.append(el('p', 'Ожидаем ветки текущей операции от игрового сборщика.', 'dc-note'));
      return;
    }
    const graph = row.graph;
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
    if (!data.can_plan) {
      box.append(el('p', 'Расчёт состава доступен руководству клана.', 'dc-note'));
      return;
    }
    if (!result) {
      box.append(el('p','Выберите игроков с фактическим результатом.', 'dc-note'));
      return;
    }
    const list = el('ol', undefined, 'dc-strategy-team');
    for (const entry of result.contributions) {
      const player = entry.player, name = labels.get(player.key) ?? player.nickname;
      const item = el('li');
      item.append(el('strong',name + ' · ' + (entry.missing ? 'оценка —' : entry.already ? 'уже в округе' : '≈ ' + range(entry.low,entry.high))));
      item.append(el('span', (districts.get(player.district)?.name ?? player.district) + ' · сейчас ' + score(player.points) + ' очков'));
      if (entry.missing) item.append(el('span','Нужна ветка исходного округа.'));
      else if (!entry.already) {
        const path = entry.lastPath.join(' → ');
        if (path) item.append(el('span','Доступные узлы новой ветки · ' + path));
        item.append(el('span',player.exact ? 'На основе подтверждённых пройденных узлов.' :
          'Оценка при полной исходной ветке.'+(player.finished.length ? ' Подтверждено узлов · '+score(player.finished.length) : '')));
        item.append(el('span','При переходе под риском сброса ' + score(player.points) + ' очков.', 'dc-plan-state warn'));
      }
      list.append(item);
    }
    box.append(list);
  }

  function projectionInfo(result, gap) {
    if (!result || result.low === null) return '';
    if (!result.contributions.some(c=>!c.already&&!c.missing)) return '';
    const value = 'Прирост состава ≈ ' + range(result.low,result.high);
    if (gap === null || gap === 0) return value;
    if (result.high < gap) return value + ' · ниже цели';
    return value + (result.low >= gap ? ' · хватает по оценке' : ' · часть вариантов проходит');
  }

  function restoreTeam() {
    selected = null;
    edited = false;
    render();
  }

  function render() {
    scope.replaceChildren();
    if (!data) return;
    const all = new Map(data.districts.map(row=>[row.id,row]));
    const labels = new Map((data.preset || []).filter(p=>p.key).map(p=>[p.key,p.name]));
    if (!selected) selected=new Set(labels.keys());
    const players = data.team_players.filter(player=>selected.has(player.key));
    const routesById = new Map(data.districts.filter(row=>row.graph).map(row=>[row.id,branchesFor(row)]));
    const q = lower($('dc-strategy-search').value).trim();
    const gold = $('dc-strategy-gold'), selectedGold = gold.value;
    const rates = [...new Set(data.districts.map(income).filter(Number.isSafeInteger))].sort((a,b)=>b-a);
    gold.replaceChildren(new Option('Золото альянса · все',''),...rates.map(r=>new Option(score(r)+' золота в час',r)));
    if (rates.some(r=>String(r)===selectedGold)) gold.value=selectedGold;
    const rows = data.districts.filter(row => (!gold.value||String(income(row))===gold.value) &&
      (!q || lower([row.city,row.name,...row.top.map(clan=>clan.name)].join(' ')).includes(q)));
    const results = new Map(rows.map(row=>[row.id,scenario(row,players,routesById)]));
    const selectedSort = $('dc-strategy-sort').value;
    if (selectedSort === 'leaders' && window.tkCompareDistrictGaps) rows.sort(window.tkCompareDistrictGaps);
    if (selectedSort === 'gap') rows.sort((a,b)=>(a.gap ?? Infinity) - (b.gap ?? Infinity));
    if (selectedSort === 'income') rows.sort((a,b)=>(income(b) ?? -1) - (income(a) ?? -1));
    if (selectedSort === 'result') {
      const margin = row => row.gap !== null && row.gap > 0 && results.get(row.id)?.low != null ? results.get(row.id).low-row.gap : -Infinity;
      rows.sort((a,b)=>margin(b)-margin(a) || (a.gap ?? Infinity)-(b.gap ?? Infinity));
    }
    if (!rows.length) scope.append(el('p','Округа по этому запросу не найдены.', 'dc-note'));
    $('dc-strategy-settings').hidden = !data.can_plan;
    if (data.can_plan) addPlayerControls(players,labels);
    $('dc-strategy-status').textContent = 'Округов ' + score(rows.length) + ' из ' + score(data.districts.length)
      + ' · ветки текущего турнира ' + score(routesById.size) + ' из ' + score(data.districts.length)
      + ' · Обновление каждый час, во вторник с 20:45 до 21:00 по Якутску — каждую минуту. Время замера указано в карточке округа.';
    for (const row of rows) {
      const card = el('article', undefined, 'dc-strategy-card');
      const heading = el('div', undefined, 'dc-strategy-heading');
      const amount = income(row);
      heading.append(el('h4', row.city + ' — ' + row.name), el('span', amount === undefined ? 'Доход —' : score(amount) + '/час', 'dc-income'));
      card.append(heading);
      const lead=window.tkCloseDistrictGap?.(row.top);
      if(lead!=null){
        card.classList.add('dc-close-race');
        card.append(el('div','Разрыв 1–2 · '+score(lead)+' очков','dc-close-label'));
      }
      const competitors=el('details');
      competitors.open=!!q;
      competitors.append(el('summary','Соперники в округе'),ranking(row));
      card.append(competitors);
      const info = el('div', undefined, 'dc-strategy-info');
      if (row.gap !== null) info.append(el('b', row.gap ? 'До обгона ' + score(row.gap) + ' очков' : 'ТК впереди'));
      else info.append(el('span', row.fresh ? 'Очки для обгона уточняются' : 'Ожидаем свежий рейтинг'));
      info.append(el('span', 'Снимок ' + stamp(row.ranking_at)));
      const isExpanded = expanded === row.id, result = results.get(row.id);
      const summary = projectionInfo(result,row.gap);
      if (summary) info.append(el('strong',summary,'dc-strategy-estimate'));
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
        renderBranchDetails(details,row,result,routesById.get(row.id),all,labels);
        card.append(details);
      }
      scope.append(card);
    }
  }

  async function refresh() {
    if (!active || !request || document.hidden || pending) return;
    const epoch = generation, client = request;
    const task = Promise.resolve().then(() => client('/district-strategy'));
    pending = task;
    try {
      const next = await task;
      if (!active || epoch !== generation) return;
      if (next?.schema_version !== 1 || !Array.isArray(next.districts) || !Array.isArray(next.team_players)) throw Error('Invalid strategy');
      const changed = !data || JSON.stringify([next.districts,next.team_players,next.can_plan,next.preset]) !== JSON.stringify([data.districts,data.team_players,data.can_plan,data.preset]);
      data = next;
      if (changed) {
        if (!edited) selected=null;
        render();
      }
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
    selected = null;
    edited = false;
    routeSelections.clear();
    scope.replaceChildren();
    $('dc-strategy-team').replaceChildren();
    $('dc-strategy-player').replaceChildren();
    $('dc-strategy-missing').textContent='';
    $('dc-strategy-team-summary').textContent='Состав для перехода';
    $('dc-strategy-settings').hidden = true;
    $('dc-strategy-status').textContent = 'Загрузка…';
  }

  $('dc-strategy-search').oninput = render;
  $('dc-strategy-gold').onchange = render;
  $('dc-strategy-sort').onchange = render;
  $('dc-strategy-player').onchange=()=>{$('dc-strategy-add').disabled=!$('dc-strategy-player').value;};
  $('dc-strategy-add').onclick=()=>{
    const key=$('dc-strategy-player').value;
    if (!key || !selected) return;
    selected.add(key);
    edited=true;
    render();
    $('dc-strategy-player').focus({preventScroll:true});
  };
  $('dc-strategy-restore').onclick=restoreTeam;
  window.hkDistrictStrategy = {select, refresh, clear};
})();
