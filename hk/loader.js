(()=>{
  'use strict';
  const HOST='app.hamsterking.games';
  const CORE_SOURCES=[
    {name:'primary',url:'https://hk-api.tk-clan.ru/panel.js'},
    {name:'pages',url:'https://tk-clan.ru/baseline/topking/HamsterKingMobile.current.user.js'}
  ];
  const LOCK_KEY='__HK_BOOKMARKLET_RUNTIME__';
  const LOADER_REV='loader-20261229-r98-syndicate-ru';
  const PAGES_VERSION='1.18.402';
  const MIN_CORE_VERSION='1.18.242';
  let expectedVersion=MIN_CORE_VERSION,updateVerified=false;
  const EXPECTED_CORE_REV='core-20260921-r27-businesses-runner-canon';
  const ATTEMPTS=[
    {source:0,timeoutMs:3500},
    {source:1,timeoutMs:8000},
    {source:0,timeoutMs:7000},
    {source:1,timeoutMs:15000}
  ];
  const RETRY_DELAYS=[350,900,1800];
  const runtime=window[LOCK_KEY]||{active:false,promise:null,events:[],startedAt:'',revision:LOADER_REV};
  runtime.revision=LOADER_REV;

  function redact(value,limit=1200){return String(value??'').replace(/Bearer\s+[A-Za-z0-9._~-]+/gi,'Bearer [REDACTED]').replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g,'[REDACTED_JWT]').slice(0,limit)}
  function record(type,data={}){let safe={};try{safe=JSON.parse(JSON.stringify(data,(_k,v)=>typeof v==='string'?redact(v):v))}catch{safe={value:redact(data)}}runtime.events.push({at:new Date().toISOString(),type,data:safe});if(runtime.events.length>100)runtime.events.shift()}
  function sleep(ms){return new Promise(resolve=>setTimeout(resolve,ms))}
  function badge(){let el=document.getElementById('tk-hk-loader-badge');if(!el){el=document.createElement('div');el.id='tk-hk-loader-badge';el.style.cssText='position:fixed;right:16px;bottom:20px;z-index:2147483647;max-width:min(360px,calc(100vw - 32px));padding:11px 14px;border-radius:13px;background:#17130d;color:#f4cf75;border:1px solid #b68a35;font:700 13px/1.3 Arial,sans-serif;box-shadow:0 8px 28px #0009;cursor:default';(document.body||document.documentElement).appendChild(el)}return el}
  function setBadge(text,state='loading'){const el=badge();el.textContent=text;el.style.borderColor=state==='ok'?'#3aa978':state==='bad'?'#bd5361':'#b68a35';el.style.color=state==='ok'?'#a7f3cf':state==='bad'?'#ffd0d5':'#f4cf75';return el}
  function report(){const payload={schema:'topking-hk-loader-diagnostic-v3',loaderRevision:LOADER_REV,expectedCoreRevision:EXPECTED_CORE_REV,expectedVersion,updateVerified,coreSources:CORE_SOURCES.map(x=>({name:x.name,url:x.url})),startedAt:runtime.startedAt||new Date().toISOString(),exportedAt:new Date().toISOString(),page:{origin:location.origin,pathname:location.pathname},browser:{userAgent:navigator.userAgent,language:navigator.language,onLine:navigator.onLine},viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio||1},core:{version:window.__HK_MOBILE_VERSION__||'',revision:window.__HK_MOBILE_REVISION__||window.__HK_MOBILE_RUNTIME__?.revision||'',active:!!window.__HK_MOBILE_RUNTIME__?.active},events:runtime.events};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`HK_loader_diagnostic_${new Date().toISOString().replace(/[:.]/g,'-')}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200)}
  function versionAtLeast(actual,required){if(!/^\d+\.\d+\.\d+$/.test(String(actual||''))||!/^\d+\.\d+\.\d+$/.test(String(required||'')))return false;const a=actual.split('.').map(Number),b=required.split('.').map(Number);for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}return true;}
  function coreIsCurrent(){const core=window.__HK_MOBILE_RUNTIME__;return !!(core?.active&&core.revision===EXPECTED_CORE_REV&&versionAtLeast(core.version,expectedVersion))}
  async function checkLatestVersion(){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);
    try{const response=await fetch('https://hk-api.tk-clan.ru/health?t='+Date.now(),{cache:'no-store',credentials:'omit',signal:controller.signal});if(!response.ok)throw new Error('HTTP '+response.status);const data=await response.json();if(!data.ok||!versionAtLeast(data.latest_version,MIN_CORE_VERSION))throw new Error('invalid-latest-version');expectedVersion=data.latest_version;updateVerified=true;record('update-checked',{expectedVersion});}
    catch(error){record('update-check-unavailable',{error:error?.message||error});}
    finally{clearTimeout(timer);}
  }
  function purgeLegacyUi(){
    try{document.getElementById('hk-mobile-root')?.remove()}catch{}
    try{document.getElementById('hk-bootstrap-button')?.remove()}catch{}
    try{
      document.querySelectorAll('button').forEach(button=>{
        const label=String(button.textContent||'').trim();
        const inline=String(button.getAttribute('style')||'');
        if(/^HK(?:…|\.\.\.|!)?$/.test(label)&&inline.includes('position:fixed')&&inline.includes('width:58px')&&inline.includes('height:58px'))button.remove();
      });
    }catch{}
  }
  function resetStaleCore(reason='stale'){
    const core=window.__HK_MOBILE_RUNTIME__;
    record('core-reset',{reason,version:core?.version||'',revision:core?.revision||window.__HK_MOBILE_REVISION__||'',active:!!core?.active});
    try{core?.destroy?.()}catch{}
    try{if(core)core.active=false}catch{}
    purgeLegacyUi();
    try{delete window.__HK_MOBILE_RUNTIME__}catch{window.__HK_MOBILE_RUNTIME__=null}
    try{delete window.__HK_MOBILE_LOADED__}catch{window.__HK_MOBILE_LOADED__=false}
    try{delete window.__HK_MOBILE_VERSION__}catch{window.__HK_MOBILE_VERSION__=''}
    try{delete window.__HK_MOBILE_REVISION__}catch{window.__HK_MOBILE_REVISION__=''}
  }
  function loadOnce(source,timeoutMs,attempt){return new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.charset='utf-8';
    let done=false;
    const finish=(error)=>{
      if(done)return;
      done=true;
      clearTimeout(timer);
      script.onload=null;
      script.onerror=null;
      script.remove();
      error?reject(error):resolve();
    };
    script.async=true;
    script.referrerPolicy='no-referrer';
    script.src=`${source.url}?v=${encodeURIComponent(EXPECTED_CORE_REV)}&loader=${encodeURIComponent(LOADER_REV)}&t=${Date.now()}&a=${attempt}`;
    script.onload=()=>finish();
    script.onerror=()=>finish(new Error('core-load-error'));
    const timer=setTimeout(()=>finish(new Error(`core-load-timeout-${timeoutMs}`)),timeoutMs);
    (document.head||document.documentElement).appendChild(script);
  })}

  async function start(){
    runtime.startedAt=new Date().toISOString();runtime.events=[];record('start',{loaderRevision:LOADER_REV,expectedCoreRevision:EXPECTED_CORE_REV});
    if(location.hostname!==HOST){setBadge('HK · откройте Hamster King','bad');alert('Откройте https://app.hamsterking.games и нажмите закладку HK ещё раз.');return}

    setBadge('HK · проверяю версию…');
    await checkLatestVersion();
    // Prefer the site build only while it is ahead of the API. Retain the API fallback.
    const siteFirst=!versionAtLeast(expectedVersion,PAGES_VERSION);
    const attempts=siteFirst?[ATTEMPTS[1],ATTEMPTS[0],ATTEMPTS[3],ATTEMPTS[2]]:ATTEMPTS;
    if(coreIsCurrent()&&versionAtLeast(window.__HK_MOBILE_RUNTIME__.version,PAGES_VERSION)){
      record('core-current',{version:window.__HK_MOBILE_RUNTIME__.version||'',revision:window.__HK_MOBILE_RUNTIME__.revision||''});
      try{window.__HK_MOBILE_RUNTIME__.open?.()}catch{}
      setBadge(updateVerified?'HK · актуальная версия '+window.__HK_MOBILE_RUNTIME__.version+' уже запущена':'HK · '+window.__HK_MOBILE_RUNTIME__.version+' · проверка обновления недоступна','ok');
      setTimeout(()=>badge().remove(),1600);
      return;
    }

    if(window.__HK_MOBILE_RUNTIME__?.active||window.__HK_MOBILE_LOADED__){
      setBadge('HK · заменяю старую версию…');
      resetStaleCore('revision-mismatch');
      await sleep(80);
    }

    setBadge('HK · загружаю актуальную версию…');
    let lastError=null;
    for(let i=0;i<attempts.length;i++){
      const plan=attempts[i];
      const source=CORE_SOURCES[plan.source];
      const timeoutMs=plan.timeoutMs;
      const started=performance.now();
      record('load-attempt',{attempt:i+1,source:source.name,sourceHost:(()=>{try{return new URL(source.url).host}catch{return''}})(),timeoutMs});
      try{
        await loadOnce(source,timeoutMs,i+1);
        await sleep(180);
        const core=window.__HK_MOBILE_RUNTIME__;
        if(!core?.active)throw new Error('core-loaded-without-active-runtime');
        if(core.revision!==EXPECTED_CORE_REV)throw new Error(`core-revision-mismatch:${core.revision||'missing'}`);
        if(source.name==='pages'&&!versionAtLeast(core.version,PAGES_VERSION))throw new Error('site-core-outdated');
        if(!versionAtLeast(core.version,expectedVersion))throw new Error('core-version-outdated:'+String(core.version||'missing'));
        window.__HK_LOADER_CORE_REVISION__=EXPECTED_CORE_REV;
        window.__HK_LOADER_CORE_SOURCE__=source.name;
        record('load-success',{attempt:i+1,source:source.name,durationMs:Math.round(performance.now()-started),version:core.version||'',revision:core.revision||''});
        try{core.ensure?.()}catch{}
        setBadge(`HK · запущен · ${core.version||''}${i?' · резерв':''}`,'ok');
        setTimeout(()=>badge().remove(),2200);
        return;
      }catch(error){
        lastError=error;
        record('load-error',{attempt:i+1,source:source.name,timeoutMs,durationMs:Math.round(performance.now()-started),error:error?.message||error,version:window.__HK_MOBILE_RUNTIME__?.version||'',revision:window.__HK_MOBILE_RUNTIME__?.revision||'',online:navigator.onLine});
        if(!coreIsCurrent())resetStaleCore('load-retry');
        if(i<attempts.length-1){
          const next=CORE_SOURCES[attempts[i+1].source];
          setBadge(`HK · пробую ${next.name==='pages'?'загрузку с сайта':'сервер HK'}…`);
          await sleep(RETRY_DELAYS[Math.min(i,RETRY_DELAYS.length-1)]);
        }
      }
    }
    const el=setBadge('HK · ошибка загрузки · нажмите для отчёта','bad');el.style.cursor='pointer';el.onclick=report;record('failed',{error:lastError?.message||lastError||'unknown'});
    alert(`Не удалось загрузить актуальный HK (${EXPECTED_CORE_REV}) ни с основного, ни с резервного источника. Нажмите на сообщение HK внизу экрана, чтобы скачать диагностический отчёт.`);
  }

  if(runtime.active&&runtime.promise)return;
  runtime.active=true;window[LOCK_KEY]=runtime;
  runtime.promise=start().finally(()=>{runtime.active=false;runtime.promise=null});
})();
