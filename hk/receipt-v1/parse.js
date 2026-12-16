'use strict';
// Evaluate the visible fields only. An OCR result is not proof of settlement.
function hkReadReceipt(raw,tail,now=Date.now()){
 const text=raw.normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[ \t]+/g,' ').replace(/ *\n+ */g,'\n').trim();
 if(!/перевод|операци|платеж|транзакц/.test(text))return 'receipt';
 if(/не\s*(?:был[ао]?\s*)?(?:успеш|выполн|провед|исполн|соверш|заверш|отправ|зачисл|осуществ)|отмен|отклон|ошиб|неудач|возврат|возвращ|обработк|ожида|отказ|приостанов|аннулир|запланир|черновик|отложен|не прош|в процессе|будет выполн|не удалось/.test(text))return 'failed';
 if(!/(?:^|[\s:])(успешно|исполнен[ао]?|выполнен[ао]?|завершен[ао]?|проведен[ао]?|зачислен[ао]?)(?=$|[\s.!,])/m.test(text))return 'status';
 const lines=text.split('\n');
 const destinations=new Set();
 for(let i=0;i<lines.length;i++){
  const m=lines[i].match(/(?:карты? получателя|карта получателя|получатель|номер карты зачисления|карта зачисления|куда|на карту|по номеру карты)(.*)$/);
  if(!m)continue;
  const to=m[1].replace(/^\s*[:—-]?\s*/,'')||lines[i+1]||'';
  if(/отправител|списани|телефон|с карты|банк|счет/.test(to))continue;
  const card=to.match(/(?:^|[^\d])(?:[*•●·хx#_\-]{1,14}\s*|(?:\d{4}\s*){3}|(?:^|^[:— -]+)\s*)(\d{4})(?!\d)\s*$/);
  if(card)destinations.add(card[1]);
 }
 if(!/^\d{4}$/.test(tail)||destinations.size!==1||!destinations.has(tail))return 'card';
 let positive=false;
 for(let i=0;i<lines.length;i++){
  const m=lines[i].match(/^(?:сумма(?: (?:перевода|платежа|операции|зачисления))?|итого)\s*:?\s*(.*)$/);
  if(!m&&/комисси|остаток|баланс|кэшбэк|бонус/.test(lines[i-1]||''))continue;
  const amount=m?(m[1]||lines[i+1]||''):lines[i];
  const value=amount.match(/^[-−]?\s*(\d{1,3}(?: \d{3})*|\d+)(?:[.,](\d\d))?\s*(?:₽|р(?:уб(?:лей|ля|ль)?)?\.?|rub|p)?$/i);
  if(!value||(!m&&!/[₽рp]|руб|rub/i.test(amount)))continue;
  const cents=Number(value[1].replace(/ /g,''))*100+Number(value[2]||0);
  if(!Number.isSafeInteger(cents)||cents<=0){if(m)return 'amount';continue}
  positive=true;

 }
 if(!positive)return 'amount';
 const months=['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
 const dates=text.replace(/(\d{1,2}) ([а-я]+) (20\d\d)/g,(a,d,m,y)=>months.includes(m)?d+'.'+(months.indexOf(m)+1)+'.'+y:a);
 const dated=dates.split('\n').find(line=>/дата|время/.test(line)&&/\d[./-]\d/.test(line))||dates;
 const match=dated.match(/(?:^|[^\d])(\d{1,2})[./-](\d{1,2})[./-](20\d\d)(?!\d)/);
 if(!match)return 'date';
 const [,d,m,y]=match.map(Number),date=Date.UTC(y,m-1,d),today=new Date(now);
 const age=(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())-date)/86400000;
 if(new Date(date).getUTCDate()!==d||m<1||m>12||age<0||age>=30)return 'date';
 return 'ok';
}
