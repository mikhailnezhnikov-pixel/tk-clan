(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const scope = $('dc-strategy-list');
  if (!scope) return;

  const modes = ['Обычная Яма', 'Яма боссов', 'Яма банд', 'Охота на крыс'];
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

  // Share the graph and computed budgets across filtering, paging and team edits.
  const indexedGraphs = new WeakMap();
  const validPit = n => Number.isInteger(n.kind) && n.kind >= 0 && n.kind < 4 &&
    Number.isSafeInteger(n.entries) && n.entries > 0;
  const emptyPits = () => [0,0,0,0];
  function branchesFor(row) {
    const graph = row.graph;
    if (indexedGraphs.has(graph)) return indexedGraphs.get(graph);
    const nodes = new Map(graph.nodes.map(node => [node.id, node]));
    const routes = graph.routes.map(ids => ids.map(id => nodes.get(id)));
    routes.total = BigInt(routes.length);
    routes.budgets = new Map();
    routes.results = new WeakMap();
    if (graph.compact) {
      const edges = new Map(), layers = new Map();
      for (const n of nodes.values()) {
        edges.set(n, new Set());
        layers.set(n,n.depth);
        for (const child of n.next) edges.get(n).add(nodes.get(child));
      }
      const ordered = [...nodes.values()].sort((a,b) => layers.get(a)-layers.get(b) || a.id-b.id);
      const roots = ordered.filter(n => layers.get(n) === 0);
      const counts = new Map(), cheapest = new Map();
      for (let i=ordered.length-1;i>=0;i--) {
        const node=ordered[i], next=[...edges.get(node)].sort((a,b)=>a.id-b.id);
        edges.set(node,next);
        counts.set(node,next.reduce((sum,n)=>sum+counts.get(n),0n)||1n);
        cheapest.set(node,(node.entries||10001)+(next.length?Math.min(...next.map(n=>cheapest.get(n))):0));
      }
      routes.dag={roots,edges,ordered,layers,cheapest};
      routes.total = roots.reduce((sum,n)=>sum+counts.get(n),0n);
      let offset=0n, list=roots;
      for (const n of routes[0]) {
        for (const candidate of list) {
          if (candidate===n) break;
          offset+=counts.get(candidate);
        }
        list=edges.get(n);
      }
      // The cheapest route is always at position zero, as on smaller maps.
      routes.read = index => {
        if (index===0n) return routes[0];
        let rank=index<=offset?index-1n:index;
        const path=[];
        let options=roots;
        while (options.length) {
          const node=options.find(n=>{
            if (rank<counts.get(n)) return true;
            rank-=counts.get(n);
            return false;
          });
          path.push(node);
          options=edges.get(node);
        }
        return path;
      };
    }
    indexedGraphs.set(graph,routes);
    return routes;
  }

  // The same operation may receive more precise costs which change its
  // ordering. Never silently move a saved choice to another route.
  const selectionKey = row => [row.id, row.graph.operation, row.graph.captured_at].join(':');
  function branchAt(routes,index) {
    if (index==null || index<0n || index>=routes.total) return null;
    return routes.read ? routes.read(index) : routes[Number(index)];
  }

  function budgetKey(budget) {
    return [budget.entries,budget.start,budget.rounds].join('/');
  }

  // At a merge, paths with the same entries and level requirements give
  // exactly the same projection. Keep one such budget per node.
  function graphBudgets(dag,finished,exact) {
    if (exact&&!finished.size) return [];
    const reaching=new Map(), answers=new Map();
    const start={entries:emptyPits(),start:emptyPits(),rounds:emptyPits(),total:0};
    for (const root of dag.roots) reaching.set(root,new Map([['',start]]));
    for (const node of dag.ordered) {
      const depth=dag.layers.get(node);
      if (!validPit(node) || depth<finished.size&&!finished.has(node.id)) continue;
      const next=dag.edges.get(node);
      for (const prefix of reaching.get(node)?.values()||[]) {
        const {kind}=node;
        const budget={entries:[...prefix.entries],start:[...prefix.start],rounds:[...prefix.rounds],
          total:prefix.total+node.entries};
        budget.entries[kind]+=node.entries;
        budget.start[kind]=Math.max(budget.start[kind],node.start_round);
        budget.rounds[kind]=Math.max(budget.rounds[kind],node.rounds);
        const key=budgetKey(budget);
        if (exact ? depth+1===finished.size : !next.length&&depth+1>=finished.size) {
          answers.set(key,budget);
        } else for (const child of next) {
          if (!reaching.has(child)) reaching.set(child,new Map());
          reaching.get(child).set(key,budget);
        }
      }
      reaching.delete(node);
    }
    return [...answers.values()];
  }

  // A transfer can stop at any prefix of a route. Build the prefix index
  // once, keeping the server order for equal cost and length. The first
  // matching prefix spends the most entries without borrowing from another pit.
  function indexPrefixes(routes) {
    const prefixes=[], visited=new Map();
    for (const route of routes) {
      const cost=new Int32Array(12);
      let used=0, prefix=0;
      for(let i=0;i<route.length;i++) {
        const node=route[i];
        if (!validPit(node)) break;
        const k=node.kind;
        cost[k]+=node.entries;
        cost[k+4]=Math.max(cost[k+4],node.start_round);
        cost[k+8]=Math.max(cost[k+8],node.rounds);
        used+=node.entries;
        // The API checks that node IDs are integers from 1 through 1000.
        const edge=prefix*1024+node.id;
        prefix=visited.get(edge);
        if (prefix!==undefined) continue;
        prefix=prefixes.length+1;
        visited.set(edge,prefix);
        prefixes.push({route,length:i+1,used,cost:cost.slice()});
      }
    }
    prefixes.sort((a,b)=>b.used-a.used||b.length-a.length);
    const costs=new Int32Array(prefixes.length*12);
    for(let i=0;i<prefixes.length;i++){
      costs.set(prefixes[i].cost,i*12);
      prefixes[i].cost=null;
    }
    const empty={used:0,nodes:[]};
    return budget => {
      const e=budget.entries, s=budget.start, r=budget.rounds;
      const a=e[0], b=e[1], c=e[2], d=e[3]??0;
      for(let i=0;i<costs.length;i+=12){
        if(costs[i]>a||costs[i+1]>b||costs[i+2]>c||costs[i+3]>d||
          costs[i+4]>s[0]||costs[i+5]>s[1]||costs[i+6]>s[2]||costs[i+7]>(s[3]??0)||
          costs[i+8]>r[0]||costs[i+9]>r[1]||costs[i+10]>r[2]||costs[i+11]>(r[3]??0))continue;
        const hit=prefixes[i/12];
        return hit.result??={used:hit.used,nodes:hit.route.slice(0,hit.length).map(n=>n.id)};
      }
      return empty;
    };
  }


  function bestReachable(routes,budget) {
    const cached=routes.results?.get(budget);
    if(cached) return cached;
    let best;
    if(!routes.read&&routes.length===1){
      best=reachable(routes[0],budget);
    } else if(!routes.read){
      routes.lookup??=indexPrefixes(routes);
      best=routes.lookup(budget);
    } else {
      const {roots,edges,cheapest}=routes.dag, memo=new Map();
      function visit(node,remaining) {
        const id=node.id+'/'+remaining.join(',');
        if (memo.has(id)) return memo.get(id);
        const k=node.kind;
        if (!validPit(node) || node.entries>(remaining[k]??0) || node.start_round>budget.start[k] || node.rounds>budget.rounds[k]) {
          return {used:0,nodes:[],cost:cheapest.get(node)};
        }
        const rest=[...remaining];
        rest[k]-=node.entries;
        const tail=choose(edges.get(node),rest);
        const path={used:node.entries+tail.used,nodes:[node.id,...tail.nodes],cost:node.entries+tail.cost};
        memo.set(id,path);
        return path;
      }
      function choose(nodes,remaining) {
        let winner=null;
        for (const node of nodes) {
          const path=visit(node,remaining);
          if (!winner||path.used>winner.used||path.used===winner.used&&
            (path.nodes.length>winner.nodes.length||path.nodes.length===winner.nodes.length&&path.cost<winner.cost)) winner=path;
        }
        return winner||{used:0,nodes:[],cost:0};
      }
      best=choose(roots,budget.entries);
    }
    routes.results?.set(budget,best);
    return best;
  }


  function fullBudget(path) {
    const entries = emptyPits(), start = emptyPits(), rounds = emptyPits();
    for (const step of path) {
      if (!validPit(step)) return null;
      entries[step.kind] += step.entries;
      start[step.kind] = Math.max(start[step.kind],step.start_round);
      rounds[step.kind] = Math.max(rounds[step.kind],step.rounds);
    }
    const total = entries.reduce((a,b)=>a+b,0);
    return total ? {entries, start, rounds, total} : null;
  }

  function comparableBudgets(player, routes) {
    const finished = new Set(player.finished);
    const key=Number(player.exact)+'/'+[...finished].sort((a,b)=>a-b).join(',');
    if (routes.budgets?.has(key)) return routes.budgets.get(key);
    if (routes.read) {
      const result=graphBudgets(routes.dag,finished,player.exact);
      routes.budgets.set(key,result);
      return result;
    }
    const valid = routes.filter(path => path.length >= finished.size && path.slice(0,finished.size).every(node=>finished.has(node.id)));
    const distinct = new Map();
    for (const path of valid) {
      const budget = fullBudget(player.exact ? path.slice(0,finished.size) : path);
      if (budget) distinct.set(budgetKey(budget),budget);
    }
    const result=[...distinct.values()];
    routes.budgets?.set(key,result);
    return result;
  }

  function reachable(route, budget) {
    const remaining = [...budget.entries];
    const nodes = [];
    let used = 0;
    for (const step of route) {
      const {kind,entries,start_round,rounds} = step;
      if (!validPit(step) || entries > (remaining[kind] ?? 0) || start_round > budget.start[kind] || rounds > budget.rounds[kind]) break;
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
      const best = bestReachable(routes,budget);
      const points = Number(BigInt(player.points) * BigInt(best.used) / BigInt(budget.total));
      if (!low || points < low.points) low = {points, nodes:best.nodes};
      if (!high || points > high.points) high = {points, nodes:best.nodes};
    }
    return {player,low:low.points,high:high.points,firstPath:low.nodes,lastPath:high.nodes};
  }

  function scenario(row, players, routesById) {
    const allRoutes = routesById.get(row.id);
    if (!allRoutes || !players.length) return null;
    const chosen = routeSelections.get(selectionKey(row));
    const pinned=branchAt(allRoutes,chosen);
    let routes=allRoutes;
    if (pinned) {
      if (allRoutes.chosen?.index!==chosen) {
        const single=[pinned];
        single.results=new WeakMap();
        allRoutes.chosen={index:chosen, routes:single};
      }
      routes=allRoutes.chosen.routes;
    }
    const cached=routes.contributions??=new WeakMap();
    const contributions = players.map(player => {
      const source=routesById.get(player.district);
      const entry=cached.get(player);
      if (entry && entry.source===source) return entry.value;
      const value=comparePlayer(player,row,routes,source);
      cached.set(player,{source,value});
      return value;
    });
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
    return stock ? ids + ' · О ' + score(stock[0]) + ' / Б ' + score(stock[1]) + ' / Банд ' + score(stock[2]) + (stock[3] ? ' / Крысы ' + score(stock[3]) : '') : ids;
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
    const graphKey = selectionKey(row);
    const saved = routeSelections.get(graphKey);
    const chosen = saved!=null && saved<routes.total ? saved : undefined;
    const limit=40n;
    let offset=(chosen??0n)/limit*limit;
    const page=el('div',undefined,'dc-route-pages');
    const previous=el('button','‹'), next=el('button','›');
    previous.type=next.type='button';
    previous.setAttribute('aria-label','Предыдущие ветки');
    next.setAttribute('aria-label','Следующие ветки');
    const number=el('input');
    number.type='text';
    number.inputMode='numeric';
    number.setAttribute('aria-label','Номер страницы веток');
    const pages=(routes.total+limit-1n)/limit;
    number.maxLength=String(pages).length;
    page.append(previous,el('span','Стр.'),number,el('span','из '+formatter.format(pages)),next);
    function drawOptions() {
      select.replaceChildren(new Option('Подобрать ветку каждому игроку','auto'));
      function add(i) {
        const label=(routes.total>limit?'№ '+formatter.format(i+1n)+' · ':'')+pathLabel(branchAt(routes,i));
        select.append(new Option(label,String(i)));
      }
      if(chosen!=null&&(chosen<offset||chosen>=offset+limit)) add(chosen);
      for(let i=offset;i<routes.total&&i<offset+limit;i++) add(i);
      select.value=String(chosen??'auto');
      number.value=String(offset/limit+1n);
      previous.disabled=offset===0n;
      next.disabled=offset+limit>=routes.total;
    }
    previous.onclick=()=>{offset-=limit;drawOptions();};
    next.onclick=()=>{offset+=limit;drawOptions();};
    number.onchange=()=>{
      const n=/^[0-9]+$/.test(number.value)?BigInt(number.value):0n;
      if (n>0n&&n<=pages) offset=(n-1n)*limit;
      drawOptions();
    };
    number.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();number.blur();}};
    drawOptions();
    select.onchange=()=>{
      if (select.value==='auto') routeSelections.delete(graphKey);
      else routeSelections.set(graphKey,BigInt(select.value));
      render();
      scope.querySelector('.dc-strategy-branch-control select')?.focus({preventScroll:true});
    };
    controls.append(select);
    if(routes.total>limit) controls.append(page);
    box.append(el('p','Веток '+formatter.format(routes.total)+' · игровой снимок '+stamp(graph.captured_at),'dc-note'),controls);
    const currentRoute=branchAt(routes,chosen??0n);

    if (currentRoute) {
      const stock = fullBudget(currentRoute)?.entries;
      if (stock) {
        const totals = stock.flatMap((amount,k) => amount ? [modes[k] + ' ×' + score(amount)] : []);
        box.append(el('p', 'Проходки по ветке · ' + totals.join(' · '), 'dc-note dc-route-entries'));
      } else {
        box.append(el('p', 'У части узлов пока нет условий боя. Расход проходок уточняется.', 'dc-note'));
      }
      const note = el('details', undefined, 'dc-strategy-steps');
      note.append(el('summary', chosen === undefined ? 'Самая короткая по заходам ветка' : 'Узлы выбранной ветки'));
      const steps = el('ol');
      for (const node of currentRoute) {
        const hunt = node.mode === 'PIT_GENERALS';
        const title = hunt ? modes[3] : modes[node.kind] || node.mode;
        const start = node.kind === 3 ? '' : ' · старт с раунда ' + score(node.start_round);
        const conditions = validPit(node) ? ' ×' + score(node.entries) + start : ' · расход уточняется';
        steps.append(el('li', 'Узел ' + node.id + ' · ' + title + conditions));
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
      const branches=routesById.get(row.id);
      if (branches) info.append(el('span','Веток '+formatter.format(branches.total),'dc-route-count'));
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
      if (changed) {
        data = next;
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
