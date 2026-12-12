(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let request=null, active=false, timer=0, busy=false, data=null, openIds=new Set(), openClanIds=new Set(), canCapacity=false, generation=0, weekPlan=null, selectedTab='plan';
  const format=new Intl.NumberFormat('ru-RU');
  const score=v=>{try{return typeof v==='string'&&/^\d+$/.test(v)?format.format(BigInt(v)):Number.isSafeInteger(v)?format.format(v):'—';}catch(_){return '—';}};
  const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value??'—';if(cls)n.className=cls;return n;};
  const lower=v=>String(v??'').toLocaleLowerCase('ru-RU');
  function status(message,error=false){const el=$('dc-message');el.textContent=message;el.dataset.error=String(error);}
  function income(row){
    if(!Array.isArray(row.income))return ['Доход —',true];
    if(!row.income.length)return ['Нет дохода',true];
    return [row.income.map(r=>score(r.quantity)+'/час'+(r.currency_id==='cur_alliance'?'':' · '+r.currency_id)).join(' · '),false];
  }
  function table(rows,aggregate=false){
    const t=document.createElement('table');t.className='dc-table';
    const h=document.createElement('thead'),hr=document.createElement('tr');
    for(const [v,c] of [['#','rank'],['Клан',''],['Очки','score'],...(aggregate?[['Округов','count']]:[])]){const th=text('th',v,c);th.scope='col';hr.append(th);}h.append(hr);t.append(h);
    const body=document.createElement('tbody');
    for(const r of rows){const tr=document.createElement('tr');tr.append(text('td',r.rank,'rank'),text('td',r.name),text('td',score(r.points),'score'));if(aggregate)tr.append(text('td',score(r.regions),'count'));body.append(tr);}
    t.append(body);return t;
  }
  function fillCities(){
    const el=$('dc-city'),selected=el.value;el.replaceChildren(new Option('Все города',''));
    for(const c of [...new Set(data.districts.map(r=>r.city))].sort((a,b)=>a.localeCompare(b,'ru')))el.add(new Option(c,c));
    el.value=[...el.options].some(o=>o.value===selected)?selected:'';
  }
  function renderRegions(){
    const el=$('dc-list');el.replaceChildren();
    if(!data)return;
    const city=$('dc-city').value,q=lower($('dc-search').value).trim();
    const rows=data.districts.filter(r=>(!city||r.city===city)&&(!q||lower(r.city+' '+r.name).includes(q)||r.ranking.some(x=>lower(x.name).includes(q))));
    if(!rows.length){el.append(text('div','Нет округов по выбранному фильтру.','dc-empty'));return;}
    for(const r of rows){
      const d=document.createElement('details');d.className='dc-region';d.dataset.key=r.district_id;d.open=openIds.has(r.district_id);
      d.addEventListener('toggle',()=>{if(d.open)openIds.add(r.district_id);else openIds.delete(r.district_id);});
      const summary=document.createElement('summary');const [amount,unknown]=income(r);
      summary.append(text('span',r.city+' — '+r.name,'dc-title'),text('span',amount,'dc-income'+(unknown?' unknown':'')));d.append(summary);
      const body=document.createElement('div');body.className='dc-body';
      const owner=r.owner_status==='owned'?(r.owner?.name??'—'):r.owner_status==='unowned'?'Без владельца':'Неизвестно';
      body.append(text('div','Владелец: '+owner,'dc-owner'));
      if(r.ranking.length)body.append(table(r.ranking.slice(0,5)));
      else body.append(text('div','Рейтинг пока не получен.','dc-empty'));
      d.append(body);el.append(d);
    }
  }
  function renderAggregate(){
    const el=$('dc-aggregate-list');el.replaceChildren();if(!data)return;
    const a=data.aggregate,q=lower($('dc-clan-search').value).trim();
    $('dc-coverage').textContent='Полные рейтинги: '+score(a.covered_districts)+' из '+score(a.total_districts)+' · строк: '+score(a.returned_rows)+(a.complete?'':' · сбор ещё продолжается');
    const rows=a.ranking.filter(r=>!q||lower(r.name).includes(q));
    if(rows.length)el.append(table(rows,true));else el.append(text('div',q?'Клан не найден.':'Полные данные ещё собираются.','dc-empty'));
  }
  function renderClan(){
    const el=$('dc-tk-list'),stats=$('dc-tk-stats'),note=$('dc-tk-note');if(!el||!stats||!note)return;el.replaceChildren();stats.replaceChildren();
    const tk=data?.top_king;
    if(!tk||!Array.isArray(tk.districts)){stats.textContent='Сводка ещё загружается.';return;}
    for(const [label,value] of [['Захвачено',tk.owned],['В рейтингах',tk.ranked],['Состав получен',score(tk.members_covered)+' / '+score(tk.districts.length)]]){
      const card=text('div','','dc-tk-metric');card.append(text('span',label),text('strong',typeof value==='number'?score(value):value));stats.append(card);
    }
    note.textContent=(tk.owned===0?'По текущим данным захваченных округов пока нет. ':'')+'Место в турнире не означает владение. Нажмите округ, чтобы увидеть очки участников.';
    if(!tk.districts.length){el.append(text('div','Пока нет подтверждённых округов Top King.','dc-empty'));return;}
    for(const r of tk.districts){
      const d=document.createElement('details');d.className='dc-region dc-tk-region';d.open=openClanIds.has(r.district_id);
      d.addEventListener('toggle',()=>{if(d.open)openClanIds.add(r.district_id);else openClanIds.delete(r.district_id);});
      const summary=document.createElement('summary'),title=text('span','','dc-tk-title');title.append(text('span',r.city+' — '+r.name,'dc-title'),text('span',r.owned?'Захвачен Top King':r.owner_status==='unowned'?'Без владельца':r.owner_status==='owned'?'Другой владелец':'Владелец неизвестен','dc-tk-owner'+(r.owned?' owned':'')));
      const rank=text('span','','dc-tk-rank');rank.append(text('b',r.rank==null?'Место —':score(r.rank)+' место'),text('span',r.points==null?'Очки —':score(r.points)+' очков'));
      summary.append(title,rank);d.append(summary);
      const body=text('div','','dc-body');body.append(text('div','Доход: '+income(r)[0],'dc-owner'));
      if(Array.isArray(r.players)){
        body.append(text('div','Игроков с результатом: '+score(r.players.length),'dc-owner'));
        if(r.players.length){
          const t=table(r.players);t.querySelector('th:nth-child(2)').textContent='Игрок';body.append(t);
        }else body.append(text('div','В текущем турнире нет игроков с результатом.','dc-empty'));
      }else body.append(text('div','Состав ещё не обновлён; ожидаем данные игры.','dc-empty'));
      d.append(body);el.append(d);
    }
  }
  function validate(d){
    if(!d||d.schema_version!==1||!Array.isArray(d.districts)||!d.aggregate||!Array.isArray(d.aggregate.ranking))throw Error('invalid data');
    for(const r of d.districts)if(!r||typeof r.district_id!=='string'||typeof r.city!=='string'||typeof r.name!=='string'||!Array.isArray(r.ranking))throw Error('invalid district');
    return d;
  }
  const planDate=t=>new Date(t*1000).toLocaleString('ru-RU',{timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit'});
  const sumPlan=(days,k)=>days.reduce((s,d)=>s.map((v,i)=>v+(d[k]?.[i]||0)),[0,0,0]);
  function weekPlanStatus(p,region,day){
    const q=p.progress||{},nodes=p.days.slice(0,day===0?7:day).flatMap(d=>d.nodes),done=Array.isArray(q.finished)?q.finished:null;
    if(!nodes.length)return ['Плановых узлов нет','muted'];
    if(!q.fresh||!done)return [q.observed_at?'Отчёт устарел':'Нет свежего отчёта','muted'];
    if(q.region!==region)return [q.region?'Другой округ':'Операция не открыта','warn'];
    if(nodes.every(n=>done.includes(n)))return ['✓ План выполнен','ok'];
    if(done.length>=new Set(nodes).size)return ['Другая ветка · '+done.length+' узл.','muted'];
    return ['Прогресс '+done.length+'/'+new Set(nodes).size+' узл.','warn'];
  }
  function renderRatStatus(query){
    const box=$('dc-rat-list');if(!box)return;box.replaceChildren();const rows=(weekPlan?.rats||[]).filter(r=>!query||lower(r.name).includes(query));
    if(!rows.length){box.append(text('p','Нет данных об охоте.','dc-empty'));return;}
    const t=text('table','','dc-table dc-rat-table'),h=document.createElement('thead'),hr=document.createElement('tr');for(const v of ['Игрок','Остаток / лимит','Статус'])hr.append(text('th',v));h.append(hr);t.append(h);const body=document.createElement('tbody');
    for(const r of rows){const tr=document.createElement('tr'),remaining=r.fresh?r.remaining:null;tr.append(text('td',r.name),text('td',score(remaining)+' / '+score(r.fresh?r.maximum:null),r.fresh&&remaining>0?'dc-plan-state warn':''),text('td',!r.fresh?(r.observed_at?'Отчёт устарел':'Нет данных'):r.active===true?'Активная охота':remaining===0?'Бесплатных нет':remaining>0?'Есть заходы':'Остаток неизвестен'));body.append(tr)}t.append(body);box.append(t);
  }
  const pitNames=['Обычная Яма','Яма боссов','Яма банд'];
  const planHour=t=>new Date(t*1000).toLocaleString('ru-RU',{timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  function selectDistrictTab(name){
    const buttons=[...document.querySelectorAll('[data-dc-tab]')];
    selectedTab=buttons.some(button=>button.dataset.dcTab===name&&!button.hidden)?name:'plan';
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.dcTab===selectedTab)));
    document.querySelectorAll('[data-dc-panel]').forEach(panel=>{panel.hidden=panel.dataset.dcPanel!==selectedTab;});
    window.hkDistrictStrategy?.select(active&&selectedTab==='strategy',request);
  }
  function renderPlanSummary(){
    const box=$('dc-plan-summary');box.replaceChildren();if(!weekPlan)return;
    for(const group of weekPlan.groups){
      const card=text('section','','dc-plan-card');
      card.append(text('h3',group.title),text('strong',score(group.actual_points)+' очков','dc-plan-live'));
      if(group.score_at)card.append(text('span','Снимок '+planHour(group.score_at)+' (Якутск)'));
      if(Number.isSafeInteger(group.day_points))card.append(text('span','Снимок перед сбросом '+planHour(group.day_baseline_at)+' → сейчас · +'+score(group.day_points)));
      const archive=document.createElement('details');archive.append(text('summary','Исходная оценка недели'));
      const old=group.players.reduce((sum,row)=>sum+row.pool_score,0);
      archive.append(text('p',score(old)+' очков при накоплении заходов. '+(group.actual_points>old?'Факт уже выше этой оценки.':'Расчёт сделан до начала недели.'),'dc-note'));card.append(archive);box.append(card);
    }
  }
  function renderWeekPlan(){
    const box=$('dc-plan-personal'),list=$('dc-plan-rows');box.replaceChildren();list.replaceChildren();if(!weekPlan)return;
    const selected=$('dc-plan-player').value,day=Number($('dc-plan-day').value);
    if(selected==='all'){
      for(const group of weekPlan.groups){
        const region=text('section','','dc-plan-group');region.append(text('h4',group.title));
        const rows=group.players.map((player,index)=>({rank:index+1,name:player.name,points:player.progress?.points}));
        const standings=table(rows);standings.querySelector('th:nth-child(2)').textContent='Игрок';
        region.append(standings);list.append(region);
      }
      return;
    }
    const group=weekPlan.groups.find(g=>g.players.some(p=>p.nickname===selected));
    const player=group?.players.find(p=>p.nickname===selected);
    if(!player){box.append(text('p','Выберите игрока, чтобы открыть его действия по дням.','dc-empty'));return;}
    const progress=player.progress||{},confirmed=progress.fresh&&progress.region===group.id&&Array.isArray(progress.finished),finished=new Set(confirmed?progress.finished:[]);
    const route=player.days.flatMap(d=>d.steps||[]);
    const completedPrefix=new Set(route.slice(0,finished.size).map(step=>step.node));
    const divergent=confirmed&&route.length>0&&progress.finished.some(node=>!completedPrefix.has(node));
    const [state,kind]=weekPlanStatus(player,group.id,day);
    box.append(text('h4',player.name+' · '+group.title),text('div','Очки в игре: '+score(progress.points),'dc-plan-actual'),text('p',progress.day_activity==='active'&&!confirmed?'Есть прирост очков за игровой день.':state,'dc-plan-state '+kind));
    if(divergent)box.append(text('p','В игре выбрана другая ветка. Плановые шаги ниже требуют сверки с открытыми узлами в игре.','dc-plan-state warn'));
    if(progress.fresh&&progress.region&&progress.region!==group.id)box.append(text('p','В игре открыт другой округ. Сверьте своё назначение.','dc-plan-state warn'));
    if(confirmed&&!divergent){
      const next=route.find(step=>!finished.has(step.node));
      if(next&&!next.conditional)box.append(text('p','Следующий узел по плану: '+next.node+' · '+pitNames[next.kind]+' ×'+score(next.entries),'dc-note'));
    }
    const indexes=day===0?[0,1,2,3,4,5,6]:[day-1];
    for(const index of indexes){
      const planned=player.days[index];if(!planned)continue;
      const card=text('section','','dc-plan-day-card');card.append(text('h5','День '+(index+1)+' · '+planDate(weekPlan.starts_at+index*86400)+'–'+planDate(weekPlan.starts_at+(index+1)*86400)));
      if(!planned.steps){
        card.append(text('p',planned.nodes.length?'Узлы: '+planned.nodes.join(' → '):'Проходы на этот день не запланированы.','dc-note'));box.append(card);continue;
      }
      if(!planned.steps.length){card.append(text('p','Проходы на этот день не запланированы.','dc-note'));box.append(card);continue;}
      const actions=document.createElement('ol');actions.className='dc-plan-steps';
      const passes=planned.passes.flatMap((count,i)=>count?[pitNames[i]+' ×'+score(count)]:[]);
      if(passes.length)card.append(text('p','Бесплатные по плану · '+passes.join(' · '),'dc-note'));
      for(const step of planned.steps){
        const done=finished.has(step.node),item=text('li','','dc-plan-step'+(done?' dc-plan-step-done':''));
        item.append(text('strong',(done?'✓ ':'')+'Узел '+step.node+' · '+pitNames[step.kind]+' ×'+score(step.entries)),text('span','Старт с раунда '+step.start_round+' · минимум +'+step.min_levels+' ур.'));
        if(step.conditional&&!done)item.append(text('span',step.shortage?'Для продолжения не хватает '+score(step.shortage)+' заходов':'После предыдущего условного узла','dc-plan-state warn'));
        actions.append(item);
      }
      card.append(actions);box.append(card);
    }
  }
  async function loadWeekPlan(epoch){
    if(!$('dc-plan'))return;
    try{
      const d=await request('/district-plan');if(!active||epoch!==generation)return;
      const p=d?.plan;
      if(!p){clearWeekPlan();$('dc-plan-status').textContent='План ещё не опубликован.';return;}
      if(p.schema_version!==1||!Array.isArray(p.groups)||!Array.isArray(p.pending))throw Error('invalid plan');
      if(weekPlan&&JSON.stringify(weekPlan)===JSON.stringify(p))return;
      const previous=weekPlan,select=$('dc-plan-day'),selected=select.value;
      const playerSelect=$('dc-plan-player'),chosen=playerSelect.value;
      weekPlan=p;
      const dayNow=Math.max(1,Math.min(7,Math.floor((Date.now()/1000-p.starts_at)/86400)+1));
      select.replaceChildren(new Option('Вся неделя','0'),...Array.from({length:7},(_,i)=>new Option('День '+(i+1)+' · '+planDate(p.starts_at+i*86400)+'–'+planDate(p.starts_at+(i+1)*86400),String(i+1))));
      select.value=previous&&previous.starts_at===p.starts_at&&selected!==''?selected:String(dayNow);
      playerSelect.replaceChildren(new Option('Выберите игрока',''),new Option('Весь состав','all'));
      for(const g of p.groups){
        const group=document.createElement('optgroup');group.label=g.title;
        for(const player of [...g.players].sort((a,b)=>a.name.localeCompare(b.name,'ru'))){
          group.append(new Option(player.name+(player.nickname===d.viewer_nickname?' · мой план':''),player.nickname));
        }
        playerSelect.append(group);
      }
      const wanted=previous?chosen:d.viewer_nickname;
      if(wanted&&[...playerSelect.options].some(option=>option.value===wanted))playerSelect.value=wanted;
      const assigned=p.groups.reduce((sum,g)=>sum+g.players.length,0),ended=Date.now()/1000>=p.ends_at;
      $('dc-plan-status').textContent=(ended?'Архив · ':'')+planDate(p.starts_at)+'–'+planDate(p.ends_at)+' · '+assigned+'/'+p.total_members+' игроков · игровой день с 21:00 (Якутск)';
      renderPlanSummary();renderRatStatus(lower($('dc-rat-search').value).trim());
      $('dc-plan-pending').textContent=p.pending.length?'Ожидаем данные: '+p.pending.join(', '):'Все игроки распределены.';
      renderWeekPlan();
    }catch(error){if(active&&epoch===generation){if(error?.status===401||error?.status===403)clearWeekPlan();$('dc-plan-status').textContent=weekPlan?'Обновить план не удалось; показана предыдущая версия.':'План пока недоступен.';}}
  }
  function clearWeekPlan(){weekPlan=null;$('dc-plan-rows')?.replaceChildren();$('dc-plan-summary')?.replaceChildren();$('dc-rat-list')?.replaceChildren();if($('dc-plan-pending'))$('dc-plan-pending').textContent='';$('dc-plan-personal')?.replaceChildren();$('dc-plan-player')?.replaceChildren();if($('dc-plan-status'))$('dc-plan-status').textContent='Загрузка…';}
  async function renderCapacity(epoch){
    if(!canCapacity||!$('dc-capacity'))return;
    try{
      const d=await request('/pit-capacity');if(!active||!canCapacity||epoch!==generation)return;
      if(!Array.isArray(d.rows))throw Error('invalid capacity');
      const list=$('dc-capacity-list');list.replaceChildren();
      const stocks=Number.isSafeInteger(d.entry_tokens_fresh)?' · свежие запасы жетонов '+score(d.entry_tokens_fresh)+' / '+score(d.eligible):'';
      $('dc-capacity-status').textContent='Проходки '+score(d.received)+' / '+score(d.eligible)+' связанных лицензий · свежие '+score(d.fresh)+stocks+' · участников '+score(d.members_total)+(d.baseline_count!=null?' · старая таблица: '+score(d.baseline_count)+' (сопоставлено '+score(d.baseline_matched)+')':'');
      const t=text('table','','dc-table dc-capacity-table'),h=document.createElement('thead'),hr=document.createElement('tr');
      for(const v of ['Игрок','Жетоны входа','Обычная','Боссов','Банд','С перестановкой (О / Б / Банд)','Обновление проходок'])hr.append(text('th',v));h.append(hr);t.append(h);
      const body=document.createElement('tbody');
      const rows=[...d.rows,...(d.baseline_unmatched||[]).map(b=>({nickname:b.name,baseline:b,unmatched:true}))];
      rows.sort((a,b)=>Number(!!(b.observed_at||b.entry_tokens_at))-Number(!!(a.observed_at||a.entry_tokens_at))||Number(!!b.baseline)-Number(!!a.baseline));
      for(const r of rows){const tr=document.createElement('tr');tr.append(text('td',r.nickname||'Имя неизвестно'));
        const stock=text('td','','dc-capacity-cell dc-entry-stock');
        stock.append(text('b',score(r.entry_tokens)));
        if(r.entry_tokens_at)stock.append(text('small',planHour(r.entry_tokens_at)+(r.entry_tokens_fresh?'':' · устарело')));
        tr.append(stock);
        for(let i=0;i<3;i++){const row=r.rows?.[i],cell=text('td','','dc-capacity-cell');cell.append(text('b',Array.isArray(row)?score(row[0])+' / '+score(row[1]):'—'),text('small',Array.isArray(row)&&row[2]!=null?'MAX '+score(row[2]):'MAX —'));tr.append(cell);}
        const old=r.baseline;const historical=text('td','','dc-capacity-history');historical.append(text('b',Array.isArray(old?.values)?old.values.map(score).join(' / '):'—'));if(old)historical.append(text('small','Старая таблица'+(r.unmatched?' · не сопоставлен':'')));tr.append(historical);
        const stamp=r.observed_at?new Date(r.observed_at*1000).toLocaleString('ru-RU',{timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Нет свежего отчёта';tr.append(text('td',stamp+(r.observed_at&&!r.fresh?' · устарело':'')));body.append(tr);}
      t.append(body);list.append(t);
    }catch(_){if(active&&canCapacity&&epoch===generation)$('dc-capacity-status').textContent='Не удалось обновить данные заходов.';}
  }
  async function refresh(){
    if(!active||busy||document.hidden||!request)return;busy=true;const epoch=generation;const capacityTask=renderCapacity(epoch),planTask=loadWeekPlan(epoch),strategyTask=window.hkDistrictStrategy?.refresh();$('dc-refresh').disabled=true;
    if(!data)status('Загружаю округа…');
    try{
      const next=validate(await request('/district-rankings'));
      if(!active||epoch!==generation)return;
      const changed=!data||JSON.stringify([data.districts,data.aggregate,data.top_king])!==JSON.stringify([next.districts,next.aggregate,next.top_king]);
      data=next;if(changed){fillCities();renderRegions();renderAggregate();renderClan();}
      status('Округов: '+score(data.districts.length)+' · обновляется автоматически');
    }catch(_){if(active&&epoch===generation)status(data?'Не удалось обновить; показаны предыдущие данные.':'Не удалось загрузить статистику округов.',true);}
    finally{await Promise.all([capacityTask,planTask,strategyTask]);busy=false;$('dc-refresh').disabled=false;if(active&&epoch!==generation)void refresh();}
  }
  function open(fn,manage=false){
    generation++;window.hkDistrictStrategy?.select(false,null);window.hkDistrictStrategy?.clear();request=fn;canCapacity=!!manage;clearCapacity();clearWeekPlan();document.querySelector('[data-dc-tab=limits]').hidden=!canCapacity;active=true;selectDistrictTab(new URLSearchParams(location.search).get('section')||'plan');clearInterval(timer);void refresh();
    timer=setInterval(()=>void refresh(),60000);
  }
  function clearCapacity(){ $('dc-capacity-list')?.replaceChildren();if($('dc-capacity-status'))$('dc-capacity-status').textContent='Загрузка…'; }
  function close(){generation++;active=false;canCapacity=false;clearCapacity();clearWeekPlan();document.querySelector('[data-dc-tab=limits]').hidden=true;selectDistrictTab('plan');window.hkDistrictStrategy?.clear();clearInterval(timer);}
  $('dc-plan-day').onchange=renderWeekPlan;
  $('dc-plan-player').onchange=renderWeekPlan;
  $('dc-rat-search').oninput=()=>renderRatStatus(lower($('dc-rat-search').value).trim());
  document.querySelectorAll('[data-dc-tab]').forEach(button=>{button.onclick=()=>selectDistrictTab(button.dataset.dcTab);});
  $('dc-refresh').onclick=()=>void refresh();
  $('dc-city').onchange=renderRegions;
  $('dc-search').oninput=renderRegions;
  $('dc-clan-search').oninput=renderAggregate;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active)void refresh();});
  window.hkDistrictCabinet={open,close};
})();
