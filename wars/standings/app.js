(() => {
  'use strict';
  const api='https://hk-api.tk-clan.ru/api/v1/public/district-standings';
  const $=id=>document.getElementById(id);
  const number=new Intl.NumberFormat('ru-RU');
  const score=n=>n==null?'—':number.format(BigInt(n));
  const day=new Intl.DateTimeFormat('ru-RU',{timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit'});
  const time=new Intl.DateTimeFormat('ru-RU',{timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const lower=s=>s.toLocaleLowerCase('ru-RU').replaceAll('ё','е');
  function node(tag,value,cls){
    const el=document.createElement(tag);
    if(value!=null)el.textContent=value;
    if(cls)el.className=cls;
    return el;
  }
  const labels=[...document.querySelectorAll('[data-rank-label]')].map(el=>[el,el.textContent]);
  const translations={
    " · Старше двух часов — ":[" · Over two hours old — "," · قدیمی‌تر از دو ساعت — "],
    " · Самый ранний замер ":[" · Oldest sample "," · قدیمی‌ترین نمونه "],
    "Клановые войны":["Clan wars", "جنگ‌های قبیله‌ای"],
    "Текущий бой":["Current battle", "نبرد فعلی"],
    "Топ-3 округов":["District top 3", "سه تیم برتر مناطق"],
    "Общий топ":["Clan standings", "رتبه‌بندی کل"],
    "Эта неделя":["This week", "هفته جاری"],
    "Прошлая неделя":["Last week", "هفته گذشته"],
    "По разрыву 1–2":["Smallest gap", "کمترین فاصله"],
    "По городу":["City", "شهر"],
    "По очкам лидера":["Leader’s points", "امتیاز صدرنشین"],
    "Повторить":["Retry", "تلاش دوباره"],
    "Разрыв 1–2 · ":["Gap 1–2 · ", "اختلاف ۱ و ۲ · "],
    "Пока нет участников.":["No participants yet.", "هنوز شرکت‌کننده‌ای نیست."],
    "Ждём данные игры.":["Waiting for game data.", "در انتظار داده‌های بازی."],
    "Итог из игры":["Final result", "نتیجه نهایی"],
    "Замер до сброса · ":["Before reset · ", "پیش از شروع مجدد · "],
    "Неполный рейтинг · ":["Partial ranking · ", "رتبه‌بندی ناقص · "],
    "Данные устарели · ":["Outdated · ", "قدیمی · "],
    "Замер · ":["Recorded · ", "ثبت · "],
    "Получено из игры ":["Received from game ", "دریافت از بازی "],
    " (Якутск)":[" (Yakutsk)", " (یاکوتسک)"],
    "Общий топ кланов по очкам округов":["Total clan scores by district", "مجموع امتیاز قبیله‌ها در مناطق"],
    "Клан":["Clan", "قبیله"],
    "Округа":["Districts", "مناطق"],
    "Очки":["Points", "امتیاز"],
    " · 21:00 по Якутску":[" · 21:00 Yakutsk", " · ۲۱:۰۰ یاکوتسک"],
    "Итоги из игры — ":["Final results — ", "نتایج نهایی — "],
    "Учтено округов — ":["Districts counted — ", "مناطق ثبت‌شده — "],
    " из ":[" of ", " از "],
    " · Кланов — ":[" · Clans — ", " · قبیله‌ها — "],
    "Сумма очков клана во всех учтённых округах, включая места ниже третьего.":["Total across all covered districts, including places below third.", "مجموع امتیاز همه مناطق ثبت‌شده، شامل رتبه‌های پایین‌تر از سوم."],
    "Красный цвет — разрыв между 1-м и 2-м местами меньше 3 млн очков.":["Red marks a gap under 3 million points between first and second place.", "رنگ قرمز نشان‌دهنده اختلاف کمتر از ۳ میلیون امتیاز بین رتبه اول و دوم است."],
    "По этому запросу ничего не найдено.":["No matches.", "موردی پیدا نشد."],
    "Рейтинги пока не получены.":["No rankings yet.", "هنوز رتبه‌بندی موجود نیست."],
    "Обновление не удалось. Показан последний снимок.":["Update failed. Showing the last snapshot.", "به‌روزرسانی انجام نشد. آخرین داده‌ها نمایش داده می‌شود."],
    "Не удалось загрузить рейтинг.":["Could not load standings.", "بارگیری رتبه‌بندی انجام نشد."],
    "Найти клан":["Find a clan", "جستجوی قبیله"],
    "Город, округ или клан":["City, district or clan", "شهر، منطقه یا قبیله"],
    "Общий топ кланов":["Clan standings", "رتبه‌بندی قبیله‌ها"],
    "Загружаем рейтинги…":["Loading standings…", "در حال بارگیری…"]
  };
  const t=key=>translations[key]?.[{'en':0,'fa':1}[document.documentElement.lang]]??key;
  let data,previous,overall,timer,controller,due=0;
  function card(row){
    const gap=window.tkDistrictGap(row.ranking);
    const close=window.tkCloseDistrictGap(row.ranking)!==null;
    const box=node('article',null,'district'+(close?' close':''));
    const head=node('header');
    head.append(node('span',row.city,'city'));
    if(gap!==null)head.append(node('span',t('Разрыв 1–2 · ')+score(gap),'lead-gap'));
    box.append(head,node('h2',row.name));
    const list=node('ol');
    for(const c of row.ranking){
      const line=node('li',null,c.tk?'tk':'');
      line.append(node('strong',c.rank,'place'),node('span',c.name),node('b',score(c.points)));
      list.append(line);
    }
    if(!row.ranking.length)box.append(node('p',row.complete?t('Пока нет участников.'):t('Ждём данные игры.')));
    else box.append(list);
    if(row.captured_at){
      const stamp=time.format(row.captured_at*1000);
      const stale=!previous && data.generated_at-row.captured_at>7200;
      const label=previous?(row.final?t('Итог из игры'):t('Замер до сброса · ')+stamp):
        (!row.complete?t('Неполный рейтинг · '):stale?t('Данные устарели · '):t('Замер · '))+stamp;
      const footer=node('footer',label,(previous&&!row.final)||!row.complete||stale?'warning':'');
      footer.title=t('Получено из игры ')+stamp+t(' (Якутск)');
      box.append(footer);
    }
    return box;
  }
  function board(rows){
    const table=node('table',null,'board');
    table.setAttribute('aria-label',t('Общий топ кланов по очкам округов'));
    const header=table.createTHead().insertRow();
    for(const title of ['#',t('Клан'),t('Округа'),t('Очки')]){
      const th=node('th',title);th.scope='col';header.append(th);
    }
    const body=table.createTBody();
    for(const c of rows){
      const tr=body.insertRow();
      if(c.tk)tr.className='tk';
      tr.append(node('td',c.rank),node('td',c.name),node('td',score(c.regions)),node('td',score(c.points)));
    }
    return table;
  }
  function render(){
    if(!data)return;
    const a=data.aggregate;
    const query=lower($('query').value.trim());
    const results=$('results');
    const span=day.format(data.starts_at*1000)+' — '+day.format(data.ends_at*1000);
    $('dates').textContent=span+t(' · 21:00 по Якутску');
    $('status').classList.toggle('warning',!a.complete);
    $('status').textContent=(previous?t('Итоги из игры — ')+a.final_districts:t('Учтено округов — ')+a.covered_districts)+
      t(' из ')+a.total_districts+t(' · Кланов — ')+a.ranking.length;
    if(!previous&&a.stale_count){
      $('status').classList.add('warning');
      $('status').textContent+=t(' · Старше двух часов — ')+a.stale_count+
        (a.oldest_stale_at?t(' · Самый ранний замер ')+time.format(a.oldest_stale_at*1000)+t(' (Якутск)'):'');
    }
    $('legend').classList.toggle('gaps',!overall);
    $('legend').textContent=overall?t('Сумма очков клана во всех учтённых округах, включая места ниже третьего.'):
      t('Красный цвет — разрыв между 1-м и 2-м местами меньше 3 млн очков.');
    results.className=overall?'':'grid';
    if(overall){
      const rows=a.ranking.filter(c=>lower(c.name).includes(query));
      results.replaceChildren(...(rows.length?[board(rows)]:[]));
    }else{
      const rows=data.districts.filter(r=>lower([r.city,r.name,...r.ranking.map(c=>c.name)].join(' ')).includes(query));
      if($('sort').value==='city')rows.sort((a,b)=>a.city.localeCompare(b.city,'ru')||a.name.localeCompare(b.name,'ru'));
      else if($('sort').value==='points')rows.sort((a,b)=>(b.ranking[0]?.points??-1)-(a.ranking[0]?.points??-1));
      else rows.sort(window.tkCompareDistrictGaps);
      results.replaceChildren(...rows.map(card));
    }
    if(!results.childElementCount)results.append(node('p',query?t('По этому запросу ничего не найдено.'):t('Рейтинги пока не получены.'),'empty'));
  }
  function nextDelay(){
    const now=data.generated_at*1000;
    if(!previous){
      const delay=window.tkDistrictRefreshDelay(now);
      return data.aggregate.stale_count||!data.aggregate.complete?Math.min(delay,60000):delay;
    }
    const cutoff=(data.ends_at+900)*1000;
    if(data.aggregate.complete||now>=cutoff)return (data.ends_at+604800)*1000-now;
    return Math.min(cutoff-now,60000);
  }
  function schedule(ms){
    clearTimeout(timer);
    due=Date.now()+Math.max(ms,1000);
    timer=setTimeout(()=>{if(!document.hidden)load();},Math.max(ms,1000));
  }
  async function load(){
    clearTimeout(timer);
    controller?.abort();
    const req=controller=new AbortController();
    const timeout=setTimeout(()=>req.abort(),15000);
    $('retry').hidden=true;
    try{
      const res=await fetch(api+'?week='+(previous?'previous':'current'),{credentials:'omit',cache:'no-store',signal:req.signal});
      if(!res.ok)throw Error();
      const next=await res.json();
      if(req!==controller)return;
      if(next.schema_version!==1||next.archive!==previous||!Array.isArray(next.districts)||!Array.isArray(next.aggregate?.ranking))throw Error();
      data=next;render();schedule(nextDelay());
    }catch{
      if(controller!==req)return;
      $('status').textContent=data?t('Обновление не удалось. Показан последний снимок.'):t('Не удалось загрузить рейтинг.');
      $('retry').hidden=false;
      schedule(60000);
    }finally{
      clearTimeout(timeout);
      if(controller===req)controller=null;
    }
  }
  function link(all,past){
    const url=new URL(location.pathname,location.origin);
    if(all)url.searchParams.set('view','overall');
    if(past)url.searchParams.set('week','previous');
    return url.href;
  }
  function select(){
    for(const [el,key] of labels)el.textContent=t(key);
    const params=new URLSearchParams(location.search);
    const past=params.get('week')==='previous',all=params.get('view')==='overall';
    const changed=past!==previous;
    if(all!==overall)$('query').value='';
    previous=past;overall=all;
    for(const [id,active] of [['district-view',false],['overall-view',true]]){
      $(id).href=link(active,previous);
      if(active===overall)$(id).setAttribute('aria-current','page');
      else $(id).removeAttribute('aria-current');
    }
    $('previous').setAttribute('aria-pressed',String(previous));
    $('current').setAttribute('aria-pressed',String(!previous));
    $('sort').hidden=overall;
    $('query').placeholder=overall?t('Найти клан'):t('Город, округ или клан');
    document.title=(overall?t('Общий топ кланов'):t('Топ-3 округов'))+' · '+(previous?t('Прошлая неделя'):t('Эта неделя'))+' — Top King';
    if(changed){
      data=null;
      $('results').replaceChildren();$('dates').textContent='';$('legend').textContent='';
      $('status').textContent=t('Загружаем рейтинги…');
      load();
    }else if(data)render();
    else if(controller)$('status').textContent=t('Загружаем рейтинги…');
  }
  function go(url){
    if(location.href===url)return;
    history.pushState(null,'',url);
    select();
  }
  for(const id of ['district-view','overall-view'])$(id).onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    e.preventDefault();go($(id).href);
  };
  $('previous').onclick=()=>go(link(overall,true));
  $('current').onclick=()=>go(link(overall,false));
  $('query').oninput=render;
  $('sort').onchange=render;
  $('retry').onclick=load;
  window.addEventListener('popstate',select);
  document.addEventListener('tk-language-change',select);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!controller&&Date.now()>=due)load();});
  select();
})();
