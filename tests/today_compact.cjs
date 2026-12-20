'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
  const p=await b.newPage({locale:'ru-RU',isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  const game='https://app.hamsterking.games',api='https://hk-game-api.hwgame.cloud',errors=[],mutations=[];
  const profile={type:'success',player:{id:123,nickname:"Fixture"},
    pit_generals:{is_finish:true,preset_id:'test',level:0},pit2:{level:100,min_pit_level:100,is_finish:true,health:1},pit:{is_finish:true,level:10},pit_pve:{is_finish:true,level:15},
    currencies:['cur_pit_pass','cur_pit_2_pass','cur_pit_3_pass'].map(currency_id=>({currency_id,quantity:25,max_value:25})),inventory:{items:[]}};
  const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  p.on('pageerror',e=>errors.push(e.message.slice(0,200)));
  p.setDefaultTimeout(16000);
  await p.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url()),route=u.pathname;
    if(u.origin===game&&req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><body></body>'});
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    const ok=json=>r.fulfill({json,headers});
    if(route==='/player/me')return ok(profile);
    if(route==='/battle_presets/view')return ok({pit_generals_presets:[{id:'test',meta:{power:50000}}]});
    if(route==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
    if(u.hostname==='hk-api.tk-clan.ru')return ok({ok:true,wait:600});
    if(u.origin===api){
      if(req.method()==='POST'&&/\/(battle|buy|start|finish|respawn|claim|search)$/.test(route))mutations.push(route);
      return ok({type:'success',lots:[],cities:[],bosses:[],history:[]});
    }
    return r.fulfill({status:403,headers,json:{error:'test-only'}});
  });
  await p.goto(game+'/app_2189.html');
  await p.addScriptTag({path:process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')});
  await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
  await p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()});
  await p.waitForTimeout(1400);
  const click=selector=>p.locator(selector).evaluate(el=>el.click());
  const combat='[data-today-section=combat]',pits='[data-today-section=combat-pits]',panel='[data-daily-combat-panel=pits]';
  await p.evaluate(()=>document.querySelector('#hk-panel').classList.add('open'));
  await click('[data-module=daily]');
  await p.waitForFunction(()=>document.querySelector('[data-daily-combat-read=pits]')?.textContent.includes('Обновить'));
  const ready=()=>p.waitForFunction(()=>!document.querySelector('[data-daily-combat-all]')?.disabled&&document.querySelector('[data-daily-combat-all]'));
  await ready();
  const assertCompact=async()=>{
    assert.equal(await p.locator('#hk-rumors-today-summary,.hk-rumor-summary-routes').count(),0);
    assert.equal(await p.locator('[data-daily-action=rumors]').count(),1);
    assert.equal(await p.locator('[data-daily-action=claimClanRumors]').count(),1);
    assert.equal(await p.locator('.hk-today-combat').count(),5);
    assert.equal(await p.locator('.hk-today-combat[open],details[data-today-section=combat][open]').count(),0);
    assert.ok(await p.locator(combat).evaluate(el=>el.offsetHeight<=56&&el.offsetHeight>0));
  };
  await assertCompact();
  const capture=async(name)=>{
    if(!process.env.HK_TODAY_PREVIEW)return;
    await p.locator('#hk-daily-editor').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await p.waitForTimeout(180);
    await p.locator(name==='today'?'[data-content=daily]':'[data-today-section=combat]').screenshot({path:name+'.png'});
  };
  await capture('today');
  await click(combat+'>summary');
  for(const width of [320,390,1024]){
    await p.setViewportSize({width,height:844});
    const sizes=await p.locator(combat).evaluate(el=>[el.offsetHeight,el.scrollWidth-el.clientWidth]);
    console.log(width,sizes);
    assert.ok(sizes[0]<430&&sizes[1]<=2);
  }
  await p.setViewportSize({width:390,height:844});
  await capture('battles');
  assert.equal(await p.locator(panel+' input').count(),0);
  await click(pits+'>summary');
  const enabled=panel+' [data-pit-canon-enabled=normal]';
  await p.waitForSelector(enabled);
  await click(enabled);
  const choice='[data-daily-action="combat:pits"]';
  await p.waitForFunction(sel=>!document.querySelector(sel).disabled,choice);
  await click(choice);
  assert.ok(await p.locator(choice).isChecked());
  await click('[data-today-section=combat-bosses]>summary');
  assert.equal(await p.locator('.hk-today-combat[open]').count(),1);
  assert.ok(!await p.locator(pits).evaluate(e=>e.open));
  await click('[data-today-section=combat-bosses]>summary');
  await click(combat+'>summary');
  await click('#hk-daily-refresh');
  await p.waitForTimeout(1800);
  await ready();
  await assertCompact();
  assert.ok(await p.locator(choice).isChecked());
  await click('#hk-today-routines>summary');
  await click('[data-routine-id=daily]');
  assert.ok(await p.locator('[data-routine-id=daily]').isChecked());
  assert.equal(await p.locator('#hk-daily-editor').count(),1);
  assert.ok(await p.locator('#hk-daily-editor').isVisible());
  await click('[data-module=rumors]');
  await p.waitForSelector('[data-content=rumors].active');
  await p.waitForFunction(()=>document.querySelector('#hk-rumors-content')?.innerText.includes('Охота за слухами'));
  await click('[data-module=daily]');
  await p.waitForSelector('[data-content=daily].active');
  await assertCompact();
  assert.deepEqual(errors,[]);
  assert.deepEqual(mutations,[]);
  console.log('Compact Today, battle settings, refresh, routine editor and dedicated Rumors tab OK');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
