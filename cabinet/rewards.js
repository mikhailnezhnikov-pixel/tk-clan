/* Reward queue: cabinet authentication, no polling or game requests. */
(() => {
  'use strict';
  const $=id=>document.getElementById(id), labels={waiting:'В очереди',received:'Получено',refused:'Отказ'};
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let data=null,dirty=false,busy=false,loadFailed=false,baseline=new Map(),filter='all';
  const nav=document.querySelector('[data-cab-group="main"]');if(!nav)return;
  const tab=document.createElement('button');tab.type='button';tab.className='cab-tab';tab.dataset.cabTab='rewards';tab.textContent='Награды КЛ';nav.append(tab);
  const panel=document.createElement('section');panel.className='cab-panel';panel.dataset.cabPanel='rewards';panel.hidden=true;
  panel.innerHTML='<article class="panel rq-box"><h2>Очередь наград клана</h2><p class="muted">Альянс — Золото · шары генералов Гуру. Порядок задаёт КЛ; отметка 👑 — приоритет.</p><p id="rq-counts"></p><p id="rq-topic" class="muted"></p><button id="rq-publish" type="button">Опубликовать в Telegram</button><div class="rq-actions"><select id="rq-filter" aria-label="Показать участников"><option value="all">Все участники</option><option value="waiting">В очереди</option><option value="received">Получено</option><option value="refused">Отказ</option></select><button id="rq-refresh" type="button">Обновить</button><button id="rq-add" type="button" hidden>Добавить участника</button><button id="rq-save" type="button" hidden>Сохранить изменения</button></div><p id="rq-message" role="status"></p><div id="rq-rows"></div><details id="rq-publication"><summary>Предпросмотр и публикация в Telegram</summary><div id="rq-targets" class="rq-actions" hidden><label>Группа <select id="rq-kind"></select></label><label>ID темы <input id="rq-thread" type="number" min="1" max="2147483647" inputmode="numeric"></label></div><p class="muted">Укажите ID нужной темы (последнее число в ссылке на тему). Группа выбирается из уже настроенных направлений бота. Сначала сохраните изменения.</p><textarea id="rq-preview" readonly aria-label="Текст публикации"></textarea><div class="rq-actions"><button id="rq-copy" type="button">Скопировать</button></div></details></article>';
  $('dashboard').append(panel);
  const style=document.createElement('style');style.textContent='.rq-box{padding:clamp(14px,3vw,28px)}.rq-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:12px 0}.rq-actions label{display:grid;gap:5px}.rq-box button,.rq-box select,.rq-box input{font:inherit;padding:9px;border:1px solid #715d35;border-radius:9px;background:#191a20;color:#f2e4c4;box-sizing:border-box;max-width:100%}.rq-row{display:grid;grid-template-columns:32px minmax(100px,1fr) 85px 130px 155px 120px;gap:8px;align-items:center;padding:10px 0;border-bottom:1px solid #ffffff18}.rq-row.received{opacity:.7}.rq-row.refused{opacity:.55}.rq-order{display:grid;gap:4px}.rq-priority{font-size:12px;display:flex;align-items:center;gap:5px}.rq-score-note{display:block;font-size:10px;color:#b6b1a6}.rq-row input[type=checkbox]{width:19px;height:19px}.rq-box textarea{width:100%;min-height:330px;resize:vertical;padding:12px;color:#f3e5c7;background:#111218;border:1px solid #715d35;border-radius:9px;box-sizing:border-box;font:14px/1.6 sans-serif}.rq-box button:disabled{opacity:.45}.rq-box details{margin-top:20px}.rq-box summary{cursor:pointer;font-weight:700}.rq-bad{color:#ff9a9a}@media(max-width:700px){.rq-row{grid-template-columns:28px minmax(80px,1fr) 80px}.rq-row .rq-status{grid-column:2}.rq-row .rq-priority{grid-column:3}.rq-order{grid-column:2/4}.rq-row button{min-height:40px}}';document.head.append(style);
  const request=(path,options)=>window.hkRewardQueueRequest(path,options);
  function message(text,bad=false){$('rq-message').textContent=text;$('rq-message').classList.toggle('rq-bad',bad);}
  function controls(){
    $('rq-save').hidden=!data?.can_manage;$('rq-add').hidden=true;$('rq-publish').hidden=false;
    $('rq-targets').hidden=!data?.can_manage;
    $('rq-save').disabled=busy||!dirty;
    $('rq-add').disabled=busy;
    $('rq-refresh').disabled=busy;
    $('rq-refresh').textContent=loadFailed?'Повторить загрузку':'Обновить';
    $('rq-publish').disabled=busy||loadFailed||dirty||!data?.can_manage||!data?.target.kind||!data?.target.thread_id||!!data?.published;
    $('rq-publish').textContent=data?.published?'Эта версия уже опубликована':'Опубликовать в Telegram';
    $('rq-kind').disabled=busy;$('rq-thread').disabled=busy;
  }
  function changed(){dirty=true;controls();message('Есть несохранённые изменения. Предпросмотр обновится после сохранения.');}
  function sortRewardRows(rows,previousIds){
    const present=new Set(rows.map(row=>row.id));
    const previous=new Map(previousIds.filter(id=>present.has(id)).map((id,index)=>[id,index]));
    const sorted=rows.map((row,index)=>({row:{...row},index})).sort((a,b)=>{
      const left=Number.isInteger(a.row.score)?a.row.score:-1,right=Number.isInteger(b.row.score)?b.row.score:-1;
      return right-left||((previous.get(a.row.id)??previous.size+a.index)-(previous.get(b.row.id)??previous.size+b.index));
    }).map(item=>item.row);
    let rank=0;
    for(const row of sorted){row.new=!previous.has(row.id);row.move=row.new?0:previous.get(row.id)-rank++;}
    return sorted;
  }
  function renderRow(r,i,editable){
    const disabled=editable?'':'disabled',source=r.score_source==='statistics';
    return '<div class="rq-row '+r.status+'" data-id="'+escape(r.id)+'"><b>'+(i+1)+'<small class="rq-score-note">'+(r.new?'🆕':r.move?(r.move>0?'⬆️':'⬇️')+Math.abs(r.move):'')+'</small></b>'+
      '<input data-field="name" aria-label="Участник" maxlength="100" value="'+escape(r.name)+'" '+(source?'readonly':disabled)+'>'+
      '<div><input aria-label="Очки из статистики" type="text" readonly value="'+(Number.isInteger(r.score)?r.score:'—')+'"><small class="rq-score-note">'+(source?'Из статистики':'Не сопоставлен')+'</small></div>'+
      '<select class="rq-status" data-field="status" aria-label="Статус" '+disabled+'>'+Object.entries(labels).map(([k,v])=>'<option value="'+k+'" '+(r.status===k?'selected':'')+'>'+v+'</option>').join('')+'</select>'+
      '<label class="rq-priority" title="Участница клана с приоритетом получения награды"><input data-field="priority" type="checkbox" '+(r.priority?'checked':'')+' '+disabled+' aria-label="Приоритет: девочки клана">Приоритет: девочки</label>'+
      '<div class="rq-order"><button type="button" data-move="-1" '+(!editable||i===0?'disabled':'')+'>↑ Поднять</button><button type="button" data-move="1" '+(!editable||i===data.rows.length-1?'disabled':'')+'>↓ Опустить</button></div></div>';
  }
  function render(){
    const rows=data.rows,editable=data.can_manage&&!busy,unmatched=rows.filter(r=>r.score_source!=='statistics').length;
    $('rq-counts').textContent='Игроков по статистике: '+(data.roster_count??'—')+' · В очереди: '+rows.filter(r=>r.status==='waiting').length+' · Получено: '+rows.filter(r=>r.status==='received').length+' · Отказ: '+rows.filter(r=>r.status==='refused').length+(unmatched?' · Не сопоставлено: '+unmatched:'');
    $('rq-topic').textContent='Telegram: тема '+(data.target.thread_id||'не выбрана')+'. '+(data.can_manage?'Порядок меняется кнопками «Поднять / Опустить».':'Редактирование и публикация доступны КЛ и участникам с полным доступом.')+(data.statistics_at?' Статистика от '+new Date(data.statistics_at*1000).toLocaleString('ru-RU')+'.':'');
    $('rq-rows').innerHTML=rows.map((r,i)=>filter!=='all'&&r.status!==filter?'':renderRow(r,i,editable)).join('');
    const archived=data.archived_rows||[];
    if(archived.length)$('rq-rows').innerHTML+='<details><summary>Архив / не сопоставлены: '+archived.length+' · не входят в очередь и публикацию</summary>'+archived.map(r=>'<p>'+escape(r.name)+' — '+escape(labels[r.status]||r.status)+' · '+escape(r.archive_reason==='duplicate'?'Повторная запись':'Нет подтверждённого соответствия текущей статистике')+'</p>').join('')+'</details>';
    $('rq-kind').innerHTML='<option value="">Выберите группу</option>'+data.targets.map(t=>'<option value="'+escape(t.kind)+'" '+(data.target.kind===t.kind?'selected':'')+'>'+escape(({clan_shop:'Группа клана',clan_activity:'Группа активности',application:'Группа заявок',feedback:'Группа обратной связи'})[t.kind]||t.kind)+' ('+escape(t.chat_id)+')</option>').join('');
    $('rq-thread').value=data.target.thread_id||'';$('rq-preview').value=data.preview;controls();
  }
  function accept(result){loadFailed=false;data=result;dirty=!!result.needs_save;let rank=0;baseline=new Map(data.rows.filter(r=>!r.new).map(r=>[r.id,rank+++(r.move||0)]));render();}
  // Only retry a read. A failed response to a publication can still mean it was sent.
  async function loadQueue(){
    for(let attempt=0;attempt<2;attempt++){
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),12000);
      try{
        const result=await request('/rewards',{signal:controller.signal});
        if(!Array.isArray(result?.rows)||!result.target||!Array.isArray(result.targets)){
          throw new Error('Сервер вернул неполные данные очереди.');
        }
        return result;
      }catch(error){
        const temporary=error instanceof TypeError||error.name==='AbortError'||[502,503,504].includes(error.status);
        if(attempt||!temporary||navigator.onLine===false)throw error;
      }finally{clearTimeout(timer);}
      message('Сервер не ответил. Повторяю загрузку…');
      await new Promise(resolve=>setTimeout(resolve,1000));
    }
  }
  function loadError(error){
    if(error.status===401)return 'Сессия истекла. Войдите в кабинет заново.';
    if(error.status===403)return 'Нет доступа к очереди наград.';
    if(error.status===429)return 'Слишком много запросов. Повторите загрузку через минуту.';
    if(error.status)return 'Ошибка сервера HTTP '+error.status+'.';
    if(navigator.onLine===false)return 'Нет подключения к интернету.';
    if(error.name==='AbortError')return 'Сервер не ответил вовремя.';
    if(error instanceof TypeError)return 'Не удалось получить ответ от сервера наград.';
    return error.message;
  }
  async function open(refresh=false){
    if(busy||(data&&!refresh))return;
    const sortByScore=refresh&&!!data&&!loadFailed;
    busy=true;
    if(data)render();else controls();
    message('Загружаю очередь…');
    try{
      const result=await loadQueue();
      if(sortByScore&&result.can_manage){
        if(!Array.isArray(result.order_baseline))throw new Error('Для сортировки требуется обновление серверной части. Очередь не изменена.');
        result.rows=sortRewardRows(result.rows,result.order_baseline);result.needs_save=true;
      }
      accept(result);message(sortByScore&&data.can_manage?'Очередь отсортирована по очкам с учётом новичков. Стрелки — относительно сохранённого порядка, без влияния новых игроков. Сохраните изменения.':data.needs_save&&data.can_manage?'Очки и состав обновлены из статистики. Сохраните очередь перед публикацией.':'');
    }catch(error){
      loadFailed=true;
      message(loadError(error)+(data?' На экране осталась предыдущая версия очереди.':''),true);
    }finally{
      busy=false;
      if(data)render();else controls();
    }
  }
  $('rq-filter').onchange=()=>{filter=$('rq-filter').value;if(data)render();};
  $('rq-rows').onchange=event=>{const input=event.target,field=input.dataset.field,row=data?.rows.find(r=>r.id===input.closest('[data-id]')?.dataset.id);if(!row||!data.can_manage||busy)return;row[field]=field==='priority'?input.checked:field==='score'?Number(input.value):input.value;changed();};
  $('rq-rows').onclick=event=>{const button=event.target.closest('[data-move]');if(!button||!data?.can_manage||busy)return;const i=data.rows.findIndex(r=>r.id===button.closest('[data-id]').dataset.id),j=i+Number(button.dataset.move);if(j<0||j>=data.rows.length)return;[data.rows[i],data.rows[j]]=[data.rows[j],data.rows[i]];let rank=0;for(const row of data.rows)if(!row.new){row.move=(baseline.get(row.id)??rank)-rank;rank++;}changed();render();};
  $('rq-add').onclick=()=>{if(!data?.can_manage||busy)return;data.rows.push({id:'new_'+Date.now().toString(36),name:'Новый участник',score:0,status:'waiting',priority:false,new:true,move:0});changed();filter='all';$('rq-filter').value='all';render();};
  $('rq-kind').onchange=()=>{if(data){data.target.kind=$('rq-kind').value;data.target.thread_id=null;const target=data.targets.find(t=>t.kind===data.target.kind);if(target?.thread_id)data.target.thread_id=target.thread_id;$('rq-thread').value=data.target.thread_id||'';changed();}};
  $('rq-thread').onchange=()=>{if(data){data.target.thread_id=$('rq-thread').value?Number($('rq-thread').value):null;changed();}};
  $('rq-save').onclick=async()=>{if(!data?.can_manage||busy)return;busy=true;render();try{accept(await request('/rewards/save',{method:'POST',body:JSON.stringify({revision:data.revision,rows:data.rows,target:data.target})}));message('Сохранено. Проверьте текст перед публикацией.');}catch(e){message(e.code==='revision_conflict'?'Другой управляющий уже изменил очередь. Скопируйте правки и обновите список.':'Не сохранено: '+e.message,true);}finally{busy=false;render();}};
  $('rq-refresh').onclick=()=>{if(dirty&&!confirm(loadFailed?'Загрузить очередь заново и отменить правки?':'Отменить несохранённые изменения, обновить очки и отсортировать очередь?'))return;void open(true);};
  $('rq-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('rq-preview').value);message('Текст скопирован.');}catch(_){$('rq-preview').focus();$('rq-preview').select();message('Выделен текст для копирования.');}};
  $('rq-publish').onclick=async()=>{if(!data?.can_manage||busy||loadFailed||dirty||!data.target.thread_id)return;const target=data.targets.find(t=>t.kind===data.target.kind);if(!target||!confirm('Отправить очередь в группу '+target.chat_id+', тему '+data.target.thread_id+'?'))return;busy=true;render();try{await request('/rewards/publish',{method:'POST',body:JSON.stringify({revision:data.revision,expected_text:data.preview})});data.published=true;message('Очередь опубликована.');}catch(e){message('Публикация не подтверждена: '+e.message+'. Проверьте Telegram перед повторной отправкой.',true);}finally{busy=false;render();}};
  document.addEventListener('click',event=>{if(event.target.closest('[data-cab-tab="rewards"]'))void open();});
  window.hkRewardQueue={open};
  if(new URL(location.href).searchParams.get('tab')==='rewards'){
    document.querySelectorAll('[data-cab-panel]').forEach(node=>node.hidden=node!==panel);
    document.querySelectorAll('[data-cab-tab]').forEach(node=>node.classList.toggle('active',node===tab));
    if(!$('dashboard').classList.contains('hidden'))void open();
  }
})();
