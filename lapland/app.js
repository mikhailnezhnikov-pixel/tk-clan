(()=>{
'use strict';
const $=id=>document.getElementById(id);
const api='https://hk-api.tk-clan.ru/api/v1/public/lapland';
const labels=[...document.querySelectorAll('[data-label]')].map(el=>[el,el.textContent]);
const words={
 'Захват города':['City conquest','فتح شهر'],'Лапландия':['Lapland','لاپلند'],
 'Турнир':['Tournament','مسابقه'],'Место ТК в городе':['TK city rank','رتبه TK در شهر'],'Очки ТК':['TK points','امتیاز TK'],
 'Доход ТК в час ≈':['TK per hour ≈','درآمد ساعتی TK ≈'],'Округа':['Districts','مناطق'],'Обновить':['Refresh','به‌روزرسانی'],
 'Рейтинг города':['City leaderboard','رتبه‌بندی شهر'],'Загрузка…':['Loading…','در حال بارگیری…'],
 'Кланы':['Clans','قبیله‌ها'],'Игроки':['Players','بازیکنان'],'Недельный':['Weekly','هفتگی'],
 'Показать ещё':['Show more','بیشتر'],'Награды за захват города':['City conquest rewards','جوایز فتح شهر'],
 'Топ-30 кланов разделит 17 500 монет Альянса в час пропорционально очкам. Доход рассчитан по текущим местам и действует до следующего зимнего события.':['The top 30 share 17,500 Alliance coins per hour in proportion to points until the next winter event. Estimates use current ranks.','۳۰ قبیله برتر تا رویداد زمستانی بعدی هر ساعت ۱۷۵۰۰ سکه اتحاد به نسبت امتیاز می‌گیرند. تخمین بر پایه رتبه فعلی است.'],
 'Клан-победитель получит три дополнительных места и по одному бизнес-центру для каждого участника.':['The winner gets three extra slots and one additional business centre per member.','قبیله برنده سه جای اضافی و هر عضو یک مرکز تجاری اضافه می‌گیرد.'],
 'Время по Якутску. Рейтинги обновляются через HK, когда участники клана открывают игру. Прочерк означает, что данных пока нет.':['Yakutsk time. HK refreshes the standings when clan members open the game. A dash means no data yet.','زمان یاکوتسک. با باز شدن بازی توسط اعضای قبیله، HK اطلاعات را به‌روز می‌کند. خط تیره یعنی هنوز داده‌ای نیست.'],
 'Город':['City','شهر'],'Весь город':['All districts','تمام شهر'],'Поиск клана':['Find a clan','جستجوی قبیله'],'Поиск игрока':['Find a player','جستجوی بازیکن'],
 'Клан':['Clan','قبیله'],'Игрок':['Player','بازیکن'],'Очки':['Points','امتیاز'],'Награда':['Reward','جایزه'],'В час ≈':['Hourly ≈','ساعتی ≈'],
 'По местам на данный момент. Повторные прохождения учитываются.':['Current standings. Repeat runs count.','بر اساس رتبه فعلی. تکرارها نیز محاسبه می‌شوند.'],
 'Общий зачёт игроков за событие, включая повторные прохождения.':['Event scores include repeat runs.','امتیاز رویداد شامل تکرارهاست.'],
 'Сводка ТК по доступным местам личных турниров. Лучшие результаты по активностям, без повторного начисления за тот же результат.':['TK summary of the available personal tournament ranks. Only best results per activity count.','خلاصه TK از رتبه‌های در دسترس مسابقات شخصی. فقط بهترین نتیجه هر فعالیت حساب می‌شود.'],
 'Личный турнир округа. Учитывается лучший результат по каждой активности.':['Personal district tournament. Best result per activity.','مسابقه شخصی منطقه. بهترین نتیجه هر فعالیت.'],
 'Рейтинг округа за событие.':['District event standings.','رتبه‌بندی منطقه در رویداد.'],
 'Разрыв 1–2':['Gap 1–2','فاصله ۱ و ۲'],'До обгона':['To overtake','برای پیشی گرفتن'],
 'Топ-30':['Top 30','۳۰ برتر'],'Мест':['ranks','رتبه'],'Неделя':['Week','هفته'],'из':['of','از'],
 'Владелец':['Owner','مالک'],'Свободен':['Unclaimed','آزاد'],'Монет Альянса в час':['Alliance coins per hour','سکه اتحاد در ساعت'],
 'Ждём данные игры':['Awaiting game data','در انتظار داده‌های بازی'],'Нет участников':['No entries','بدون شرکت‌کننده'],
 'Совпадений нет':['No results','نتیجه‌ای نیست'],'Последний снимок':['Last sample','آخرین داده'],
 'Старше двух часов':['Over two hours old','قدیمی‌تر از دو ساعت'],'Завершён':['Ended','پایان یافته'],
 'Обновление не удалось':['Refresh failed','به‌روزرسانی ناموفق'],'В этой категории ещё нет снимка из игры.':['No game sample for this category yet.','هنوز داده‌ای برای این بخش دریافت نشده است.'],
 'Ёлочная площадь':['Christmas Square','میدان کاج'],'Снежный лес':['Snowy Forest','جنگل برفی'],'Деревня Санты':['Santa’s Village','دهکده بابانوئل'],'Берег фонарей':['Lantern Shore','ساحل فانوس‌ها'],'Оленьи тропы':['Reindeer Trails','مسیرهای گوزن'],
 'Лидеры по выбранному рейтингу':['Leaders in the selected standings','صدرنشینان رتبه‌بندی انتخابی'],
 'Для первой загрузки участнику ТК нужно открыть HK 1.18.345 или новее в игре. Данные появятся автоматически.':['A TK member must open HK 1.18.345 or later in the game to start the first sync. Results will appear automatically.','برای دریافت داده‌ها، یک عضو TK باید HK 1.18.345 یا جدیدتر را در بازی باز کند.'],

 'Снимки округов':['District samples','داده‌های مناطق'],'Очки в таблице':['Points shown','مجموع امتیازها']
};
const tr=key=>words[key]?.[{en:0,fa:1}[document.documentElement.lang]]??key;
const fmt=new Intl.NumberFormat('ru-RU');
const num=n=>n==null?'—':fmt.format(BigInt(n));
const date=(s,clock=false)=>new Intl.DateTimeFormat('ru-RU',{timeZone:'Asia/Yakutsk',day:'2-digit',month:'2-digit',...(clock?{hour:'2-digit',minute:'2-digit'}:{})}).format(s*1000);
const lower=s=>s.toLocaleLowerCase('ru').replaceAll('ё','е');
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
const prizes=[[1,1000],[2,900],[3,800],[4,700],[6,600],[8,500],[10,450],[15,400],[20,350],[30,300],[40,250],[50,200],[75,150],[100,100],[500,50],[Infinity,10]];
const prize=rank=>prizes.find(([max])=>rank<=max)[1]*1000;
const sum=rows=>rows.reduce((n,r)=>n+BigInt(r.score),0n);
const params=new URLSearchParams(location.search);
let area=/^[1-5]$/.test(params.get('district'))?Number(params.get('district')):0;
let mode=['clans','players','weekly'].includes(params.get('view'))?params.get('view'):'clans';
let week=/^[1-4]$/.test(params.get('week'))?params.get('week'):'current';
let data=null,controller,timer,limit=50,failed=false;
function url(){
 const u=new URL(location.href);
 u.search='';
 if(area)u.searchParams.set('district',area);
 if(mode!=='clans')u.searchParams.set('view',mode);
 if(mode==='weekly'&&week!=='current')u.searchParams.set('week',week);
 history.replaceState(null,'',u);
}
function income(row){
 if(!row)return null;
 if(row.rank>30)return 0;
 const top=data.clans.rows.slice(0,30);
 if(top.length<30||!sum(top))return null;
 const n=sum(top);
 return (17500n*BigInt(row.score)+n/2n)/n;
}
function status(text,warn=false){
 $('status').textContent=text;
 $('status').classList.toggle('warning',warn);
}
function translate(){
 for(const [n,key] of labels)n.textContent=tr(key);
 document.title=tr('Лапландия')+' · '+tr('Захват города')+' — Top King';
 $('week').setAttribute('aria-label',tr('Неделя'));
}
function summary(){
 const ours=data.clans.rows.find(r=>r.tk);
 $('dates').textContent=date(data.starts_at)+' — '+date(data.ends_at,true);
 $('stage').textContent=data.generated_at>=data.ends_at?tr('Завершён'):data.current_week+' '+tr('из')+' 4';
 $('position').textContent=ours?'№ '+ours.rank:'—';
 $('points').textContent=num(ours?.score);
 $('income').textContent=num(income(ours));
 const places=$('places');
 places.replaceChildren();
 for(const item of [data,...data.districts]){
  const index=item.index||0;
  const btn=el('button');
  btn.dataset.area=index;
  btn.setAttribute('aria-pressed',String(area===index));
  btn.append(el('span',index?'0'+index:tr('Город'),'id'),el('strong',index?tr(item.name):tr('Весь город')));
  const board=item[mode],lead=board.rows[0];
  const name=el('span',lead?.name||(board.at?tr('Нет участников'):'—'));
  if(lead)name.title=lead.name;
  btn.append(name,el('b',num(lead?.score)));
  btn.onclick=()=>{area=index;reset();};
  places.append(btn);
 }
 const item=data.districts[area-1];
 const lines=[tr('Лидеры по выбранному рейтингу')];
 if(item&&data.metadata_at){
  lines.push(item.owner?tr('Владелец')+' · '+item.owner:tr('Свободен'));
  if(item.gold!=null)lines.push(tr('Монет Альянса в час')+' · '+num(item.gold));
 }
 $('meta').textContent=lines.join('  ·  ');
 $('heading').textContent=item?tr(item.name):tr('Рейтинг города');
 for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 $('week').hidden=mode!=='weekly';
 $('week').replaceChildren();
 for(let i=data.current_week;i>=1;i--){
  const start=data.starts_at+(i-1)*604800;
  $('week').add(new Option(tr('Неделя')+' '+i+' · '+date(start)+' — '+date(start+604800),String(i)));
 }
 $('week').value=String(data.week);
 $('query').placeholder=tr(mode==='clans'?'Поиск клана':'Поиск игрока');
 $('query').setAttribute('aria-label',$('query').placeholder);
 const weekly=mode==='weekly',combined=weekly&&!area;
 const board=(item||data)[mode];
 const stamps=combined?data.districts.map(r=>r.weekly.at).filter(Boolean):[board.at].filter(Boolean);
 const stamp=stamps.length?Math.min(...stamps):null;
 const stale=stamp&&data.generated_at-stamp>7200&&data.generated_at<(weekly?data.week_end:data.ends_at);
 status(failed?tr('Обновление не удалось'):stamp?(stale?tr('Старше двух часов'):tr('Последний снимок'))+' · '+date(stamp,true):tr('Ждём данные игры'),failed||stale);
 $('note').textContent=weekly?tr(combined?'Сводка ТК по доступным местам личных турниров. Лучшие результаты по активностям, без повторного начисления за тот же результат.':'Личный турнир округа. Учитывается лучший результат по каждой активности.'):
  item?tr('Рейтинг округа за событие.'):mode==='clans'?tr('По местам на данный момент. Повторные прохождения учитываются.'):tr('Общий зачёт игроков за событие, включая повторные прохождения.');
 const info=$('metrics');info.replaceChildren();
 const metric=(label,value,cls)=>info.append(el('span',label+' · '+value,cls));
 if(combined)metric(tr('Снимки округов'),board.covered+' / 5',board.covered<5?'close':'');
 if(stamp){
  const rows=board.rows;
  metric(tr('Мест'),num(rows.length));
  if(rows.length)metric(tr('Очки в таблице'),num(sum(rows)));
  if(rows.length>1){
   const gap=BigInt(rows[0].score)-BigInt(rows[1].score);
   metric(tr('Разрыв 1–2'),num(gap),mode==='clans'&&gap<3000000n?'close':'');
  }
  const tk=rows.find(r=>r.tk);
  if(tk){
   metric('TK · № '+tk.rank,num(tk.score));
   if(tk.rank>1)metric(tr('До обгона')+' № 1',num(BigInt(rows[0].score)-BigInt(tk.score)+1n));
  }
  if(!area&&mode==='clans'&&rows[29])metric(tr('Топ-30'),num(rows[29].score));
 }
 draw();
}
function draw(){
 if(!data)return;
 const board=(data.districts[area-1]||data)[mode];
 const q=lower($('query').value.trim());
 const rows=board.rows.filter(r=>lower(r.name).includes(q));
 const out=$('results');
 out.replaceChildren();
 $('more').hidden=rows.length<=limit;
 if(!rows.length){
  out.append(el('p',tr(board.rows.length?'Совпадений нет':board.at||board.covered?'Нет участников':
   !data.clans.at&&!data.players.at&&!data.weekly.covered&&data.generated_at<data.ends_at?
   'Для первой загрузки участнику ТК нужно открыть HK 1.18.345 или новее в игре. Данные появятся автоматически.':
   'В этой категории ещё нет снимка из игры.'),'empty'));
  return;
 }
 const rewards=mode==='clans'&&!area,combined=mode==='weekly'&&!area;
 const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
 const keys=['#',mode==='clans'?'Клан':'Игрок','Очки'];
 if(rewards)keys.push('Награда','В час ≈');
 if(combined)keys.push('Округа');
 for(const k of keys){const h=el('th',tr(k));h.scope='col';head.append(h);}
 for(const r of rows.slice(0,limit)){
  const line=body.insertRow();
  if(r.tk)line.className='ours';
  const rank=el('td',r.rank),points=el('td',num(r.score));
  if(r.change)rank.append(el('small',(r.change>0?'↑':'↓')+Math.abs(r.change),r.change>0?'up':'down'));
  if(r.gain)points.append(el('small',(r.gain>0?'+':'')+num(r.gain),r.gain>0?'up':'down'));
  line.append(rank,el('td',r.name),points);
  if(rewards)line.append(el('td',num(prize(r.rank))),el('td',num(income(r))));
  if(combined)line.append(el('td',r.count));
 }
 out.append(table);
}
function reset(){
 $('query').value='';limit=50;url();
 if(data)summary();
}
async function load(){
 clearTimeout(timer);
 controller?.abort();
 const request=controller=new AbortController();
 const timeout=setTimeout(()=>request.abort(),15000);
 $('refresh').disabled=true;
 try{
  const res=await fetch(api+'?week='+week,{credentials:'omit',cache:'no-store',signal:request.signal});
  if(!res.ok)throw Error();
  const next=await res.json();
  if(request!==controller)return;
  if(next.schema_version!==1||next.districts?.length!==5||![next,...next.districts].every(d=>['clans','players','weekly'].every(m=>Array.isArray(d[m]?.rows))))throw Error();
  if(next.week>next.current_week){week='current';url();return load();}
  data=next;failed=false;summary();
 }catch{
  if(controller!==request)return;
  failed=true;
  if(data){week=data.week===data.current_week?'current':String(data.week);$('week').value=week;url();}
  status(tr('Обновление не удалось'),true);
 }finally{
  clearTimeout(timeout);
  if(controller===request){
   controller=null;$('refresh').disabled=false;
   timer=setTimeout(()=>{if(!document.hidden)load()},60000);
  }
 }
}
for(const btn of document.querySelectorAll('[data-mode]'))btn.onclick=()=>{mode=btn.dataset.mode;reset()};
$('query').oninput=()=>{limit=50;draw()};
$('week').onchange=()=>{
 week=Number($('week').value)===data.current_week?'current':$('week').value;
 $('week').value=String(data.week);
 $('week').disabled=true;status(tr('Загрузка…'));
 load().finally(()=>{$('week').disabled=false;reset()});
};
$('more').onclick=()=>{limit+=50;draw()};
$('refresh').onclick=load;
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!controller)load()});
document.addEventListener('tk-language-change',()=>{translate();if(data)summary()});
let min=1;
for(const [max,amount] of prizes){
 const line=el('div');
 line.append(el('span',max===Infinity?'501+':min===max?min:min+'–'+max),el('b',num(amount*1000)));
 $('prizes').append(line);min=max+1;
}
translate();load();
})();
