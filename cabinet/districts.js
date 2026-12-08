(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let request=null, active=false, timer=0, busy=false, data=null, openIds=new Set(), openClanIds=new Set(), canCapacity=false, generation=0, weekPlan=null;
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
  function renderWeekPlan(){
    if(!weekPlan)return;
    const list=$('dc-plan-rows'),query=lower($('dc-plan-search').value).trim(),day=Number($('dc-plan-day').value);list.replaceChildren();renderRatStatus(query);
    for(const g of weekPlan.groups){
      const section=text('section','','dc-plan-group');section.append(text('h4',g.title+' · '+g.players.length+' игроков'));
      const t=text('table','','dc-table dc-plan-table'),h=document.createElement('thead'),hr=document.createElement('tr');
      for(const label of ['Игрок','Обычн.','Боссов','Банд','Узлы','Доп. заходы']){const th=text('th',label);th.scope='col';hr.append(th)}h.append(hr);t.append(h);
      const body=document.createElement('tbody');let count=0;
      for(const p of g.players){if(query&&!lower(p.name+' '+p.nickname).includes(query))continue;count++;
        const days=day===0?p.days:[p.days[day-1]],passes=sumPlan(days,'passes'),extra=sumPlan(days,'extra'),nodes=days.flatMap(d=>d.nodes),r=document.createElement('tr');
        const who=text('td','','dc-plan-person'),[state,kind]=weekPlanStatus(p,g.id,day);who.append(text('b',p.name),text('small','Факт: '+score(p.progress?.points),'dc-plan-actual'),text('small',state,'dc-plan-state '+kind));r.append(who);for(const n of passes)r.append(text('td',score(n),'dc-plan-num'));const nc=text('td','','dc-plan-nodes');if(!nodes.length)nc.textContent='—';else nodes.forEach((n,i)=>{if(i)nc.append(document.createTextNode(' → '));const done=p.progress?.fresh&&p.progress.region===g.id&&p.progress.finished?.includes(n);nc.append(text('span',(done?'✓':'')+n,done?'dc-plan-done':''))});r.append(nc);
        const deficit=extra.some(v=>v>0);r.append(text('td',deficit?extra.map(score).join(' / '):'—',deficit?'dc-plan-deficit':'dc-plan-num'));body.append(r);
      }
      t.append(body);const scroll=text('div','','dc-scroll');scroll.append(t);section.append(count?scroll:text('p','Игрок не найден.','dc-empty'));list.append(section);
    }
  }
  async function loadWeekPlan(epoch){
    if(!$('dc-plan'))return;
    try{
      const d=await request('/district-plan');if(!active||epoch!==generation)return;
      const p=d?.plan;const section=$('dc-plan');section.hidden=false;
      if(!p){clearWeekPlan();section.hidden=false;$('dc-plan-status').textContent='План ещё не опубликован.';return;}
      if(p.schema_version!==1||!Array.isArray(p.groups)||!Array.isArray(p.pending))throw Error('invalid plan');
      if(weekPlan&&JSON.stringify(weekPlan)===JSON.stringify(p))return;
      const previous=weekPlan,select=$('dc-plan-day'),selected=select.value;weekPlan=p;
      const dayNow=Math.max(1,Math.min(7,Math.floor((Date.now()/1000-p.starts_at)/86400)+1));
      select.replaceChildren(new Option('Вся неделя','0'),...Array.from({length:7},(_,i)=>new Option('День '+(i+1)+' · '+planDate(p.starts_at+i*86400)+'–'+planDate(p.starts_at+(i+1)*86400),String(i+1))));
      select.value=previous&&previous.starts_at===p.starts_at&&selected!==''?selected:String(dayNow);
      const assigned=p.groups.reduce((s,g)=>s+g.players.length,0),ended=Date.now()/1000>=p.ends_at;
      $('dc-plan-status').textContent=(ended?'Архив · ':p.provisional?'Предварительный · ':'Готовый · ')+planDate(p.starts_at)+'–'+planDate(p.ends_at)+' · '+assigned+'/'+p.total_members+' игроков · игровой день с 21:00 (Якутск)';
      const summary=$('dc-plan-summary');summary.replaceChildren();for(const g of p.groups){const box=text('div','','dc-plan-card');box.append(text('strong',g.title),text('span','Без накопления: '+score(g.players.reduce((s,r)=>s+r.score,0))),text('span','При накоплении: '+score(g.players.reduce((s,r)=>s+r.pool_score,0))+' (оценка)'),text('span','Факт в игре: '+score(g.actual_points),'dc-plan-live'));summary.append(box)}
      $('dc-plan-pending').textContent=p.pending.length?'Ожидаем данные: '+p.pending.join(', '):'Все игроки распределены.';
      renderWeekPlan();
    }catch(error){if(active&&epoch===generation){if(error?.status===401||error?.status===403)clearWeekPlan();$('dc-plan').hidden=false;$('dc-plan-status').textContent=weekPlan?'Обновить план не удалось; показана предыдущая версия.':'План пока недоступен.';}}
  }
  function clearWeekPlan(){weekPlan=null;$('dc-plan-rows')?.replaceChildren();$('dc-plan-summary')?.replaceChildren();$('dc-rat-list')?.replaceChildren();if($('dc-plan-pending'))$('dc-plan-pending').textContent='';if($('dc-plan'))$('dc-plan').hidden=true;if($('dc-plan-status'))$('dc-plan-status').textContent='Загрузка…';}
  async function renderCapacity(epoch){
    if(!canCapacity||!$('dc-capacity'))return;
    try{
      const d=await request('/pit-capacity');if(!active||!canCapacity||epoch!==generation)return;
      if(!Array.isArray(d.rows))throw Error('invalid capacity');
      const list=$('dc-capacity-list');list.replaceChildren();
      $('dc-capacity-status').textContent='Получено '+score(d.received)+' / '+score(d.eligible)+' связанных лицензий · свежие '+score(d.fresh)+' · участников '+score(d.members_total)+(d.baseline_count!=null?' · старая таблица: '+score(d.baseline_count)+' (сопоставлено '+score(d.baseline_matched)+')':'');
      const t=text('table','','dc-table dc-capacity-table'),h=document.createElement('thead'),hr=document.createElement('tr');
      for(const v of ['Игрок','Обычная','Боссов','Банд','С перестановкой (О / Б / Банд)','Обновление'])hr.append(text('th',v));h.append(hr);t.append(h);
      const body=document.createElement('tbody');
      const rows=[...d.rows,...(d.baseline_unmatched||[]).map(b=>({nickname:b.name,baseline:b,unmatched:true}))];
      rows.sort((a,b)=>Number(!!b.observed_at)-Number(!!a.observed_at)||Number(!!b.baseline)-Number(!!a.baseline));
      for(const r of rows){const tr=document.createElement('tr');tr.append(text('td',r.nickname||'Имя неизвестно'));
        for(let i=0;i<3;i++){const row=r.rows?.[i],cell=text('td','','dc-capacity-cell');cell.append(text('b',Array.isArray(row)?score(row[0])+' / '+score(row[1]):'—'),text('small',Array.isArray(row)&&row[2]!=null?'MAX '+score(row[2]):'MAX —'));tr.append(cell);}
        const old=r.baseline;const historical=text('td','','dc-capacity-history');historical.append(text('b',Array.isArray(old?.values)?old.values.map(score).join(' / '):'—'));if(old)historical.append(text('small','Старая таблица'+(r.unmatched?' · не сопоставлен':'')));tr.append(historical);
        const stamp=r.observed_at?new Date(r.observed_at*1000).toLocaleString('ru-RU',{timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'Нет свежего отчёта';tr.append(text('td',stamp+(r.observed_at&&!r.fresh?' · устарело':'')));body.append(tr);}
      t.append(body);list.append(t);
    }catch(_){if(active&&canCapacity&&epoch===generation)$('dc-capacity-status').textContent='Не удалось обновить данные заходов.';}
  }
  async function refresh(){
    if(!active||busy||document.hidden||!request)return;busy=true;const epoch=generation;const capacityTask=renderCapacity(epoch),planTask=loadWeekPlan(epoch);$('dc-refresh').disabled=true;
    if(!data)status('Загружаю округа…');
    try{
      const next=validate(await request('/district-rankings'));
      if(!active||epoch!==generation)return;
      const changed=!data||JSON.stringify([data.districts,data.aggregate,data.top_king])!==JSON.stringify([next.districts,next.aggregate,next.top_king]);
      data=next;if(changed){fillCities();renderRegions();renderAggregate();renderClan();}
      status('Округов: '+score(data.districts.length)+' · обновляется автоматически');
    }catch(_){if(active&&epoch===generation)status(data?'Не удалось обновить; показаны предыдущие данные.':'Не удалось загрузить статистику округов.',true);}
    finally{await Promise.all([capacityTask,planTask]);busy=false;$('dc-refresh').disabled=false;if(active&&epoch!==generation)void refresh();}
  }
  function open(fn,manage=false){
    generation++;request=fn;canCapacity=!!manage;clearCapacity();clearWeekPlan();if($('dc-capacity'))$('dc-capacity').hidden=!canCapacity;active=true;clearInterval(timer);void refresh();
    timer=setInterval(()=>void refresh(),60000);
  }
  function clearCapacity(){ $('dc-capacity-list')?.replaceChildren();if($('dc-capacity-status'))$('dc-capacity-status').textContent='Загрузка…'; }
  function close(){generation++;active=false;canCapacity=false;clearCapacity();clearWeekPlan();if($('dc-capacity'))$('dc-capacity').hidden=true;clearInterval(timer);}
  if($('dc-plan-day'))$('dc-plan-day').onchange=renderWeekPlan;
  if($('dc-plan-search'))$('dc-plan-search').oninput=renderWeekPlan;
  $('dc-refresh').onclick=()=>void refresh();
  $('dc-city').onchange=renderRegions;
  $('dc-search').oninput=renderRegions;
  $('dc-clan-search').oninput=renderAggregate;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active)void refresh();});
  window.hkDistrictCabinet={open,close};
})();
