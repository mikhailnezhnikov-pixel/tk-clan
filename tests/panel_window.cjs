'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
  const p=await b.newPage({locale:'ru-RU',isMobile:true,hasTouch:true,viewport:{width:1387,height:1000}});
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
  const box=p.locator('#hk-panel'),title=box.locator('.hk-head h2');
  const open=()=>box.evaluate(el=>el.classList.add('open'));
  const rect=()=>box.boundingBox();
  const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hk-panel-bounds-v1')));
  const screenshot=async name=>{if(process.env.SHOT)await p.screenshot({path:process.env.SHOT+'/'+name+'.png'})};
  const move=async(locator,dx,dy)=>{
    const r=await locator.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
    await p.mouse.move(x,y);await p.mouse.down();
    await p.mouse.move(x+dx,y+dy,{steps:5});await p.mouse.up();
  };
  const edge=e=>p.locator('[data-hk-edge="'+e+'"]');
  const near=(a,b)=>assert(Math.abs(a-b)<2,a+' != '+b);
  await open();
  await p.waitForTimeout(300);
  const base=await rect();
  console.log('Initial',base);
  await screenshot('default');
  near(base.width,960);
  await move(title,120,40);
  near((await rect()).x,base.x+120);near((await rect()).y,base.y+40);
  await move(edge('se'),-500,-270);
  const small=await rect();
  console.log('Resized',small);
  near(small.width,460);near(small.height,base.height-270);
  await screenshot('small');
  assert.equal(await box.locator('.hk-tabs').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
  assert(await box.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await box.evaluate(el=>el.scrollTop=500);
  await move(title,-150,-30);
  near((await rect()).x,small.x-150);
  await move(edge('nw'),40,35);
  const nw=await rect();
  near(nw.width,420);near(nw.height,small.height-35);
  near(nw.x,small.x-110);near(nw.y,small.y+5);
  const state=await saved();
  await box.locator('[data-lang=en]').click();
  assert.deepEqual(await saved(),state);
  await box.locator('.hk-close:not(.hk-full-close)').click();
  assert.equal(await edge('se').isVisible(),false);
  await open();assert.deepEqual(await rect(),nw);
  await p.reload();
  await p.addScriptTag({path:process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')});
  await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
  await p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()});
  await box.waitFor({state:'attached'});await open();
  assert.deepEqual(await rect(),nw);
  await p.setViewportSize({width:320,height:530});
  await p.waitForTimeout(200);
  const compact=await rect();
  console.log('Viewport clamp',compact);
  assert(compact.x>=0&&compact.y>=0&&compact.x+compact.width<=320&&compact.y+compact.height<=530);
  await screenshot('phone');
  await p.setViewportSize({width:1387,height:1000});
  await p.waitForTimeout(200);
  assert.deepEqual(await rect(),nw);
  const cdp=await p.context().newCDPSession(p);
  const touch=async(locator,dx,dy)=>{
    const r=await locator.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
    for(const [type,points] of [['touchStart',[{x,y}]],['touchMove',[{x:x+dx,y:y+dy}]],['touchEnd',[]]])
      await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  };
  await touch(title,60,55);near((await rect()).x,nw.x+60);
  await touch(edge('se'),90,70);near((await rect()).width,nw.width+90);
  await title.dblclick();assert.equal(await saved(),null);
  near((await rect()).width,960);
  await move(edge('e'),-320,0);
  near((await rect()).width,640);
  await box.locator('#hk-interface-toggle').click();
  await box.locator('[data-window-reset]').click();
  assert.equal(await saved(),null);near((await rect()).width,960);
  assert.deepEqual(errors,[]);assert.deepEqual(mutations,[]);
  console.log('Move/resize, scroll, controls, viewport, reload, touch and reset OK');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
