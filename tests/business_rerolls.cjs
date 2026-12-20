'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
  const p=await b.newPage({locale:'ru-RU',isMobile:true,hasTouch:true,viewport:{width:Number(process.argv[2]||390),height:844}});
  const game='https://app.hamsterking.games',api='https://hk-game-api.hwgame.cloud',errors=[],mutations=[];
  const profile={type:'success',player:{id:123,nickname:"Fixture"},
    pit_generals:{is_finish:true,preset_id:'test',level:0},pit2:{level:100,min_pit_level:100,is_finish:true,health:1},pit:{is_finish:true,level:10},pit_pve:{is_finish:true,level:15},
    currencies:['cur_pit_pass','cur_pit_2_pass','cur_pit_3_pass'].map(currency_id=>({currency_id,quantity:25,max_value:25})),inventory:{items:[]}};


  const id='private-card-177';
  const item={id,item_id:'item_bsn_test_syndicate',config:{reconfigure_count:0,is_blocked:false,bonuses:[
   {id:'nuts',quantity:520,tier:1,percent:40},{id:'tap',quantity:50880,tier:1,percent:81},{id:'tools',quantity:584,tier:1,percent:48}
  ]}};
  profile.generated_items=[item];profile.buildings=[];
  let reports=[];
  p.on('dialog',d=>d.accept());
  p.on('pageerror',e=>console.log(e.stack?.slice(0,350)));
  const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
  p.on('pageerror',e=>errors.push(e.message.slice(0,200)));
  p.setDefaultTimeout(16000);
  await p.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url()),route=u.pathname;
    if(req.method()!=='OPTIONS')console.log(route);
    if(u.origin===game&&req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><body></body>'});
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    const ok=json=>r.fulfill({json,headers});
    if(route==='/shop/view')return ok({shop_lots:[]});
    if(route==='/hamsters/view')return ok({hamsters:[]});
    if(route==='/items')return ok({items:[]});


    if(route==='/business/values/generated')return ok({business_id:id,actions:[{mode:'all',costs:{items:[{id:'item_dust',quantity:20}]}}]});
    if(route==='/player/business/reconfigure'){
      const d=req.postDataJSON();
      if(d.fail)return r.fulfill({status:409,json:{error:'rejected'},headers});
      if(d.mode==='all')item.config.bonuses=[{id:'tap',quantity:37920,tier:1,percent:54},{id:'permits',quantity:5.5,tier:1,percent:61},{id:'tools',quantity:464,tier:1,percent:33}];
      if(d.mode==='bonus')item.config.bonuses[d.bonus_index].percent+=1;
      item.config.reconfigure_count++;
      return ok({type:'success',generated_items:[item]});
    }
    if(route==='/api/v1/business-rerolls'){reports.push(...req.postDataJSON().events);return ok({ok:true})}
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
  async function boot(){
  await p.goto(game+'/app_2189.html');


  await p.addScriptTag({path:path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')});
  await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
  await p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()});
  await p.waitForTimeout(1400);


  }
  await boot();
  const click=sel=>p.locator(sel).first().evaluate(el=>el.click());
  async function showBusiness(){
  await p.evaluate(()=>document.querySelector('#hk-panel').classList.add('open'));
  await click('[data-group=business]');
  await click('[data-business-tab=rerolls]');
  }
  const roll=async(mode,slot,via='fetch',fail=false)=>{
    await p.evaluate(async ({api,via,mode,slot,fail,id})=>{
     const url=api+'/player/business/reconfigure';
     const body=JSON.stringify({business_id:id,mode,bonus_index:slot,protection:'NONE',fail});
     const headers={'Content-Type':'application/json',Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'};
     if(via==='xhr')await new Promise(resolve=>{const x=new XMLHttpRequest();x.open('POST',url);Object.entries(headers).forEach(([k,v])=>x.setRequestHeader(k,v));x.onloadend=resolve;x.send(body)});
     else if(via==='request')await fetch(new Request(url,{method:'POST',headers,body}));
     else await fetch(url,{method:'POST',headers,body});
    },{api,via,mode,slot,fail,id});await p.waitForTimeout(100);
  };
  assert.equal(await p.locator('#hk-roll-notice').evaluate(el=>el.hidden),false);
  await p.evaluate(()=>document.querySelector('#hk-panel').classList.remove('open'));
  await p.evaluate(async api=>await fetch(api+'/business/values/generated?id=private-card-177'),api);
  await p.waitForTimeout(100);
  await roll('all',undefined,'xhr');await roll('bonus',1,'request');await roll('bonus',1,'fetch',true);await roll('tier',1);
  await p.waitForTimeout(800);
  assert.equal(reports.length,2);
  await showBusiness();
  assert.equal(await p.locator('#hk-roll-share').isChecked(),true);
  console.log(await p.locator('#hk-rerolls').innerText());
  console.log(JSON.stringify(reports));
  assert.equal(reports.length,2);
  assert(!JSON.stringify(reports).includes(id));
  assert.equal(reports[0].before.bonuses[0].quantity,520);
  assert.equal(reports[0].price[0].quantity,20);
  assert.equal(reports[0].after.bonuses[1].quantity,5.5);
  assert.equal(reports[1].slot,1);
  assert.equal(reports[1].before.bonuses[1].percent,61);
  assert.equal(reports[1].after.bonuses[1].percent,62);
  assert.equal(await p.locator('#hk-rerolls details').count(),2);
  assert.deepEqual(errors,[]);
  await boot();
  await p.waitForTimeout(500);assert.equal(reports.length,2);
  await showBusiness();
  await click('#hk-roll-off');
  assert.equal(await p.locator('#hk-roll-share').isChecked(),false);
  await roll('bonus',0);await p.waitForTimeout(450);assert.equal(reports.length,2);
  const key=await p.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('hk.business.rolls.v1:')));
  assert.ok(key);
  await p.evaluate(k=>{const state=JSON.parse(localStorage[k]);delete state.noticeSeen;localStorage[k]=JSON.stringify(state)},key);
  await boot();await showBusiness();
  assert.equal(await p.locator('#hk-roll-share').isChecked(),false);
  await roll('bonus',0);await p.waitForTimeout(500);assert.equal(reports.length,2);
  await click('#hk-roll-share');
  await p.waitForTimeout(500);assert.equal(reports.length,2);
  await roll('bonus',2);await p.waitForTimeout(600);assert.equal(reports.length,3);
  assert.equal(reports[2].slot,2);
  assert.equal(new Set(reports.map(e=>e.event)).size,3);
  await click('#hk-roll-share');
  await roll('bonus',1);await p.waitForTimeout(500);assert.equal(reports.length,3);
  assert.deepEqual(errors,[]);
  if(process.env.REPORT_FIXTURE)require('fs').writeFileSync(process.env.REPORT_FIXTURE,JSON.stringify({events:reports}));
  console.log('PASS mobile rerolls');
 }finally{await b.close()}
})().catch(e=>{console.error(String(e.stack).slice(0,480));process.exitCode=1});
