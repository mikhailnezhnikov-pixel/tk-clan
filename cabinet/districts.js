(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let request=null, active=false, timer=0, busy=false, data=null, openIds=new Set();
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
  function validate(d){
    if(!d||d.schema_version!==1||!Array.isArray(d.districts)||!d.aggregate||!Array.isArray(d.aggregate.ranking))throw Error('invalid data');
    for(const r of d.districts)if(!r||typeof r.district_id!=='string'||typeof r.city!=='string'||typeof r.name!=='string'||!Array.isArray(r.ranking))throw Error('invalid district');
    return d;
  }
  async function refresh(){
    if(!active||busy||document.hidden||!request)return;busy=true;$('dc-refresh').disabled=true;
    if(!data)status('Загружаю округа…');
    try{
      const next=validate(await request('/district-rankings'));
      if(!active)return;
      const changed=!data||JSON.stringify([data.districts,data.aggregate])!==JSON.stringify([next.districts,next.aggregate]);
      data=next;if(changed){fillCities();renderRegions();renderAggregate();}
      status('Округов: '+score(data.districts.length)+' · обновляется автоматически');
    }catch(_){if(active)status(data?'Не удалось обновить; показаны предыдущие данные.':'Не удалось загрузить статистику округов.',true);}
    finally{busy=false;$('dc-refresh').disabled=false;}
  }
  function open(fn){
    request=fn;active=true;clearInterval(timer);void refresh();
    timer=setInterval(()=>void refresh(),60000);
  }
  function close(){active=false;clearInterval(timer);}
  $('dc-refresh').onclick=()=>void refresh();
  $('dc-city').onchange=renderRegions;
  $('dc-search').oninput=renderRegions;
  $('dc-clan-search').oninput=renderAggregate;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active)void refresh();});
  window.hkDistrictCabinet={open,close};
})();
