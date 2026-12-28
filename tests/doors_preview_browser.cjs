'use strict';
// Run with node tests/doors_preview_browser.cjs or ENGINE=firefox node ...
// Only synthetic profiles. No request leaves Playwright.
const assert=require('node:assert/strict');
const path=require('node:path');
const engine=process.env.ENGINE||'chromium';
const api='https://hk-game-api.hwgame.cloud',game='https://app.hamsterking.games';
const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
const fair='fair_event_nyear_26_surprises',prefix='mf_fairlot_event_nyear_26_surprises_';
function snapshot(id,first='tools_b_easy'){
  const keys=[first,'invest_b_medium','pit_b_hard'];
  return {type:'success',player:{id,nickname:'Fixture',daily_activity_timer:7200000},inventory:{items:[]},
    currencies:[],fair:[{id:fair,fair_slots:keys.map((key,i)=>({id:i+1,shop_lot_id:prefix+key,is_bought:false})).reverse()}]};
}
(async()=>{
  const b=await require('playwright')[engine].launch({headless:true,...engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'}:{}});
  try{
    const p=await b.newPage({locale:'ru-RU',serviceWorkers:'block',viewport:{width:390,height:844}});
    p.setDefaultTimeout(7500);
    await p.clock.install({time:new Date('2026-12-28T15:00:00Z')});
    const errors=[],writes=[],out=[];
    let doc=snapshot('123'),count=0,hold=null;
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url()),key=url.pathname;
      if(url.origin===game&&req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body></body>'});
      if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
      const ok=json=>r.fulfill({json,headers});
      if(url.origin===api){
        if(key==='/player/me'){
          count++;
          if(hold){const call=hold;hold=null;call(ok);return}
          return ok(doc);
        }
        if(req.method()!=='GET')writes.push(key);
        return ok({type:'success',cities:[],history:[]});
      }
      if(url.hostname==='hk-api.tk-clan.ru'){
        out.push(req.postData());
        if(key==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
        return ok({ok:true,wait:600});
      }
      return r.abort();
    });
    await p.goto(game+'/app_2208.html');
    await p.evaluate(()=>{
      localStorage.setItem('hk_mobile_v1',JSON.stringify({navGroup:'today',navModule:'doors'}));
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.clipText=text}}});
    });
    await p.addScriptTag({path:path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')});
    await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
    const read=()=>p.evaluate(async url=>{
      await (await fetch(url+'/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json();
    },api);
    await read();
    await p.waitForFunction(()=>typeof window.__HK_MOBILE_RUNTIME__?.open==='function');
    await p.evaluate(()=>window.__HK_MOBILE_RUNTIME__.open());
    const host=p.locator('#hk-doors'),first=host.locator('[data-door-total]').first();
    await first.waitFor();
    assert.equal(await host.locator('[data-door-id]').count(),3);
    await host.locator('[data-door-steps="1"] summary').click();
    assert.equal(await host.locator('[data-door-steps="1"] li').count(),15);
    assert.match(await host.locator('[data-door-steps="1"] ol').innerText(),/\?/);
    await host.locator('[data-doors-copy]').click();
    const text=await p.evaluate(()=>window.clipText);
    assert(text.includes('Правая дверь')&&!/Fixture|qst_|mf_fairlot|Bearer/.test(text));
    assert.equal(count,1);
    // Keep an older read in flight. Its late completion cannot replace newer doors.
    let old;
    const pending=new Promise(resolve=>{hold=resolve});
    const stale=read();
    old=await pending;
    doc=snapshot('123','caps_b_easy');
    await read();
    await p.waitForFunction(()=>document.querySelector('[data-door-total]')?.innerText.includes('Крышки'));
    await p.waitForFunction(()=>!document.querySelector('[data-door-total]')?.innerText.includes('Инструменты'));
    await old(snapshot('123'));await stale;
    await p.waitForTimeout(140);
    assert.equal(await host.locator('details[open]').count(),0);
    assert.match((await first.innerText()).replace(/\s/g,''),/250010/);
    await host.locator('[data-door-steps="1"] summary').click();
    const handle=await host.locator('[data-door-steps="1"]').elementHandle();
    await read();await p.waitForTimeout(120);
    assert(await handle.evaluate(e=>e.isConnected&&e.open),'identical reads should preserve the expanded task list');
    doc=snapshot('123','caps_b_easy');doc.fair[0].fair_slots[0].is_bought=true;
    const before=count;
    await host.locator('[data-doors-refresh]').click();
    await host.locator('.hk-door-chosen').waitFor();
    assert.equal(count,before+1);
    doc=snapshot('445','invest_a_easy');
    await read();
    await p.waitForFunction(()=>document.querySelector('[data-door-total]')?.innerText.includes('Инвест'));
    assert.equal(await host.locator('details[open],.hk-door-chosen').count(),0);
    assert(!JSON.stringify(out).includes('event_nyear_26_surprises'));
    assert(!/event_nyear_26_surprises/.test(await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))));
    doc.player.daily_activity_timer=600;
    await read();await p.waitForTimeout(100);
    await p.clock.fastForward(800);
    await first.waitFor({state:'detached'});
    assert(await host.locator('[data-doors-copy]').isDisabled());
    assert.match(await host.innerText(),/устарели/);
    assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
    console.log('PASS',engine,'read-only preview, no extra requests, late response, detail stability, refresh, account switch, daily reset');
  }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)});
