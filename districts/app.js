(() => {
  'use strict';
  const API = 'https://hk-api.tk-clan.ru/api/v1/public/district-rankings';
  const byId = id => document.getElementById(id);
  const ui = {
    total:byId('district-total'), complete:byId('district-complete'), unowned:byId('district-unowned'),
    city:byId('district-city'), clan:byId('district-clan'), name:byId('district-name'), owner:byId('district-owner'),
    refresh:byId('district-refresh'), status:byId('district-status'), results:byId('district-results')
  };
  let rows=[], loaded=false, busy=false, lastCheck=0;
  const fmt = new Intl.NumberFormat('ru-RU');
  const dateFmt = new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',timeZoneName:'short'});
  const text = (tag,value,cls) => {const node=document.createElement(tag);node.textContent=value??'—';if(cls)node.className=cls;return node;};
  const clean = v => String(v??'').trim().toLocaleLowerCase('ru-RU');
  const number = value => Number.isSafeInteger(value)?fmt.format(value):'—';
  const time = value => Number.isSafeInteger(value)&&value>0&&value<4102444800?dateFmt.format(new Date(value*1000)):'—';
  const delta=(value,description)=> {
    if(!Number.isSafeInteger(value))return null;
    return text('span',description+': '+(value>0?'+':'')+fmt.format(value),'delta '+(value>0?'positive':value<0?'negative':''));
  };
  function setStatus(value,state=''){ui.status.textContent=value;ui.status.dataset.state=state;}
  function filter(){
    const clan=clean(ui.clan.value), name=clean(ui.name.value);
    return rows.filter(row=>(!ui.city.value||row.city===ui.city.value)&&(!ui.owner.value||row.owner_status===ui.owner.value)
      &&(!name||clean(row.name).includes(name))
      &&(!clan||(Array.isArray(row.ranking)&&row.ranking.some(r=>clean(r.name).includes(clan)))));
  }
  function fillCities(){
    const selected=ui.city.value;
    ui.city.replaceChildren(new Option('Все города',''));
    for(const city of [...new Set(rows.map(r=>r.city))].sort((a,b)=>a.localeCompare(b,'ru')))ui.city.add(new Option(city,city));
    ui.city.value=[...ui.city.options].some(o=>o.value===selected)?selected:'';
  }
  function owner(row){
    const known=row.owner_status==='owned'&&row.owner?.name;
    return text('span','Владелец: '+(known?row.owner.name:row.owner_status==='unowned'?'нет владельца':'неизвестно'),'district-owner '+(known?'':row.owner_status==='unowned'?'free':'unknown'));
  }
  function card(row){
    const el=document.createElement('article');el.className='district-card';
    const head=document.createElement('div');head.className='district-card-head';
    head.append(text('div',row.city,'district-city'),text('h2',row.name,'district-title'),owner(row));
    const meta=document.createElement('div');meta.className='district-meta';
    meta.append(text('span','Сложность: '+(row.difficulty??'—')),text('span','Этапы: '+number(row.stages_completed)+' / '+number(row.stages_total)));
    meta.append(text('span','До: '+time(row.ends_at)));
    head.append(meta);el.append(head);
    if(row.identity_kind==='display_name')el.append(text('div','Название и рейтинг подтверждены; привязка к ID карты ожидается.','district-stale'));
    const rank=Array.isArray(row.ranking)?row.ranking:[];
    const lead=window.tkCloseDistrictGap?.(rank);
    if(lead!=null){
      el.classList.add('district-close-race');
      head.append(text('div','Разрыв 1–2 · '+number(lead)+' очков','district-close-label'));
    }
    if(!row.ranking_complete||row.newer_partial)el.append(text('div',row.newer_partial?'Есть более свежий неполный снимок; показан последний полный рейтинг.':'Рейтинг ещё не подтверждён полностью.','district-stale'));
    if(rank.length===0)el.append(text('div',row.ranking_complete?'Подтверждённый рейтинг пуст.':'Данные ТОП-5 ещё не получены.','district-empty'));
    else {
      const table=document.createElement('table'),thead=document.createElement('thead'),tr=document.createElement('tr');
      for(const [label,cls] of [['#','place'],['Клан','clan'],['Очки','score'],['Прогресс','progress']]){let th=text('th',label,cls);th.scope='col';tr.append(th);}
      thead.append(tr);table.append(thead);
      const tbody=document.createElement('tbody'),q=clean(ui.clan.value);
      for(const r of rank){
        const line=document.createElement('tr');
        if(q&&clean(r.name).includes(q))line.className='matched';
        const place=text('td',number(r.rank),'place place-num'),clan=text('td',r.name,'clan'),score=text('td',number(r.points),'score'),progress=text('td',r.progress??'—','progress');
        const rd=delta(r.rank_change,'Место'),pd=delta(r.points_change,'Очки');if(rd)clan.append(rd);if(pd)score.append(pd);
        line.append(place,clan,score,progress);tbody.append(line);
      }
      table.append(tbody);el.append(table);
    }
    el.append(text('div','Снимок: '+time(row.captured_at)+(row.comparison_at?' · Сравнение: '+time(row.comparison_at):''),'district-time'));
    return el;
  }
  function render(){
    if(loaded){
      ui.total.textContent=number(rows.length);
      ui.complete.textContent=number(rows.filter(r=>r.ranking_complete).length);
      ui.unowned.textContent=number(rows.filter(r=>r.owner_status==='unowned').length);
    }
    const filtered=filter();
    if(window.tkCompareDistrictGaps)filtered.sort(window.tkCompareDistrictGaps);
    ui.results.replaceChildren();
    if(!filtered.length){ui.results.append(text('p',loaded?(rows.length?'Нет округов по выбранным фильтрам.':'Подтверждённых снимков округов пока нет.'):'Статистика ещё не получена.','district-empty'));return;}
    const frag=document.createDocumentFragment();for(const row of filtered)frag.append(card(row));ui.results.append(frag);
  }
  function normalize(data){
    if(!data||data.schema_version!==1||!Array.isArray(data.districts))throw Error('Некорректный формат снимка');
    const ids=new Set();
    for(const r of data.districts){
      if(!r||typeof r.district_id!=='string'||typeof r.city!=='string'||typeof r.name!=='string'||ids.has(r.district_id)
        ||!Array.isArray(r.ranking)||r.ranking.length>5||typeof r.ranking_complete!=='boolean'
        ||!r.ranking.every(v=>v&&typeof v.name==='string'&&Number.isInteger(v.rank)&&v.rank>=1&&v.rank<=5)
        ||new Set(r.ranking.map(v=>v.rank)).size!==r.ranking.length)throw Error('Некорректная запись округа');
      ids.add(r.district_id);
    }
    return data.districts;
  }
  async function load(){
    if(busy)return;
    busy=true;lastCheck=Date.now();ui.refresh.disabled=true;let changed=false;
    setStatus('Проверяем снимки…');
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
    try{
      const response=await fetch(API,{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!response.ok)throw Error('HTTP '+response.status);
      const data=await response.json(),next=normalize(data);changed=!loaded||JSON.stringify(rows)!==JSON.stringify(next);if(changed){rows=next;fillCities();}loaded=true;
      const summary=window.tkDistrictFreshness?.(rows);
      setStatus(summary?.message??('Округов — '+number(rows.length)),summary?.warning?'error':summary&&rows.length?'ok':'');
    }catch(error){
      setStatus(loaded?'Не удалось обновить; сохранён предыдущий снимок.':'Источник статистики пока недоступен.','error');
    }finally{clearTimeout(timer);busy=false;ui.refresh.disabled=false;if(changed||!loaded)render();}
  }
  for(const control of [ui.city,ui.clan,ui.name,ui.owner])control.addEventListener('input',render);
  ui.refresh.addEventListener('click',load);
  render();load();
  function scheduleRefresh(){
    setTimeout(()=>{scheduleRefresh();if(!document.hidden)void load();},window.tkDistrictRefreshDelay?.()??3600000);
  }
  scheduleRefresh();
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>=60000)void load();});
})();
