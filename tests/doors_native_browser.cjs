'use strict';
// Run with node tests/doors_native_browser.cjs or ENGINE=firefox node ...
// Only synthetic profiles. No request leaves Playwright.
const assert=require('node:assert/strict');
const path=require('node:path');
const engine=process.env.ENGINE||'chromium';
const current=require('node:fs').readFileSync(path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8').match(/^\/\/ @version\s+([0-9.]+)/m)[1];
const api='https://hk-game-api.hwgame.cloud',game='https://app.hamsterking.games';
const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
const fair='fair_event_nyear_26_surprises',prefix='mf_fairlot_event_nyear_26_surprises_';
function snapshot(id,first='tools_b_easy'){
  const keys=[first,'invest_b_medium','pit_b_hard'];
  return {type:'success',player:{id,nickname:'Fixture',daily_activity_timer:7200000},inventory:{items:[]},
    currencies:[],fair:[{id:fair,fair_slots:keys.map((key,i)=>({id:i+1,shop_lot_id:prefix+key,is_bought:false})).reverse()}]};
}
(async()=>{
  const b=await require('playwright')[engine].launch({headless:true,...engine==='chromium'?{args:['--disable-background-networking','--disable-extensions','--no-first-run'],executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'}:{}});
  try{
    const p=await b.newPage({locale:'ru-RU',serviceWorkers:'block',hasTouch:true,viewport:{width:827,height:486}});
    p.setDefaultTimeout(7500);
    await p.clock.install({time:new Date('2026-12-28T15:00:00Z')});
    const errors=[],writes=[],out=[];
    const via=process.env.HK_TEST_LOADER,served=[];
    let doc=snapshot('123'),count=0,hold=null;
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url()),key=url.pathname;
      if(url.origin===game&&req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body></body>'});
      if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
      const ok=json=>r.fulfill({json,headers});
      if(via&&url.hostname==='hk-api.tk-clan.ru'&&key==='/health')return ok({ok:true,latest_version:current});
      if(via&&((url.hostname==='hk-api.tk-clan.ru'&&key==='/panel.js')||(url.hostname==='tk-clan.ru'&&key==='/baseline/topking/HamsterKingMobile.current.user.js'))){
        if(via==='pages'&&key==='/panel.js')return r.abort();
        served.push(key);
        return r.fulfill({path:path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),contentType:'application/javascript',headers});
      }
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
      localStorage.setItem('hk_mobile_v1',JSON.stringify({navGroup:'today'}));
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.clipText=text}}});
    });
    await p.addScriptTag({path:path.join(__dirname,via?'../hk/loader.js':'../baseline/topking/HamsterKingMobile.current.user.js')});
    await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
    const read=()=>p.evaluate(async url=>{
      await (await fetch(url+'/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json();
    },api);
    await read();
    await p.waitForFunction(()=>typeof window.__HK_MOBILE_RUNTIME__?.open==='function');
    if(via){
      await p.waitForFunction(version=>window.__HK_MOBILE_RUNTIME__?.version===version,current);
      assert.deepEqual(served,[via==='pages'?'/baseline/topking/HamsterKingMobile.current.user.js':'/panel.js']);
      console.log('PASS isolated HK loader',via);
    }
    // Generic boxes with native lot identifiers; no game code or artwork.
    await p.evaluate(({keys,prefix})=>{
      const style=document.createElement('style');
      style.textContent='html,body{margin:0;height:100%;background:#10232b;overflow:hidden}'+
        '#test-scroll{width:100%;height:100%;overflow:auto}#test-scroll main{padding-top:183px;height:1100px}'+
        '.fair-tab{display:flex;justify-content:center;gap:10px}'+
        '.fair-slot{flex:none;position:relative;width:min(156px,30vw);aspect-ratio:1/1;border-radius:10px;background:#1a3b46;box-shadow:inset 0 0 0 2px #4e8290;color:#e3eef1;font:600 16px system-ui;text-align:center}'+
        '.fair-slot:nth-child(2){background:#22405c}.fair-slot:nth-child(3){background:#46273b}'+
        '.fair-slot .name{display:block;padding-top:6%}.price{position:absolute;bottom:0;left:0;right:0;height:18%;background:#103748;display:grid;place-items:center;border-radius:0 0 10px 10px}'+
        '#test-scroll .other{display:none}.fair-slot i{position:absolute;right:7px;bottom:19%;font-size:12px;color:#edc382}';
      document.head.append(style);
      const wrap=document.createElement('div');wrap.id='test-scroll';
      wrap.innerHTML='<main><div class="fair-tab"></div></main>';
      const tab=wrap.querySelector('.fair-tab');
      for(const [i,key] of keys.entries()){
        const n=document.createElement("div");n.className="fair-slot";n.dataset.lotId=prefix+key;
        n.innerHTML='<span class="name">'+["I","II","III"][i]+'</span><i>×1</i><div class="price">'+['10','500','2 000'][i]+'</div>';
        tab.append(n);
      }
      window.buyEvents=0;
      for(const type of ['pointerdown','mousedown','touchstart','touchend','click'])tab.addEventListener(type,()=>window.buyEvents++,true);
      document.body.prepend(wrap);
    },{keys:['tools_b_easy','invest_b_medium','pit_b_hard'],prefix});
    const pins=p.locator('.hk-door-pin'),tip=p.locator('#hk-door-tip');
    const countPins=n=>p.waitForFunction(count=>document.querySelectorAll('.hk-door-pin').length===count,n);
    const getText=async ()=> (await pins.allInnerTexts()).map(s=>s.replace(/\s+/g,' '));
    const align=async()=>{
      await p.waitForFunction(()=>[...document.querySelectorAll('.hk-door-pin')].every(b=>{
        const r=b.getBoundingClientRect();
        return [...document.querySelectorAll('.fair-slot')].some(n=>{
          const f=n.getBoundingClientRect();
          return Math.abs(f.left+f.width/2-r.left-r.width/2)<1&&r.top>f.top&&r.bottom<n.querySelector('.price').getBoundingClientRect().top-2;
        });
      }));
    };
    try{
      await countPins(3);
      await align();
      assert.equal(await p.locator('#hk-window.open').count(),0);
      assert.equal(count,1);
      const labels=await getText();
      assert.match(labels[0],/10 000 инстр/);assert.match(labels[1],/500 000 инв/);assert.match(labels[2],/100 000 жет/);
      assert(labels.every(s=>s.includes('15 заданий')));
      if(process.env.HK_DOOR_SHOTS)await p.screenshot({path:'test-doors.png',clip:{x:140,y:151,width:548,height:220}});
      for(const i of [0,1,2]){
        await pins.nth(i).tap();
        await tip.waitFor();assert.equal(await tip.locator('li').count(),15);
        assert.equal(await tip.locator('details[open]').count(),1);
        assert.equal(await tip.locator('details[data-door-steps]').getAttribute('data-door-steps'),String(i+1));
        assert.match((await tip.textContent()).replace(/\s/g,''),[/10000/,/500000/,/100000/][i]);
        assert((await tip.locator('li').first().boundingBox()).y<(await tip.boundingBox()).y+(await tip.boundingBox()).height);
        if(i===1)if(process.env.HK_DOOR_SHOTS)await p.screenshot({path:'test-open.png'});
        await tip.locator('details:not([data-door-steps]) summary').tap();
        assert.match((await tip.innerText()).replace(/\s/g,''),[/10000/,/500000/,/100000/][i]);
        await tip.locator('button').tap();await tip.waitFor({state:'hidden'});
      }
      assert.equal(await p.evaluate(()=>window.buyEvents),0,'touch/click must never reach card even at capture');
      assert.equal(count,1,'no player call from hints');
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('.hk-door-pin')].map(b=>b.textContent.includes('−'))),[true,true,true]);
      assert.deepEqual(writes,[]);
      console.log('PASS native 3/3 without panel, correct costs, 45 steps, protected tap, no network side effects');
      await p.setViewportSize({width:390,height:844});
      await countPins(3);await align();await p.waitForTimeout(100);
      if(process.env.HK_DOOR_SHOTS)await p.screenshot({path:'test-mobile.png',clip:{x:0,y:156,width:390,height:178}});
      for(const width of [320,390]){
        await p.setViewportSize({width,height:720});
        await p.waitForTimeout(140);await countPins(3);await align();
        assert(await p.locator('.fair-slot .price').evaluateAll(prices=>prices.every(price=>{
          const r=price.getBoundingClientRect();
          return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===price;
        })),'native prices still receive pointer input');
        assert(await pins.evaluateAll(boxes=>boxes.every(b=>b.scrollHeight<=b.clientHeight+1&&
          [...b.children].every(child=>child.scrollWidth<=child.clientWidth+1))),'all costs fit at width '+width);
      }
      await pins.first().click();
      await tip.waitFor();
      await p.keyboard.press('Escape');
      await tip.waitFor({state:'hidden'});
      assert.equal(await p.evaluate(()=>window.buyEvents),0);
      await p.evaluate(()=>{document.querySelector('#test-scroll').scrollTop=70});
      await p.waitForTimeout(80);await align();
      await p.evaluate(()=>{const t=document.querySelector('.fair-tab');t.append(t.firstElementChild)});
      await p.waitForTimeout(120);await align();
      const atRight=await p.evaluate(()=>[...document.querySelectorAll('.hk-door-pin')].sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left).pop().innerText);
      assert.match(atRight,/инстр/);
      await p.evaluate(()=>{document.querySelector('.fair-tab').hidden=true;document.querySelector('.fair-tab').style.display='none'});
      await countPins(0);assert.equal(await p.locator('#hk-door-pins').count(),0);
      await p.evaluate(()=>{const t=document.querySelector('.fair-tab');t.hidden=false;t.style.display='';t.prepend(t.lastElementChild)});
      await countPins(3);
      await p.evaluate(()=>{const m=document.createElement('section');m.className='modal';m.style.cssText='position:fixed;inset:0;z-index:303';document.body.append(m)});
      await countPins(0);
      await p.evaluate(()=>document.querySelector('section.modal').remove());await countPins(3);
      console.log('PASS scroll, resize, reorder, hidden tab, modal suppression and return');
      await pins.first().tap();await tip.waitFor();
      await p.evaluate(prefix=>document.querySelector('.fair-slot').dataset.lotId=prefix+'caps_b_easy',prefix);
      await tip.waitFor({state:'hidden'});
      await p.waitForFunction(()=>document.querySelector('.hk-door-pin')&&[...document.querySelectorAll('.hk-door-pin')].some(b=>b.textContent.includes('Обновить')));
      assert.equal(count,1,'mismatches do not auto-refresh or leak a different layout');
      doc=snapshot('123','caps_b_easy');
      await p.locator('.hk-door-pin',{hasText:'Обновить'}).tap();
      await p.waitForFunction(()=>[...document.querySelectorAll('.hk-door-pin')].some(b=>b.textContent.includes('крыш')));
      assert.equal(count,2,'only one explicit refresh');
      await p.evaluate(()=>{document.querySelector('.fair-slot').dataset.lotId="mf_fairlot_other_caps_b_easy"});
      await countPins(2);
      await p.evaluate(()=>{const t=document.querySelector('.fair-tab');t.append(t.lastElementChild.cloneNode(true))});
      await countPins(1);assert.match((await getText())[0],/инв/);
      await p.evaluate(()=>{const t=document.querySelector('.fair-tab');t.lastElementChild.remove()});
      await countPins(2);
      doc=snapshot('445','invest_a_easy');delete doc.fair;
      await read();await p.waitForFunction(()=>[...document.querySelectorAll('.hk-door-pin')].length===2&&[...document.querySelectorAll('.hk-door-pin')].every(b=>b.textContent.includes('Обновить')));
      doc=snapshot('445','invest_a_easy');doc.player.daily_activity_timer=1000;
      await read();
      await p.waitForFunction(()=>document.querySelector('.hk-door-pin')?.innerText.includes('15'));
      await p.clock.fastForward(1100);
      await p.waitForFunction(()=>[...document.querySelectorAll('.hk-door-pin')].length===2&&[...document.querySelectorAll('.hk-door-pin')].every(b=>b.textContent.includes('Обновить')));
      doc=snapshot('445','invest_a_easy');doc.fair[0].fair_slots[0].is_bought=true;
      await read();await countPins(0);
      doc=snapshot('445','invest_a_easy');await read();await countPins(2);
      await p.evaluate(()=>document.getElementById('test-scroll').remove());
      await countPins(0);assert.equal(await p.locator('#hk-door-pins').count(),0);
      assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
      assert.equal(await p.evaluate(()=>window.buyEvents),0);
      assert(!JSON.stringify(out).includes('event_nyear_26_surprises'));
      console.log('PASS stale account, mismatched and duplicate lots, unrelated fair, single explicit read, expiry, picked door and cleanup');
    }catch(e){
      console.error('probes',JSON.stringify({labels:await getText(),count,errors:errors.slice(0,3),writes,host:await p.locator('#hk-door-pins').count(),modal:await p.locator('#hk-window.open').count()}));
      throw e;
    }
  }finally{await b.close()}
})().catch(err=>{console.error(err);process.exit(1)});
