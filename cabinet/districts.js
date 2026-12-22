(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let request=null, active=false, timer=0, busy=false, data=null, openClanIds=new Set(), canCapacity=false, generation=0, weekPlan=null, selectedTab='plan';
  let period='current', archived=false;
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
  function playerTable(rows){
    const t=document.createElement('table');t.className='dc-table';
    const h=document.createElement('thead'),hr=document.createElement('tr');
    for(const [v,c] of [['#','rank'],['Игрок',''],['Очки','score']]){const th=text('th',v,c);th.scope='col';hr.append(th);}
    h.append(hr);t.append(h);
    const body=document.createElement('tbody');
    for(const r of rows){const tr=document.createElement('tr');tr.append(text('td',r.rank,'rank'),text('td',r.name),text('td',score(r.points),'score'));body.append(tr);}
    t.append(body);return t;
  }
  // Keep the last member table only in this open cabinet and only for the same tournament.
  const lastTeams=new Map();
  function rememberTeams(next){
    const keep=new Set();
    for(const entry of next.top_king.districts){
      const row=next.districts.find(d=>d.district_id===entry.district_id);
      if(!row?.operation_id||!next.top_king.clan_id)continue;
      const key=JSON.stringify([next.top_king.clan_id,row.district_id,row.operation_id,row.ends_at]);
      keep.add(key);
      const players=entry.players??entry.last_players,at=entry.players_at??entry.last_players_at;
      if(Array.isArray(players)&&Number.isSafeInteger(at)&&at>0&&at<=(next.generated_at||Date.now()/1000)+300&&
         (!row.ends_at||at<=row.ends_at)&&at>=(lastTeams.get(key)?.at||0)){
        lastTeams.set(key,{players,at});
      }
    }
    for(const key of lastTeams.keys())if(!keep.has(key))lastTeams.delete(key);
  }
  function showPlanEvidence(body,row){
    const p=weekPlan;
    if(!p||!row?.ends_at||!Number.isSafeInteger(row.captured_at)||p.ends_at!==row.ends_at||row.captured_at<p.starts_at||row.captured_at>p.ends_at)return;
    const assigned=[],reports=[];
    for(const group of p.groups){
      for(const player of group.players||[]){
        const name=player.nickname||player.name,q=player.progress;
        if(!name)continue;
        if(group.id===row.district_id)assigned.push(name);
        if(q?.region===row.district_id&&q.observed_at>=p.starts_at&&q.observed_at<=p.ends_at&&
           q.observed_at<=Date.now()/1000+300&&Array.isArray(q.finished)&&q.finished.length){
          reports.push({name,at:q.observed_at,count:q.finished.length});
        }
      }
    }
    if(reports.length){
      body.append(text('div','Проходили ветки по отчётам HK · '+reports.length,'dc-roster-title'));
      for(const report of reports.sort((a,b)=>b.at-a.at)){
        const line=text('div','','dc-roster-report');
        line.append(text('b',report.name),text('span','Узлов — '+score(report.count)+' · '+planHour(report.at)));
        body.append(line);
      }
    }
    if(assigned.length){
      body.append(text('div','Назначены по плану · '+assigned.length,'dc-roster-title'),
        text('div',assigned.join(', '),'dc-roster-names'),
        text('div','Назначение не подтверждает участие.','dc-owner'));
    }
  }
  let nextStatusChange=Infinity;
  function renderClan(){
    nextStatusChange=Infinity;
    const el=$('dc-tk-list'),stats=$('dc-tk-stats'),note=$('dc-tk-note');if(!el||!stats||!note)return;el.replaceChildren();stats.replaceChildren();
    const tk=data?.top_king;
    if(!tk||!Array.isArray(tk.districts)){stats.textContent='Сводка ещё загружается.';return;}
    for(const [label,value] of [...(data.archive?[]:[['Захвачено',tk.owned]]),['В рейтингах',tk.ranked],['Состав получен',score(tk.members_covered)+' / '+score(tk.districts.length)]]){
      const card=text('div','','dc-tk-metric');card.append(text('span',label),text('strong',typeof value==='number'?score(value):value));stats.append(card);
    }
    note.textContent=data.archive?'В карточке округа указан источник результата. Время по Якутску.':(tk.owned===0?'По текущим данным захваченных округов пока нет. ':'')+'Место ТК в турнире и владелец округа показаны отдельно. Время указано по Якутску.';
    if(!tk.districts.length){el.append(text('div','Пока нет подтверждённых округов Top King.','dc-empty'));return;}
    for(const r of tk.districts){
      const d=document.createElement('details');d.className='dc-region dc-tk-region';d.open=openClanIds.has(r.district_id);
      d.addEventListener('toggle',()=>{if(!d.isConnected)return;if(d.open)openClanIds.add(r.district_id);else openClanIds.delete(r.district_id);});
      const row=data.districts.find(item=>item.district_id===r.district_id);
      const owner=row?.owner?.name,ownerStatus=row?.owner_status??r.owner_status;
      const ownerText=data.archive?'Прошлая неделя':r.owned?'Захвачен Top King':ownerStatus==='unowned'?'Без владельца':
        ownerStatus==='owned'&&owner?'Владелец — '+owner:'Владелец неизвестен';
      const summary=document.createElement('summary'),title=text('span','','dc-tk-title');
      title.append(text('span',r.city+' — '+r.name,'dc-title'),text('span',ownerText,'dc-tk-owner'+(r.owned?' owned':'')));
      const lead=window.tkCloseDistrictGap?.(row?.ranking);
      if(lead!=null){
        d.classList.add('dc-close-race');
        title.append(text('span','Разрыв 1–2 · '+score(lead)+' очков','dc-close-label'));
      }
      const rank=text('span','','dc-tk-rank');rank.append(text('b',r.rank==null?'Место —':score(r.rank)+' место'),text('span',r.points==null?'Очки —':score(r.points)+' очков'));
      summary.append(title,rank);d.append(summary);
      const body=text('div','','dc-body');
      if(!data.archive)body.append(text('div','Доход · '+income(r)[0],'dc-owner'));
      const stamp=row?.captured_at,ended=row?.ends_at&&Date.now()/1000>=row.ends_at;
      if(stamp){
        const outdated=ended||Date.now()/1000>=stamp+7200;
        if(!ended&&row.ends_at)nextStatusChange=Math.min(nextStatusChange,row.ends_at);
        if(!outdated)nextStatusChange=Math.min(nextStatusChange,stamp+7200);
        if(data.archive)body.append(archiveStamp(row));
        else body.append(text('div',(ended?'Архив турнира':outdated?'Рейтинг устарел':'Рейтинг')+' · '+planHour(stamp),
          outdated&&!row?.final?'dc-roster-warning':'dc-owner'));
      }
      if(Array.isArray(r.players)){
        if(data.archive&&r.players_at){
          body.append(text('div','Личные очки · '+(row?.final&&r.players_at===stamp?'итог из игры':planHour(r.players_at)),'dc-owner'));
          if(!r.players_match)body.append(text('div','Сумма личных очков отличается от замера клана.','dc-roster-warning'));
        }
        if(r.players.length){
          body.append(text('div','Игроков с результатом — '+score(r.players.length),'dc-roster-title'),playerTable(r.players));
        }else body.append(text('div','В этом снимке нет игроков с результатом.','dc-empty'));
      }else{
        const saved=lastTeams.get(JSON.stringify([tk.clan_id,r.district_id,row?.operation_id,row?.ends_at]));
        if(saved){
          body.append(text('div','Последний состав · '+planHour(saved.at)+' · данные не обновлены','dc-roster-warning'));
          if(saved.players.length)body.append(playerTable(saved.players));
          else body.append(text('div','В этом снимке нет игроков с результатом.','dc-empty'));
        }else body.append(text('div','Нет свежей таблицы личных очков.','dc-roster-warning'));
        if(!data.archive)showPlanEvidence(body,row);
      }
      d.append(body);el.append(d);
    }
  }
  function validate(d){
    if(!d||Boolean(d.archive)!==archived||d.schema_version!==1||!Array.isArray(d.districts)||!Array.isArray(d.top_king?.districts))throw Error('invalid data');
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
  function archiveStamp(row){
    if(!row.final)return text('span','Замер до сброса · '+planHour(row.captured_at),'dc-roster-warning');
    const label=text('span','Итог из игры','dc-note');
    label.title='Получено из игры '+planHour(row.captured_at)+' (Якутск)';
    return label;
  }
  function selectDistrictTab(name){
    if(name==='regions')name='strategy';
    const buttons=[...document.querySelectorAll('[data-dc-tab]')];
    selectedTab=buttons.some(button=>button.dataset.dcTab===name&&!button.hidden)?name:'plan';
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.dcTab===selectedTab)));
    document.querySelectorAll('[data-dc-panel]').forEach(panel=>{panel.hidden=panel.dataset.dcPanel!==selectedTab;});
    const showPeriod=selectedTab==='team';
    $('dc-period').hidden=!showPeriod;
    document.querySelectorAll('[data-dc-week]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.dcWeek===period)));
    const prior=showPeriod&&period==='previous',changed=prior!==archived;
    const publicLink=$('dc-public-ranks');
    if(publicLink)publicLink.href='../districts/'+(prior?'?week=previous':'');
    const strategySelected=selectedTab==='strategy';
    $('dc-message').hidden=strategySelected;
    window.hkDistrictStrategy?.select(active&&strategySelected,request);
    if(changed){
      archived=prior;generation++;clearTeams();status('Загружаю округа…');
      if(active){scheduleRefresh();void refresh();}
    }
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
        region.append(playerTable(rows));list.append(region);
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
    if(player.stages===0){
      box.append(text('p','Округ определён по очкам в игре. Для маршрута нужны данные о проходках.','dc-note'));
      return;
    }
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
  // A published roster is independent of the current week's route and progress.
  let assignmentKey='';
  function clearAssignment(){
    assignmentKey='';
    const box=$('dc-assignment');
    if(box){box.replaceChildren();box.hidden=true;}
  }
  function showAssignment(a){
    const box=$('dc-assignment');
    if(!box)return;
    const now=Date.now()/1000;
    if(!a||a.schema_version!==1||now>=a.ends_at||!Array.isArray(a.groups)||!a.groups.length||
      !a.groups.every(g=>Array.isArray(g?.players)&&g.players.every(n=>typeof n==='string'))){
      clearAssignment();return;
    }
    const key=JSON.stringify(a);
    if(key===assignmentKey)return;
    clearAssignment();
    const total=a.groups.reduce((n,g)=>n+g.players.length,0);
    const moscow=a.groups.reduce((n,g)=>n+(g.moscow?g.players.length:0),0);
    const caption=text('div','','dc-assign-caption');
    caption.append(text('h3','Распределение клана'),text('span',planHour(a.starts_at)+' — '+planHour(a.ends_at)+' · Якутск'));
    const rule=text('p','Лапландия, «'+a.lapland+'» — все '+total+' игроков. Из них '+moscow+' также ходят в Москву, каждый в свой округ.','dc-assign-rule');
    const search=document.createElement('input');
    search.type='search';search.placeholder='Найти себя по нику';search.autocomplete='off';
    search.setAttribute('aria-label','Поиск по распределению');
    const controls=text('div','','dc-controls');
    controls.append(search);
    const grid=text('div','','dc-assign-grid');
    const none=text('p','Такого ника нет в списке.','dc-note');
    none.hidden=true;none.setAttribute('role','status');
    const normalize=n=>lower(n.normalize('NFKC')).replaceAll('ё','е').trim();
    const groups=a.groups.map(g=>{
      const section=document.createElement('details');
      const heading=document.createElement('summary');
      const title=text('span',g.moscow||a.lapland);
      const mode=text('small',g.moscow?'Москва + Лапландия':'Только Лапландия');
      const count=text('b',String(g.players.length));
      const label=document.createElement('span');
      label.append(mode,title);heading.append(label,count);
      const ol=document.createElement('ol');
      const players=g.players.map(name=>{
        const item=text('li','');
        item.append(text('bdi',name));ol.append(item);
        return {item,needle:normalize(name)};
      });
      section.append(heading,ol);grid.append(section);
      return {section,players,previous:false};
    });
    let searching=false;
    search.oninput=()=>{
      const q=normalize(search.value);
      let matches=0;
      for(const group of groups){
        if(!searching&&q)group.previous=group.section.open;
        let found=0;
        for(const row of group.players){
          row.item.hidden=!!q&&!row.needle.includes(q);
          if(!row.item.hidden)found++;
        }
        group.section.hidden=!found;
        if(q||searching)group.section.open=q?found>0:group.previous;
        matches+=found;
      }
      none.hidden=matches!==0;searching=!!q;
    };
    box.append(caption,rule,controls,grid,none);
    box.append(text('p',planHour(a.lapland_turn)+' по Якутску — смена личного турнира Лапландии. Группы остаются прежними.','dc-note'));
    assignmentKey=key;box.hidden=false;
  }

  async function loadWeekPlan(epoch){
    if(!$('dc-plan'))return;
    try{
      const d=await request('/district-plan');if(!active||epoch!==generation)return;
      showAssignment(d?.assignment);
      const p=d?.plan;
      const current=p&&p.starts_at<=Date.now()/1000&&Date.now()/1000<p.ends_at;
      const controls=document.querySelector('#dc-plan .dc-plan-controls');
      if(controls)controls.hidden=!current;
      if(assignmentKey&&!current){
        clearWeekPlan();$('dc-plan-status').textContent='Маршруты по дням на текущую неделю ещё не опубликованы.';return;
      }
      if(!p){clearWeekPlan();$('dc-plan-status').textContent='План ещё не опубликован.';return;}
      if(p.schema_version!==1||!Array.isArray(p.groups)||!Array.isArray(p.pending))throw Error('invalid plan');
      if(!(p.starts_at<=Date.now()/1000&&Date.now()/1000<p.ends_at)){
        clearWeekPlan();$('dc-plan-status').textContent='План на текущую неделю ещё не опубликован.';return;
      }
      for(const group of p.groups){
        if(group.id==='city_name_moscow_04')group.title='Москва — Гаражный кооператив';
        if(group.id==='city_name_moscow_02')group.title='Москва — Тихие дворы';
      }
      if(weekPlan&&weekPlan.viewer===d.viewer_nickname&&JSON.stringify(weekPlan)===JSON.stringify(p))return;
      const previous=weekPlan,select=$('dc-plan-day'),selected=select.value;
      const playerSelect=$('dc-plan-player'),chosen=playerSelect.value;
      Object.defineProperty(p,'viewer',{value:d.viewer_nickname});weekPlan=p;if(data)renderClan();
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
      const wanted=previous?.starts_at===p.starts_at&&previous.viewer===d.viewer_nickname?chosen:d.viewer_nickname;
      if(wanted&&[...playerSelect.options].some(option=>option.value===wanted))playerSelect.value=wanted;
      const assigned=p.groups.reduce((sum,g)=>sum+g.players.length,0),ended=Date.now()/1000>=p.ends_at;
      $('dc-plan-status').textContent=(ended?'Архив · ':'')+planDate(p.starts_at)+'–'+planDate(p.ends_at)+' · '+assigned+'/'+p.total_members+' игроков · игровой день с 21:00 (Якутск)';
      renderPlanSummary();renderRatStatus(lower($('dc-rat-search').value).trim());
      $('dc-plan-pending').textContent=p.pending.length?'Ожидаем данные: '+p.pending.join(', '):'Все игроки распределены.';
      renderWeekPlan();
    }catch(error){
      if(!active||epoch!==generation)return;
      const forbidden=error?.status===401||error?.status===403;
      if(forbidden)clearAssignment();
      if(forbidden||Date.now()/1000>=weekPlan?.ends_at)clearWeekPlan();
      $('dc-plan-status').textContent=weekPlan?'Обновить план не удалось. Показана предыдущая версия.':'План пока недоступен.';
    }
  }
  function clearWeekPlan(){const hadPlan=!!weekPlan;weekPlan=null;if(hadPlan&&data&&active)renderClan();$('dc-plan-rows')?.replaceChildren();$('dc-plan-summary')?.replaceChildren();$('dc-rat-list')?.replaceChildren();if($('dc-plan-pending'))$('dc-plan-pending').textContent='';$('dc-plan-personal')?.replaceChildren();$('dc-plan-player')?.replaceChildren();if($('dc-plan-status'))$('dc-plan-status').textContent='Загрузка…';}
  const usageLabels={inactive:'Более 7 дней',unseen:'Нет запусков',unknown:'Профиль не найден',week:'1–7 дней назад',today:'За 24 часа'};
  function showUsage(d,list){
    const controls=$('dc-hk-controls'),select=$('dc-hk-filter'),search=$('dc-hk-search');
    controls.hidden=false;
    const rows=[...d.rows].sort((a,b)=>Object.keys(usageLabels).indexOf(a.usage)-Object.keys(usageLabels).indexOf(b.usage)
      ||Number(a.fresh)-Number(b.fresh)||(a.hk_at||0)-(b.hk_at||0)||a.nickname.localeCompare(b.nickname,'ru'));
    const filters=[
      ['all','Весь состав',()=>true],
      ['inactive','Более 7 дней без HK',r=>r.usage==='inactive'],
      ['unseen','Нет запусков по привязке',r=>r.usage==='unseen'],
      ['unknown','Профиль не найден',r=>r.usage==='unknown'],
      ['week','HK от 1 до 7 дней назад',r=>r.usage==='week'],
      ['today','HK за 24 часа',r=>r.usage==='today'],
      ['gap','HK за сутки, проходки не обновились',r=>r.usage==='today'&&!r.fresh],
      ['missing','Нет свежих проходок',r=>!r.fresh],
      ['stock','Нет свежих жетонов',r=>!r.entry_tokens_fresh],
      ['unlinked','HK без привязки ЛК',r=>r.linked===false]
    ];
    const previous=select.value;
    select.replaceChildren();
    for(const [key,name,test] of filters)select.add(new Option(name+' · '+rows.filter(test).length,key));
    select.value=previous||'all';
    const stats=$('dc-capacity-status');
    stats.textContent='Состав на '+planHour(d.roster_at)+' · '+rows.length+' игроков'+
      (d.as_of-d.roster_at>86400?' · состав старше суток':'')+' · время по Якутску';
    const summary=$('dc-hk-summary');
    summary.replaceChildren();
    for(const [key,label,count] of [['today','HK за сутки',rows.filter(r=>r.usage==='today').length],
      ['week','HK за 7 дней',rows.filter(r=>r.usage==='today'||r.usage==='week').length],
      ['fresh','Проходки за сутки',d.fresh],['stock','Жетоны за сутки',d.entry_tokens_fresh]]){
      const metric=text('div','','dc-hk-metric');
      metric.append(text('b',score(count)+' / '+rows.length),text('small',label));summary.append(metric);
    }
    function draw(){
      const test=filters.find(([key])=>key===select.value)?.[2]||filters[0][2];
      const q=lower(search.value).trim();
      const matches=rows.filter(r=>test(r)&&lower(r.nickname).includes(q));
      $('dc-hk-count').textContent='Показано '+matches.length+' из '+rows.length;
      list.replaceChildren();
      if(!matches.length){list.append(text('p','Нет игроков с такими условиями.','dc-note'));return;}
      const t=text('table','','dc-table dc-capacity-table dc-hk-table'),h=t.createTHead().insertRow(),body=t.createTBody();
      const labels=['Игрок','Связь с HK','Проходки','Жетоны входа','Обычная','Боссов','Банд','Архив'];
      for(const label of labels){const th=text('th',label);th.scope='col';h.append(th);}
      function add(tr,value,note,state=''){
        const td=tr.insertCell();td.className='dc-capacity-cell';td.dataset.label=labels[td.cellIndex];
        td.append(text('b',value,state));if(note)td.append(text('small',note));
      }
      for(const r of matches){
        const tr=body.insertRow(),seen=r.hk_at?planHour(r.hk_at):'';
        add(tr,r.nickname,r.profile_match?(r.linked?'ЛК привязан':'Без привязки ЛК'):r.linked?'По тегу ЛК':'ID не сопоставлен');
        add(tr,usageLabels[r.usage],seen+(r.hk_version?' · v'+r.hk_version:''),'dc-hk-'+r.usage);
        add(tr,r.fresh?'За 24 часа':r.observed_at?'Устарели':'Нет отчёта',r.observed_at?planHour(r.observed_at):'',
          r.fresh?'dc-hk-today':'dc-hk-week');
        add(tr,score(r.entry_tokens),r.entry_tokens_at?planHour(r.entry_tokens_at)+(r.entry_tokens_fresh?'':' · устарело'):'Нет данных');
        for(let i=0;i<3;i++){
          const row=r.rows?.[i];
          add(tr,row?score(row[0])+' / '+score(row[1]):'—',row?'MAX '+score(row[2]):'');
        }
        add(tr,r.baseline?.values?.map(score).join(' / ')||'—',r.baseline?'Из списка':'');
      }
      list.append(t);
    }
    select.onchange=search.oninput=draw;draw();
  }
  function clearUsage(){
    if(!$('dc-hk-controls'))return;
    $('dc-hk-controls').hidden=true;$('dc-hk-summary').replaceChildren();$('dc-hk-count').textContent='';
    $('dc-hk-filter').onchange=$('dc-hk-search').oninput=null;
    $('dc-hk-filter').replaceChildren();$('dc-hk-search').value='';
  }
  async function renderCapacity(epoch){
    if(!canCapacity||!$('dc-capacity'))return;
    try{
      const d=await request('/pit-capacity');if(!active||!canCapacity||epoch!==generation)return;
      if(!Array.isArray(d.rows))throw Error('invalid capacity');
      const list=$('dc-capacity-list');list.replaceChildren();
      if(d.roster_at){showUsage(d,list);return;}
      clearUsage();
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
    }catch(_){if(active&&canCapacity&&epoch===generation){clearCapacity();$('dc-capacity-status').textContent='Не удалось обновить статистику HK.';}}
  }
  async function refresh(){
    if(!active||busy||document.hidden||!request)return;busy=true;const epoch=generation;const capacityTask=archived?null:renderCapacity(epoch),planTask=archived?null:loadWeekPlan(epoch),strategyTask=window.hkDistrictStrategy?.refresh();$('dc-refresh').disabled=true;
    if(!data)status('Загружаю округа…');
    try{
      const response=await request(archived?'/district-rankings?week=previous':'/district-rankings');
      if(!active||epoch!==generation)return;
      const next=validate(response);
      const changed=!data||JSON.stringify(data.top_king)!==JSON.stringify(next.top_king)||
        JSON.stringify(data.districts)!==JSON.stringify(next.districts);
      rememberTeams(next);
      data=next;if(changed||Date.now()/1000>=nextStatusChange)renderClan();
      if(archived){
        scheduleRefresh();
        status('Прошлая неделя · '+planHour(data.starts_at)+' — '+planHour(data.ends_at)+' (Якутск) · Итоги из игры — '+score(data.aggregate.final_districts??0)+' из '+score(data.aggregate.total_districts),!data.aggregate.complete);
        return;
      }
      const summary=window.tkDistrictFreshness?.(data.districts);
      status(summary?.message??('Округов — '+score(data.districts.length)),summary?.warning);
    }catch(error){
      if(active&&epoch===generation){
        if(error?.status===401||error?.status===403){clearAssignment();clearTeams();}
        status(data?'Не удалось обновить данные. Показан предыдущий снимок.':'Не удалось загрузить статистику округов.',true);
      }
    }
    finally{await Promise.all([capacityTask,planTask,strategyTask]);busy=false;$('dc-refresh').disabled=false;if(active&&epoch!==generation)void refresh();}
  }
  // ends_at is the Tuesday 21:00 Yakutsk boundary supplied by the server.
  function archiveDelay(){
    if(!archived||!data?.archive||!data.ends_at)return null;
    const now=Date.now(),rollover=(data.ends_at+7*86400)*1000;
    if(now>=rollover)return null;
    const cutoff=data.ends_at+15*60;
    if(data.aggregate.complete||data.generated_at>=cutoff)return rollover-now;
    // Fetch the last saved snapshot once at cutoff, including any provisional rows.
    return now<cutoff*1000?Math.min(60000,cutoff*1000-now):null;
  }
  function scheduleRefresh(){
    clearTimeout(timer);
    const delay=archiveDelay()??window.tkDistrictRefreshDelay?.()??3600000;
    timer=setTimeout(()=>{if(active){scheduleRefresh();void refresh();}},delay);
  }
  function open(fn,manage=false){
    if(request!==fn)clearTeams();
    clearAssignment();
    const params=new URLSearchParams(location.search);
    period=params.get('week')==='previous'?'previous':'current';
    const section=params.get('section');
    if(section==='ranking'||(section==='strategy'&&period==='previous')){
      const url=new URL('../districts/',location.href);
      if(section==='ranking')url.searchParams.set('view','overall');
      if(period==='previous')url.searchParams.set('week','previous');
      location.replace(url.href);
      return;
    }
    generation++;window.hkDistrictStrategy?.select(false,null);window.hkDistrictStrategy?.clear();request=fn;canCapacity=!!manage;clearCapacity();clearWeekPlan();document.querySelector('[data-dc-tab=limits]').hidden=!canCapacity;active=true;selectDistrictTab(section||'plan');clearTimeout(timer);void refresh();
    scheduleRefresh();
  }
  function clearCapacity(){ clearUsage();$('dc-capacity-list')?.replaceChildren();if($('dc-capacity-status'))$('dc-capacity-status').textContent='Загрузка…'; }
  function clearTeams(){
    data=null;lastTeams.clear();openClanIds.clear();
    for(const id of ['dc-tk-list','dc-tk-stats','dc-tk-note'])$(id)?.replaceChildren();
  }
  function close(){generation++;active=false;clearAssignment();clearTeams();canCapacity=false;clearCapacity();clearWeekPlan();document.querySelector('[data-dc-tab=limits]').hidden=true;selectDistrictTab('plan');window.hkDistrictStrategy?.clear();clearTimeout(timer);}
  $('dc-plan-day').onchange=renderWeekPlan;
  $('dc-plan-player').onchange=renderWeekPlan;
  $('dc-rat-search').oninput=()=>renderRatStatus(lower($('dc-rat-search').value).trim());
  document.querySelectorAll('[data-dc-tab],[data-dc-week]').forEach(button=>{button.onclick=()=>{
    if(button.dataset.dcWeek)period=button.dataset.dcWeek;
    selectDistrictTab(button.dataset.dcTab||selectedTab);
    if(location.protocol==='https:'||location.protocol==='http:'){
      const url=new URL(location.href);url.searchParams.set('section',selectedTab);
      if(archived)url.searchParams.set('week','previous');else url.searchParams.delete('week');
      history.replaceState(history.state,'',url);
    }
  };});
  $('dc-refresh').onclick=()=>void refresh();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active&&archiveDelay()===null)void refresh();});
  window.hkDistrictCabinet={open,close};
})();
