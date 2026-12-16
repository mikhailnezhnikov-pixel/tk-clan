'use strict';
const params=new URLSearchParams(location.hash.slice(1)),tail=params.get('tail'),session=params.get('session');
const game='https://app.hamsterking.games';
const en=params.get('lang')==='en',t=(ru,eng)=>en?eng:ru;
document.documentElement.lang=en?'en':'ru';
const messages={
 idle:t('Скриншот чека с датой, суммой, статусом и картой получателя. Обработка на устройстве.','Include date, amount, status and destination card. Processed on this device.'),
 busy:t('Читаю чек… При первом запуске загрузится модуль (8 МБ).','Reading receipt… The first use downloads an 8 MB module.'),
 receipt:t('Не вижу перевод. Выберите полный скриншот чека.','No transfer found. Select a full receipt screenshot.'),
 failed:t('Перевод не завершён или отменён. Проверьте статус в банке.','Transfer not completed or reversed. Check with your bank.'),
 status:t('Не вижу статуса успешного перевода. Нужен чек со статусом.','Missing completed transfer status. Include the status.'),
 card:t('Не вижу карту получателя •••• '+tail+'. Проверьте реквизиты и снимок.','Destination •••• '+tail+' not found. Check the recipient and screenshot.'),
 amount:t('Не вижу сумму перевода.','Could not read the transferred amount.'),
 date:t('Нужна читаемая дата за последние 30 дней.','Include a legible date within the last 30 days.'),
 file:t('Выберите PNG, JPG или WebP до 12 МБ.','Choose PNG, JPG or WebP up to 12 MB.'),
 error:t('Не удалось прочитать чек. Проверьте сеть и попробуйте ещё раз.','Unable to read receipt. Check the connection and retry.'),
 ok:t('Реквизиты распознаны.','Receipt details recognized.')
};
const input=document.querySelector('input'),statusBox=document.querySelector('#status'),label=document.querySelector('#choose');
function display(code){
 document.body.dataset.state=['idle','busy','ok'].includes(code)?code:'error';
 statusBox.textContent=messages[code];
 label.textContent=code==='idle'?t('Выбрать скриншот чека','Choose receipt screenshot'):t('Выбрать другой чек','Choose another receipt');
 input.disabled=code==='busy';
}
function report(state,hash=''){parent.postMessage({type:'hk.receipt.v1',session,state,hash},game)}
async function prepare(file){
 const img=await createImageBitmap(file);
 try{

  const w=img.width,h=img.height;
  if(!w||!h||w*h>26000000)throw Error();
  const k=Math.min(2,1200/w,3200/h),canvas=document.createElement('canvas');
  canvas.width=Math.round(w*k);canvas.height=Math.round(h*k);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
  const p=pixels.data;let sum=0;
  for(let i=0;i<p.length;i+=4){p[i]=.299*p[i]+.587*p[i+1]+.114*p[i+2];sum+=p[i]}
  const dark=sum<p.length*32;
  for(let i=0;i<p.length;i+=4)p[i+2]=p[i+1]=p[i]=((dark?255-p[i]:p[i])-128)*1.25+128;
  ctx.putImageData(pixels,0,0);
  const png=await new Promise(r=>canvas.toBlob(r));
  canvas.width=canvas.height=0;
  return png.arrayBuffer();
 }finally{img.close()}
}
async function recognize(file){
 const bytes=await prepare(file);
 const worker=new Worker('ocr.js');let timeout;
 try{
  const result=await new Promise((resolve,reject)=>{
   timeout=setTimeout(reject,60000);
   worker.onmessage=e=>e.data===null?reject():resolve(e.data);
   worker.onerror=reject;
   worker.postMessage(bytes,[bytes]);
  });
  return hkReadReceipt(result,tail);
 }finally{clearTimeout(timeout);worker.terminate()}
}
input.onchange=async()=>{
 const file=input.files[0];if(!file)return;
 input.value='';report('reset');display('busy');
 if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>12*1024*1024){display('file');return}
 try{
  const code=await recognize(file);
  if(code==='ok'){
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
   report('ok',hash);
  }
  display(code);
 }catch{display('error')}
};
display('idle');report('ready');
