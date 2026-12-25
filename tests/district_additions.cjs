'use strict';
const fs=require('node:fs'),path=require('node:path'),pw=require('playwright'),assert=require('node:assert/strict');
const client=process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js');
const labels={
 city_name_moscow_05:'Москва — Мануфактура «Красная нить»',
 city_name_new_york_04:'Нью-Йорк — Стальной узел',
 city_name_seoul_03:'Сеул — Ворота ночного рынка'
};
const engine=process.env.ENGINE||'chromium',ff=engine==='firefox';
const game='https://app.hamsterking.games';
(async()=>{
 const browser=await pw[engine].launch(ff?{}:{executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const p=await browser.newPage({locale:'ru-RU',serviceWorkers:'block',viewport:{width:ff?1220:375,height:844},...(!ff?{isMobile:true,hasTouch:true}:{})});
 const slot='regional_war_plan_slot';
 const errors=[],actions=[],lookups=[];
 let large=false,bound='',wrong='',assignment=null;
 const profile={player:{id:123,nickname:'Fixture'},version:'3.3.0.423-prod.r.c',type:'success',
   playerFactions:['blue','brown','green','khaki','orange','red','turquoise','violet','lap','lap_helper']
     .map((id,i)=>({id,power:i<8?10000000+i*500000:100})),
   currencies:['cur_pit_pass','cur_pit_2_pass','cur_pit_3_pass'].map(currency_id=>({currency_id,quantity:100,max_value:100}))};
 for(const key of ['pit','pit2','pit_pve'])profile[key]={level:100,min_pit_level:100,is_finish:true};
 const graph=[{index:1,level:0,next:[3]},{index:2,level:0,next:[3]},{index:3,level:1,next:[]}];
 const node=(node_index,battle_type,multiplier)=>({node_index,battle_type,finished:false,
   unlock_state:node_index===3?'LOCKED':'OPENED',conditions:{min_start_level:0,min_levels_to_win:1,multiplier}});
 const plan=area=>({id:'fixture-'+area,region_id:wrong==='district'?'city_name_minsk_03':area,graph,
   config:{nodes:[[node(1,'PIT',75),node(2,'PIT_2',75)],[node(3,'PIT_PVE',50)]]},
   leaderboard_type:area+'_clan_lb'+(wrong==='week'?'_2026-12-15T12:00:00.000Z':area==='city_name_new_york_04'?'_2026-12-22T12:00:00.000Z':'')});
 await p.clock.install({time:new Date('2026-12-25T02:00:00Z')});
 p.setDefaultTimeout(35000);
 p.on('pageerror',e=>errors.push(e.message.slice(0,200)));
 p.on('dialog',dialog=>{actions.push('dialog');dialog.dismiss()});
 await p.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),route=url.pathname;
   const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   if(url.origin===game&&req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><body></body>'});
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
   const ok=json=>r.fulfill({json,headers});
   if(route==='/player/me'||route==='/player/hamster/info')return ok(profile);
   if(route==='/war_plans')return ok({player_war_plan_settings:{pit_start_level:39,pit_2_start_level:25,pit_pve_start_level:39},
     player_war_plan_slots:bound?[{...plan(bound),id:slot,war_plan_id:'fixture-'+bound,end_timer:10000}]:[]});
   if(route==='/region/war_plan'){
     const area=url.searchParams.get('region_id');lookups.push(area);
     const sample=plan(area);
     if(large){
       sample.graph=[];sample.config.nodes=[];
       for(let i=0;i<10;i++){
         const kids=i===9?[]:[2*i+3,2*i+4];
         sample.config.nodes.push([2*i+1,2*i+2].map((id,j)=>{
           sample.graph.push({index:id,level:i,next:kids});
           const step=node(id,['PIT','PIT_2','PIT_PVE'][id%3],j?25:50);
           step.unlock_state=i?'LOCKED':'OPENED';return step;
         }));
       }
     }
     return ok({region_war_plan:sample});
   }
   if(route==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
   if(route==='/api/v1/district-route')return ok({ok:true,route:assignment});
   if(url.hostname==='hk-api.tk-clan.ru')return ok({ok:true,wait:600});
   if(req.method()==='POST'&&url.hostname==='hk-game-api.hwgame.cloud'&&route!=='/leaderboard')actions.push(route);
   return r.fulfill({status:403,headers,json:{error:'fixture-only'}});
 });
 await p.goto(game+'/app.html');
 await p.addScriptTag({path:client});
 await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
 await p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()});
 await p.waitForTimeout(1250);
 const click=sel=>p.locator(sel).first().evaluate(e=>e.click());
 const ready=async()=>p.waitForFunction(()=>document.querySelector('#hk-route [data-refresh]')?.disabled===false);
 try{
 await p.evaluate(()=>document.querySelector('#hk-panel').classList.add('open'));
 await click('[data-group=battles]');await click('[data-module=districtRoute]');
 await ready();
 const select=p.locator('#hk-route [data-area]');
 assert.equal(await select.locator('option').count(),34);
 const options=await select.evaluate(el=>Object.fromEntries([...el.options].map(o=>[o.value,o.textContent])));
 assert.equal(Object.keys(options).length,34);assert.equal(Object.keys(options).filter(x=>x.startsWith('city_name_lapland')).length,0);
 for(const [area,title] of Object.entries(labels)){
  assert.equal(options[area],title);
  await select.selectOption(area);await ready();
  assert.equal(lookups.at(-1),area);assert.equal(await select.inputValue(),area);
  const choices=p.locator('#hk-route [data-path] option');
  assert.equal(await choices.count(),2);
  assert.match(await choices.first().innerText(),/Рекомендую/);
  const values=await choices.evaluateAll(o=>o.map(x=>x.value));
  assert.deepEqual(values.slice().sort(),['1-3','2-3']);
  await p.locator('#hk-route [data-path]').selectOption(values[1]);
  assert.equal(await p.locator('#hk-route [data-path]').inputValue(),values[1]);
  console.log('PASS',engine,'select and calculate',area);
 }
 for(const issue of ['week','district']){
   wrong=issue;await click('#hk-route [data-refresh]');await ready();
   assert.equal(await p.locator('#hk-route [data-path]').count(),0);
   assert.equal(await p.locator('#hk-route [data-run]').count(),0);
 }
 wrong='';
 for (const [area,title] of Object.entries(labels)){
  bound=area;
  await click('#hk-route [data-refresh]');await ready();
  assert.equal(lookups.at(-1),area);
  assert.ok((await p.locator('#hk-route').textContent()).includes(title));
  assert.equal(await p.locator('#hk-route [data-path] option').count(),2);
  assert.equal(await select.count(),0);
 }
 console.log('PASS',engine,'bound district, wrong week and wrong district');
 const bigArea='city_name_moscow_05';
 large=true;bound='';
 await click('#hk-route [data-refresh]');await ready();
 const selectRows=p.locator('#hk-route [data-path] option');
 await select.selectOption(bigArea);await ready();
 assert.equal(await selectRows.count(),40);
 assert.match((await p.locator('#hk-route .hk-route-pages').innerText()).replace(/\s/g,''),/1–40\/1024/);
 const firstValue=await p.locator('#hk-route [data-path]').inputValue(),reads=lookups.length;
 const firstPage=await selectRows.evaluateAll(rows=>rows.map(x=>x.value));
 await click('#hk-route [data-page-path="40"]');
 const secondPage=await selectRows.evaluateAll(rows=>rows.map(x=>x.value));
 assert.equal(new Set([...firstPage,...secondPage]).size,80);
 assert.equal(await p.locator('#hk-route [data-path]').inputValue(),secondPage[0]);
 await click('#hk-route [data-best]');
 assert.equal(await p.locator('#hk-route [data-path]').inputValue(),firstValue);
 assert.equal(lookups.length,reads);
 assert.ok(await p.locator('#hk-route .hk-route-pages').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
 console.log('PASS',engine,'1,024 branches, paging and return to best without API reread');

 assert.deepEqual(errors,[]);assert.deepEqual(actions,[]);
 }catch(e){console.error('Client output',await p.locator('#hk-route').textContent().catch(()=>''),errors,actions,lookups);throw e}
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
