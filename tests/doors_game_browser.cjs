'use strict';
// Run with Node and Playwright. The game, profile, shop and license endpoints are all fixtures.
const assert=require('node:assert/strict');
const path=require('node:path');
const engine=process.env.ENGINE||'chromium';
const game='https://app.hamsterking.games';
const api='https://hk-game-api.hwgame.cloud';
const prefix='mf_fairlot_event_nyear_26_surprises_';
const keys=['tools_b_easy','nuts_a_medium','invest_b_hard'];
const layout=(lots=keys)=>[{id:'fair_event_nyear_26_surprises',fair_slots:lots.map((key,i)=>({id:i+1,shop_lot_id:prefix+key}))}];
const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
(async()=>{
  const launch=engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'}:{};
  const b=await require('playwright')[engine].launch({headless:true,...launch});
  try{
    const p=await b.newPage({locale:'ru-RU',serviceWorkers:'block',viewport:{width:1027,height:677}});
    p.setDefaultTimeout(9000);
    const errors=[],writes=[],reads=[];
    const doc={type:'success',player:{id:'17',nickname:'Test',daily_activity_timer:3600000},inventory:{items:[]},currencies:[],fair:layout()};
    p.on('pageerror',e=>errors.push(String(e.message).slice(0,100)));
    await p.route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url());
      if(url.origin===game&&req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body></body>'});
      if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
      const ok=json=>r.fulfill({json,headers});
      if(url.origin===api){
        if(url.pathname==='/player/me'){
          reads.push(req.method());
          return ok(req.postData()?{type:'success',fair:doc.fair}:doc);
        }
        if(req.method()!=='GET')writes.push(url.pathname);
        return ok({type:'success',cities:[],history:[]});
      }
      if(url.hostname==='hk-api.tk-clan.ru'){
        if(url.pathname==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
        return ok({ok:true,wait:600});
      }
      return r.abort();
    });
    await p.goto(game+'/app_2208.html');
    await p.evaluate(()=>{
      localStorage.setItem('hk_mobile_v1',JSON.stringify({navGroup:'today',navModule:'doors'}));
      localStorage.setItem('hk-panel-bounds-v1',JSON.stringify({x:704,y:6,w:315,h:665}));
    });
    await p.addScriptTag({path:path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')});
    await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
    const read=(partial=false)=>p.evaluate(async({api,partial})=>{
      const headers={Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'};
      const options=partial?{method:'POST',body:JSON.stringify({arguments:['fair']})}:{};
      await (await fetch(api+'/player/me',{headers,...options})).json();
    },{api,partial});
    await read();
    await p.waitForFunction(()=>typeof window.__HK_MOBILE_RUNTIME__?.open==='function');
    await p.evaluate(()=>window.__HK_MOBILE_RUNTIME__.open());
    await p.waitForFunction(()=>{
      const view=document.querySelector('#hk-panel'),card=view?.querySelector('[data-door-id="1"]');
      return card?.getBoundingClientRect().bottom<=view?.getBoundingClientRect().bottom;
    });
    await p.locator('#hk-panel .hk-close').first().click();
    await p.setViewportSize({width:320,height:680});
    // Native controls are intentionally in a different order than the profile response.
    await p.evaluate(ids=>{
      const tab=document.createElement('section');
      tab.className='fair-tab';
      const grid=document.createElement('div');
      grid.className='fair-tab__grid';
      grid.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:8px';
      window.purchases=0;
      for(const id of ids){
        const lot=document.createElement('div');
        lot.className='fair-slot';lot.setAttribute('role','button');
        lot.dataset.lotId=id;lot.style.height='90px';
        lot.onclick=()=>window.purchases++;
        grid.append(lot);
      }
      tab.append(grid);document.body.prepend(tab);
    },[keys[2],keys[0],keys[1]].map(k=>prefix+k));
    const cards=p.locator('.hk-door-strip [data-hk-door]'),sheet=p.locator('#hk-door-tasks');
    await cards.first().waitFor();
    assert.deepEqual(await cards.evaluateAll(els=>els.map(e=>e.dataset.hkDoor)),['3','1','2']);
    const positions=await p.evaluate(()=>[...document.querySelectorAll('.fair-slot')].map((e,i)=>{
      const a=e.getBoundingClientRect(),b=document.querySelectorAll('[data-hk-door]')[i].getBoundingClientRect();
      return Math.abs(a.x-b.x)<1&&Math.abs(a.width-b.width)<1&&a.bottom<b.y;
    }));
    assert(positions.every(Boolean));
    for(const [i,n] of [2300,25,650].entries()){
      const card=cards.nth(i);
      assert((await card.innerText()).replace(/\s/g,'').includes(String(n)));
      await card.click();
      await sheet.waitFor();
      assert.equal(await sheet.locator('li').count(),15);
      assert.equal(await sheet.getAttribute('data-door'),['3','1','2'][i]);
      if(!i)await p.keyboard.press('Escape');
      else await sheet.locator('button').click();
      await sheet.waitFor({state:'detached'});
    }
    assert.equal(await p.evaluate(()=>window.purchases),0);
    assert.deepEqual(reads,['GET']);
    await p.locator('.fair-slot').nth(1).evaluate((el,id)=>el.dataset.lotId=id,prefix+'caps_b_easy');
    await p.locator('[data-hk-doors-read]').waitFor();
    doc.fair=layout(['caps_b_easy',...keys.slice(1)]);
    await read(true);
    await cards.nth(1).waitFor();
    assert.match((await cards.nth(1).innerText()).replace(/\s/g,''),/250010/);
    await cards.first().click();
    await sheet.waitFor();
    await p.locator('.fair-tab').evaluate(e=>e.remove());
    await sheet.waitFor({state:'detached'});
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    console.log('PASS',engine,'small window, minimized HK, slot matching, 45 steps, late fair update, cleanup, no purchases');
  }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)});
