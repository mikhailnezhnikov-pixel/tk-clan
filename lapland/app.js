(()=>{
'use strict';
const $=id=>document.getElementById(id);
const api='https://hk-api.tk-clan.ru/api/v1/public/lapland';
const labels=[...document.querySelectorAll('[data-label]')].map(el=>[el,el.textContent]);
const words={
 'Синдикат Возможностей':['Syndicate of Opportunities','اتحادیه فرصت‌ها'],
 'Всего бонусов':['Total bonuses','تعداد پاداش‌ها'],
 'Гарантировано':['Guaranteed','تضمینی'],
 'Случайных':['Random','تصادفی'],
 'Тир':['Tier','سطح'],
 'Увеличение лимита токенов для одной из трёх ям — Хомячьей, Боссов или Банд.':['Higher token cap for one pit — Hamster, Boss or Gang.','افزایش سقف توکن برای یکی از گودال‌های همستر، رئیس یا گروه.'],
 'Увеличение максимума энергии.':['Higher maximum energy.','افزایش حداکثر انرژی.'],
 'Дополнительные салаги за ценные слухи о салагах в каждом городе.':['Extra rookies for valuable rookie rumors in each city.','تازه‌کارهای بیشتر از شایعات ارزشمند تازه‌کارها در هر شهر.'],
 'Один из двух бонусов — увеличение максимума энергии или дополнительные салаги за ценные слухи о салагах в каждом городе.':['One of two bonuses — higher maximum energy or extra rookies for valuable rookie rumors in each city.','یکی از دو پاداش — افزایش حداکثر انرژی یا تازه‌کارهای بیشتر از شایعات ارزشمند تازه‌کارها در هر شهر.'],
 'Все бонусы случайные и разные.':['All bonuses are random and distinct.','همه پاداش‌ها تصادفی و متفاوت‌اند.'],
 'Активируй бизнес в Бизнес-центре. Бонусы можно менять в Центре Перестройки.':['Activate in the Business Center. Change bonuses in the Reconfiguration Center.','در مرکز کسب‌وکار فعال کنید. پاداش‌ها در مرکز بازسازی قابل تغییرند.'],
 'При замене гарантированного бонуса сохраняется один из его допустимых вариантов.':['Rerolling a guaranteed bonus keeps one of its allowed options.','با تغییر پاداش تضمینی، یکی از گزینه‌های مجاز آن حفظ می‌شود.'],
 'Тир бонусов по иконке определить нельзя.':['The icon does not identify the bonus tier.','سطح پاداش از روی نماد مشخص نیست.'],
 'Приз недели':['Weekly prize','جایزه هفتگی'],
 'Место в округе':['District rank','رتبه منطقه'],
 'Приз по текущему месту в недельном турнире округа.':['Prize for the current weekly district rank.','جایزه بر اساس رتبه هفتگی منطقه.'],
 'Шкала по скриншоту игры · неделя 1':['From the in-game screenshot · week 1','بر اساس تصویر بازی · هفته اول'],
 'Открыть награды недельного турнира →':['View weekly tournament rewards →','مشاهده جوایز مسابقه هفتگی ←'],
 'Награды выдаются по местам в недельном турнире.':['Rewards are based on weekly tournament rank.','جوایز بر اساس رتبه مسابقه هفتگی هستند.'],
 'Не удалось прочитать список призов.':['Could not read the prize list.','خواندن فهرست پاداش‌ها ممکن نشد.'],
 'Бизнесы в личных наградах':['Businesses in personal rewards','کسب‌وکارهای پاداش شخصی'],
 'Бизнес':['Business','کسب‌وکار'],
 'За место в рейтинге кланов':['For clan rank','برای رتبه قبیله'],
 'Личный рейтинг за событие':['Individual event ranking','رتبه‌بندی انفرادی رویداد'],
 'Личный турнир округа':['Individual district tournament','مسابقه انفرادی منطقه'],
 '/ч':['/h','/س'],
 'Клану':['Clan','قبیله'],'Игроку':['Player','بازیکن'],'На распределение':['Shared','سهم مشترک'],
 'Состав награды':['Reward details','جزئیات پاداش'],'Место':['Rank','رتبه'],
 'Бонус за очки':['Score bonus','پاداش امتیاز'],'Награды по местам и очкам':['Rank and score rewards','جوایز رتبه و امتیاز'],
 'Победителю за владение округом':['District ownership income','درآمد مالکیت منطقه'],'в час':['per hour','در ساعت'],
 'Ждём список наград из игры.':['Waiting for the reward list from the game.','در انتظار فهرست پاداش‌ها از بازی.'],
 'В последнем обновлении нет списка призов.':['No prizes listed by the game yet.','هنوز جایزه‌ای اعلام نشده است.'],
 'Награды за очки':['Score rewards','جوایز امتیاز'],
 'Захват города':['City conquest','فتح شهر'],'Лапландия':['Lapland','لاپلند'],
 'Турнир':['Tournament','مسابقه'],'Клан-лидер города':['Leading clan','قبیله پیشتاز شهر'],'Очки лидера':['Leader’s points','امتیاز صدرنشین'],
 'Округа':['Districts','مناطق'],'Обновить':['Refresh','به‌روزرسانی'],
 'Рейтинг города':['City leaderboard','رتبه‌بندی شهر'],'Загрузка…':['Loading…','در حال بارگیری…'],
 'Кланы':['Clans','قبیله‌ها'],'Игроки':['Players','بازیکنان'],'Недельный':['Weekly','هفتگی'],
 'Показать ещё':['Show more','بیشتر'],'Награды за захват города':['City conquest rewards','جوایز فتح شهر'],
 'Топ-30 кланов разделит 17 500 монет Альянса в час пропорционально очкам. Доход рассчитан по текущим местам и действует до следующего зимнего события.':['The top 30 share 17,500 Alliance coins per hour in proportion to points until the next winter event. Estimates use current ranks.','۳۰ قبیله برتر تا رویداد زمستانی بعدی هر ساعت ۱۷۵۰۰ سکه اتحاد به نسبت امتیاز می‌گیرند. تخمین بر پایه رتبه فعلی است.'],
 'Клан-победитель получит три дополнительных места и по одному бизнес-центру для каждого участника.':['The winner gets three extra slots and one additional business centre per member.','قبیله برنده سه جای اضافی و هر عضو یک مرکز تجاری اضافه می‌گیرد.'],
 'Время по Якутску. Время последнего замера указано у каждого рейтинга. Прочерк означает, что данных пока нет.':['Yakutsk time. Each leaderboard shows the time of its latest sample. A dash means no data yet.','زمان یاکوتسک. زمان آخرین به‌روزرسانی کنار جدول نشان داده شده است. خط تیره یعنی هنوز داده‌ای نیست.'],
 'Город':['City','شهر'],'Весь город':['All districts','تمام شهر'],'Поиск клана':['Find a clan','جستجوی قبیله'],'Поиск игрока':['Find a player','جستجوی بازیکن'],
 'Клан':['Clan','قبیله'],'Игрок':['Player','بازیکن'],'Очки':['Points','امتیاز'],'Награда':['Reward','جایزه'],'В час ≈':['Hourly ≈','ساعتی ≈'],
 'По местам на данный момент. Повторные прохождения учитываются.':['Current standings. Repeat runs count.','بر اساس رتبه فعلی. تکرارها نیز محاسبه می‌شوند.'],
 'Общий зачёт игроков за событие, включая повторные прохождения.':['Event scores include repeat runs.','امتیاز رویداد شامل تکرارهاست.'],
 'Сумма очков игроков по доступным местам недельных турниров округов.':['Player totals from available weekly district standings.','مجموع امتیاز بازیکنان از رتبه‌بندی‌های هفتگی در دسترس.'],
 'Личный турнир округа. Учитывается лучший результат по каждой активности.':['Personal district tournament. Best result per activity.','مسابقه شخصی منطقه. بهترین نتیجه هر فعالیت.'],
 'Рейтинг округа за событие.':['District event standings.','رتبه‌بندی منطقه در رویداد.'],
 'Разрыв 1–2':['Gap 1–2','فاصله ۱ و ۲'],
 'Топ-30':['Top 30','۳۰ برتر'],'Мест':['ranks','رتبه'],'Неделя':['Week','هفته'],'из':['of','از'],
 'Владелец':['Owner','مالک'],'Свободен':['Unclaimed','آزاد'],'Монет Альянса в час':['Alliance coins per hour','سکه اتحاد در ساعت'],
 'Ждём данные игры':['Awaiting game data','در انتظار داده‌های بازی'],'Нет участников':['No entries','بدون شرکت‌کننده'],
 'Совпадений нет':['No results','نتیجه‌ای نیست'],'Последний снимок':['Last sample','آخرین داده'],
 'Старше двух часов':['Over two hours old','قدیمی‌تر از دو ساعت'],'Завершён':['Ended','پایان یافته'],
 'Обновление не удалось':['Refresh failed','به‌روزرسانی ناموفق'],'В этой категории ещё нет снимка из игры.':['No game sample for this category yet.','هنوز داده‌ای برای این بخش دریافت نشده است.'],
 'Ёлочная площадь':['Christmas Square','میدان کاج'],'Снежный лес':['Snowy Forest','جنگل برفی'],'Деревня Санты':['Santa’s Village','دهکده بابانوئل'],'Берег фонарей':['Lantern Shore','ساحل فانوس‌ها'],'Оленьи тропы':['Reindeer Trails','مسیرهای گوزن'],
 'Лидеры по выбранному рейтингу':['Leaders in the selected standings','صدرنشینان رتبه‌بندی انتخابی'],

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
 document.title=tr('Лапландия')+' · '+tr('Захват города')+'';
 $('week').setAttribute('aria-label',tr('Неделя'));
}
function summary(){
 const [first,second]=data.clans.rows;
 $('dates').textContent=date(data.starts_at)+' — '+date(data.ends_at,true);
 $('stage').textContent=data.generated_at>=data.ends_at?tr('Завершён'):data.current_week+' '+tr('из')+' 4';
 $('leader').textContent=first?.name??'—';
 $('points').textContent=num(first?.score);
 $('gap').textContent=first&&second?num(BigInt(first.score)-BigInt(second.score)):'—';
 const places=$('places');
 places.replaceChildren();
 for(const item of [data,...data.districts]){
  const index=item.index||0;
  const btn=el('button');
  btn.dataset.area=index;
  btn.setAttribute('aria-pressed',String(area===index));
  const badge=el('span',index?'0'+index:tr('Город'),'id');
  btn.append(badge,el('strong',index?tr(item.name):tr('Весь город')));
  if(index&&item.gold!=null){
   const rate=el('span',null,'rate');
   rate.title=tr('Монет Альянса в час');
   rate.setAttribute('aria-label',rate.title+' '+item.gold);
   const img=el('img');img.alt='';img.width=14;img.height=14;
   img.referrerPolicy='no-referrer';
   img.src=art+'currencies/cur_alliance_icon.png';
   img.onerror=()=>img.remove();
   rate.append(img,String(item.gold)+tr('/ч'));
   btn.append(rate);
  }
  const board=item[mode],lead=board.rows[0];
  const name=el('span',lead?.name);
  if(lead)name.title=lead.name;
  if(lead)btn.append(name,el('b',num(lead.score)));
  else btn.append(el('span',board.at?tr('Нет участников'):'—'));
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
 $('note').textContent=weekly?tr(combined?'Сумма очков игроков по доступным местам недельных турниров округов.':'Личный турнир округа. Учитывается лучший результат по каждой активности.'):
  item?tr('Рейтинг округа за событие.'):mode==='clans'?tr('По местам на данный момент. Повторные прохождения учитываются.'):tr('Общий зачёт игроков за событие, включая повторные прохождения.');
 const info=$('metrics');info.replaceChildren();
 const metric=(label,value,cls)=>info.append(el('span',label+' · '+value,cls));
 if(combined)metric(tr('Снимки округов'),board.covered+' / 5',board.covered<5?'close':'');
 if(stamp){
  const rows=board.rows;
  metric(tr('Мест'),num(rows.length));
  if(rows.length)metric(tr('Очки в таблице'),num(sum(rows)));
  if(rows.length>1&&(area||mode!=='clans')){
   const gap=BigInt(rows[0].score)-BigInt(rows[1].score);
   metric(tr('Разрыв 1–2'),num(gap),mode==='clans'&&gap<3000000n?'close':'');
  }
  if(!area&&mode==='clans'&&rows[29])metric(tr('Топ-30'),num(rows[29].score));
 }
 draw();
}
const art='https://cdn-prod-art.hwgame.cloud/';
let catalog={cur_alliance:['Монеты Альянса','currencies/cur_alliance_icon.png']};
const groups={clan:'Клану',personal:'Игроку',shared:'На распределение'};
const amount=item=>[item.count!=null?num(item.count):'',item.chance!=null?Number((item.chance*100).toFixed(2))+'%':''].filter(Boolean).join(' · ');
// The game catalog uses item_bsn_ for both business and special_business.
const business=item=>!!item.icon||/^item_(?:bsn_|lootbox_bsn_|bp_tooltip_random_business_|pack_(?:all|protected|recipe)_bsn$)/.test(item.id);
// These are visual tiers from the supplied week-one rewards screen, not item IDs.
// Several different business bonuses share the same game icon.
const screenTiers=[
 [1,1,'sss_plus_fix3_pitnrg'],[2,2,'sss_plus_fix3_pitnrg'],[3,3,'sss_plus_fix3_pitnrg'],
 [4,6,'sss_plus_fix3_pitnrg'],[7,10,'sss_plus_fix3_pitnrg'],
 [11,20,'sss_fix3_pitnrg'],[21,50,'sss_fix2_pitnrg'],
 [51,100,'ss_plus_fix1_pitnrg'],[101,500,'ss_plus'],[501,1000000,'ss']
].map(([min,max,icon])=>({basis:'rank',min,max,screen:true,personal:[{icon}]}));
function weeklyRules(district){
 const live=district.weekly.prizes?.tiers||[];
 if(live.length)return live;
 return data.week===1&&data.week_start===1797507000&&district.weekly.at?screenTiers:[];
}
function grade(item){
 const code=item.icon||item.id?.match(/^item_bsn_tier3_(sss?(?:_plus)?)(?:_|$)/)?.[1];
 return code?code.split('_fix')[0].replace('_plus','+').toUpperCase():'';
}
// Game catalog: special_business templates. A shared icon does not identify the tier.
function describeBusiness(item,full=false){
 const kind=item.icon||item.id?.replace(/^item_bsn_tier3_/,'');
 const total={SS:2,'SS+':3,SSS:4,'SSS+':5}[grade(item)];
 if(!total||!kind)return null;
 const fixed=Number(kind.match(/_fix([123])_pitnrg/)?.[1]||0);
 const tier=kind.match(/_t([1-5])$/)?.[1];
 const text=el('div',null,'business-description');
 const stats=el('div',null,'bonus-stats');
 for(const [key,value] of [['Всего бонусов',total],['Гарантировано',fixed],['Случайных',total-fixed],['Тир',tier]]){
  if(value!=null)stats.append(el('span',tr(key)+' '+value));
 }
 text.append(stats);
 const rules=el('ul');
 const rule=key=>rules.append(el('li',tr(key)));
 if(!fixed)rule('Все бонусы случайные и разные.');
 if(fixed===1||(total===4&&fixed===2)){
  if(total===4)rule('Увеличение лимита токенов для одной из трёх ям — Хомячьей, Боссов или Банд.');
  rule('Один из двух бонусов — увеличение максимума энергии или дополнительные салаги за ценные слухи о салагах в каждом городе.');
 }else if(fixed){
  if(fixed===3)rule('Увеличение лимита токенов для одной из трёх ям — Хомячьей, Боссов или Банд.');
  rule('Увеличение максимума энергии.');
  rule('Дополнительные салаги за ценные слухи о салагах в каждом городе.');
 }
 text.append(rules);
 if(full){
  if(fixed&&!tier)text.append(el('small',tr('Тир бонусов по иконке определить нельзя.')));
  text.append(el('small',tr('Активируй бизнес в Бизнес-центре. Бонусы можно менять в Центре Перестройки.')));
  if(fixed)text.append(el('small',tr('При замене гарантированного бонуса сохраняется один из его допустимых вариантов.')));
 }
 return text;
}
function appendPrizes(row,items,full=false){
 for(const item of items){
  row.append(picture(item));
  const description=describeBusiness(item,full);
  if(description)row.append(description);
 }
}
function weeklyIndex(district,board){
 // The public boards do not provide player IDs. Only link unique exact names, before search/pagination.
 const index=new Map(),seen=new Set();
 for(const d of district?[district]:data.districts){
  const rules=weeklyRules(d);
  for(const row of d.weekly.rows){
   const key=row.name;
   if(!key||index.has(key)){index.set(key,null);continue}
   index.set(key,{district:d,row,rules});
  }
 }
 for(const row of board.rows){
  if(seen.has(row.name))index.set(row.name,null);
  seen.add(row.name);
 }
 return index;
}
function awardsAt(tiers,row){
 const matched=tiers.filter(t=>t.basis==='rank'&&row.rank>=t.min&&(t.max==null||row.rank<=t.max));
 const score=tiers.filter(t=>t.basis==='score'&&row.score>=t.min&&(t.max==null||row.score<=t.max)).sort((a,b)=>b.min-a.min)[0];
 if(score)matched.push(score);
 return matched;
}
function picture(item){
 const [display,path]=item.icon?[tr('Синдикат Возможностей'),'items/item_bsn_tier3_'+item.icon+'_icon'+(item.icon.includes('_fix')?'':'_v1')+'.png']:
  Object.hasOwn(catalog,item.id)?catalog[item.id]:[item.id,null];
 const name=grade(item)?display+' · '+grade(item):display;
 const wrap=el('span',null,'item');
 const label=el('span',name,'item-name');
 if(path&&/^(items|currencies|quests|shop_lots|minigames)\/[\w./-]+\.(png|webp|jpg)$/i.test(path)&&!path.includes('..')){
  const img=el('img');img.width=26;img.height=26;img.alt=display;img.loading='lazy';
  img.referrerPolicy='no-referrer';
  img.onerror=()=>{img.remove();wrap.classList.add('fallback')};
  img.src=art+path;
  wrap.append(img);
 }else wrap.classList.add('fallback');
 const detail=amount(item);
 wrap.title=name+(detail?(item.count!=null?' × ':' · ')+detail:'');
 wrap.append(label);
 if(detail)wrap.append(el('b',detail,item.count==null?'chance':'quantity'));
 return wrap;
}
function prizeGroups(tier,full=false){
 const box=el('div',null,'breakdown');
 for(const [key,title] of Object.entries(groups)){
  if(!tier[key]?.length)continue;
  const row=el('div',null,'prize-group');
  row.append(el('strong',tr(title)));
  appendPrizes(row,tier[key],full);
  box.append(row);
 }
 return box;
}
function prizeCell(tiers,placement){
 const td=el('td',null,'prize-cell');
 if(!tiers.length){td.textContent='—';return td;}
 const items=tiers.flatMap(t=>Object.keys(groups).flatMap(k=>t[k]||[]));
 const btn=el('button',null,'prize-chip');
 btn.type='button';
 btn.setAttribute('aria-label',tr('Состав награды')+' · '+items.length);
 const featured=items.find(business);
 const preview=picture(featured||items[0]);
 if(featured){
  btn.classList.add('has-business');
  const mark=grade(featured);
  if(mark)btn.classList.add('graded');
  btn.append(el('span',mark||tr('Бизнес'),'business-tag'));
  btn.setAttribute('aria-label',tr('Состав награды')+' · '+tr('Бизнес')+' · '+preview.title);
 }
 const context=placement?[tr(placement.district.name),tr('Неделя')+' '+data.week,tr('Место в округе')+' '+num(placement.row.rank)].join(' · '):'';
 btn.title=[context,preview.title].filter(Boolean).join(' · ');
 if(context)btn.setAttribute('aria-label',btn.title);
 btn.append(preview);
 if(items.length>1)btn.append(el('span','+'+(items.length-1),'extra'));
 btn.onclick=()=>{
  const dialog=$('prize-dialog');
  $('contents').replaceChildren(...tiers.flatMap(t=>[el('strong',tierLabel(t),'condition'),prizeGroups(t,true)]));
  if(context)$('contents').prepend(el('div',context,'reward-context'));
  if(tiers.some(t=>t.screen))$('contents').append(el('small',tr('Шкала по скриншоту игры · неделя 1'),'reward-source'));
  dialog.showModal();
 };
 td.append(btn);
 return td;
}
function tierLabel(tier){
 const range=tier.max==null?tier.min+'+':tier.max===tier.min?num(tier.min):num(tier.min)+'–'+num(tier.max);
 return tr(tier.basis==='rank'?'Место':tier.basis==='bonus'?'Бонус за очки':'Очки')+' '+range;
}
function businessGuide(tiers,source=mode){
 const list=$('business-list');
 list.replaceChildren();
 const section=$('businesses');
 section.hidden=true;
 for(const tier of tiers){
  const items=tier.personal?.filter(business);
  if(!items?.length)continue;
  const row=el('div',null,'business-row');
  row.append(el('strong',tierLabel(tier)));
  appendPrizes(row,items);
  list.append(row);
 }
 if(!list.childElementCount)return;
 section.hidden=false;
 const title=source==='weekly'?tr('Личный турнир округа')+' · '+tr('Неделя')+' '+data.week:
  mode==='players'?tr('Личный рейтинг за событие'):tr('За место в рейтинге кланов');
 list.prepend(el('small',title));
}
function rewardGuide(board,item,tiers,linked){
 const box=$('tier-list');
 box.replaceChildren();
 const isCombined=mode==='weekly'&&!area;
 const showWeekly=!!item&&mode==='players'&&linked;
 $('weekly-prizes').hidden=!showWeekly;
 const shown=showWeekly?weeklyRules(item):tiers;
 businessGuide(isCombined?[]:shown,showWeekly?'weekly':mode);
 const onlyBusinesses=tiers.length&&tiers.every(t=>t.personal?.length&&t.personal.every(business)&&!t.shared?.length&&!t.clan?.length);
 $('district-rewards').hidden=isCombined||!!onlyBusinesses||(!area&&mode==='clans'&&!tiers.length);
 $('city-rewards').hidden=!!area||mode!=='clans';
 const hasWeekly=linked&&(item?shown.length:data.districts.some(d=>weeklyRules(d).length));
 const fromScreen=(mode==='weekly'||linked)&&(item?shown.some(t=>t.screen):data.districts.some(d=>weeklyRules(d).some(t=>t.screen)));
 $('awaiting').hidden=!hasWeekly&&!fromScreen&&($('district-rewards').hidden||!!tiers.length);
 $('awaiting').textContent=hasWeekly||fromScreen?[tr('Приз по текущему месту в недельном турнире округа.'),fromScreen?tr('Шкала по скриншоту игры · неделя 1'):''].filter(Boolean).join(' '):
  tr(board.prizes?.incomplete?'Не удалось прочитать список призов.':board.prizes?'В последнем обновлении нет списка призов.':'Ждём список наград из игры.');
 if(!tiers.length&&!(item&&mode==='clans'&&item.gold!=null))$('district-rewards').hidden=true;
 if(isCombined)return;
 if(item&&mode==='clans'&&item.gold!=null){
  const first=el('div',null,'ownership');
  first.append(el('span',tr('Победителю за владение округом')),picture({id:'cur_alliance',count:item.gold}),el('span',tr('в час')));
  box.append(first);
 }
 if(!tiers.length)return;
 for(const tier of tiers){
  const row=el('div',null,'tier');
  row.append(el('b',tierLabel(tier)),prizeGroups(tier));
  box.append(row);
 }
}

function draw(){
 if(!data)return;
 const district=data.districts[area-1];
 const board=(district||data)[mode];
 const combined=mode==='weekly'&&!area;
 const tiers=district&&mode==='weekly'?weeklyRules(district):board.prizes?.tiers||[];
 const linked=combined||(mode==='players'&&!tiers.length);
 const index=linked?weeklyIndex(district,board):null;
 rewardGuide(board,district,tiers,linked);
 const q=lower($('query').value.trim());
 const rows=board.rows.filter(r=>lower(r.name).includes(q));
 const out=$('results');
 out.replaceChildren();
 $('more').hidden=rows.length<=limit;
 if(!rows.length){
  out.append(el('p',tr(board.rows.length?'Совпадений нет':board.at||board.covered?'Нет участников':
   'В этой категории ещё нет снимка из игры.'),'empty'));
  return;
 }
 const rewards=mode==='clans'&&!area;
 const table=el('table'),head=table.createTHead().insertRow(),body=table.createTBody();
 const showAward=!!area||mode==='players'||rewards||combined;
 const byRank=tiers.filter(t=>t.basis==='rank');
 const byScore=tiers.filter(t=>t.basis==='score').sort((a,b)=>b.min-a.min);
 const keys=['#',mode==='clans'?'Клан':'Игрок','Очки'];
 if(showAward)keys.push(linked?'Приз недели':!byRank.length&&byScore.length?'Награды за очки':'Награда');
 if(rewards)keys.push('В час ≈');
 if(combined)keys.push('Округа');
 for(const k of keys){const h=el('th',tr(k));h.scope='col';head.append(h);}
 for(const r of rows.slice(0,limit)){
  const line=body.insertRow();
  const rank=el('td'),points=el('td',num(r.score));
  if(r.rank<=3){
   line.dataset.podium=r.rank;
   rank.append(el('span',r.rank,'medal'));
  }else rank.textContent=r.rank;
  if(r.change)rank.append(el('small',(r.change>0?'↑':'↓')+Math.abs(r.change),r.change>0?'up':'down'));
  if(r.gain)points.append(el('small',(r.gain>0?'+':'')+num(r.gain),r.gain>0?'up':'down'));
  line.append(rank,el('td',r.name),points);
  if(showAward){
   const placement=linked?index.get(r.name):mode==='weekly'?{district,row:r}:null;
   const matched=placement?awardsAt(placement.rules||tiers,placement.row):awardsAt(tiers,r);
   if(rewards&&!byRank.length)matched.unshift({basis:'rank',min:r.rank,max:r.rank,clan:[{id:'cur_alliance',count:prize(r.rank)}]});
   if(area&&mode==='clans'&&r.rank===1&&data.districts[area-1].gold>0&&!matched.length){
    const hourly=el('td',null,'prize-cell');
    hourly.append(picture({id:'cur_alliance',count:data.districts[area-1].gold}),el('small',tr('в час')));
    line.append(hourly);
   }else line.append(prizeCell(matched,placement));
  }
  if(rewards)line.append(el('td',num(income(r))));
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
$('weekly-prizes').onclick=()=>{
 const q=$('query').value;
 mode='weekly';limit=50;url();summary();
 $('query').value=q;draw();
};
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
$('prize-dialog').onclick=e=>{if(e.target===$('prize-dialog'))e.target.close()};
fetch('reward-catalog.json?v=346',{credentials:'omit'}).then(r=>r.json()).then(items=>{
 catalog={...items,...catalog};
 if(data)draw();
}).catch(()=>{});
translate();load();
})();
