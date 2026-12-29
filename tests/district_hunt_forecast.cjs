'use strict';
const pw=require('playwright'),engine=process.env.ENGINE||'chromium',ff=engine==='firefox';
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await pw[engine].launch(ff?{}:{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
  const p=await browser.newPage({locale:'ru-RU',serviceWorkers:'block',...(!ff?{isMobile:true,hasTouch:true}:{}),viewport:{width:375,height:820}});
  const game='https://app.hamsterking.games',area='city_name_moscow_05';
  const slot='regional_war_plan_slot';
  const errors=[],actions=[];
  let assignments=0;
  const profile={player:{id:123,nickname:'Fixture'},version:'3.3.0.423-prod.r.c',type:'success',
    playerFactions:['blue','brown','green','khaki','orange','red','turquoise','violet','lap','lap_helper']
      .map((id,i)=>({id,power:i<8?10000000+i*500000:100})),
    currencies:['cur_pit_pass','cur_pit_2_pass','cur_pit_3_pass'].map(currency_id=>({currency_id,quantity:100,max_value:100}))};
  for(const key of ['pit','pit2','pit_pve'])profile[key]={level:100,min_pit_level:100,is_finish:true};
  const powers=[15,25,15,100,35,25,15,35,25,35,50,35,15,15,50];
  profile.pit_generals={is_finish:true,preset_id:'clan_gen_pr10',level:0};
  profile.currencies.push({currency_id:'cur_pit_generals_pass',quantity:powers.reduce((a,b)=>a+b)-100-140,max_value:400});
  const graph=[{index:1,level:0,next:[3]},{index:2,level:0,next:[3]},{index:3,level:1,next:[]}];
  const node=(node_index,battle_type,multiplier)=>({node_index,battle_type,finished:false,
    unlock_state:node_index===3?'LOCKED':'OPENED',conditions:{min_start_level:0,min_levels_to_win:1,multiplier}});
  const plan={id:'fixture',region_id:area,graph,config:{nodes:[[node(1,'PIT',75),node(2,'PIT_2',75)],[node(3,'PIT_PVE',50)]]},
    leaderboard_type:area+'_clan_lb_2026-12-15T12:00:00.000Z'};
  await p.clock.install({time:new Date('2026-12-29T11:00:00Z')});
  p.setDefaultTimeout(9000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url()),route=url.pathname;
    const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
    if(req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><body></body>'});
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    const ok=json=>r.fulfill({json,headers});
    if(route==='/player/me'||route==='/player/hamster/info')return ok(profile);
    if(route==='/pit_generals/view')actions.push(route);
    if(route==='/war_plans')return ok({player_war_plan_settings:{pit_start_level:39,pit_2_start_level:25,pit_pve_start_level:39},
      player_war_plan_slots:[{...plan,id:slot,war_plan_id:plan.id,end_timer:10000}]});
    if(route==='/region/war_plan')return ok({region_war_plan:plan});
    if(route==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
    if(route==='/api/v1/district-route'){assignments++;return ok({ok:true,route:null});}
    if(url.hostname==='hk-api.tk-clan.ru')return ok({ok:true,wait:600});
    if(req.method()==='POST'&&url.hostname==='hk-game-api.hwgame.cloud'&&route!=='/leaderboard')actions.push(route);
    return r.fulfill({status:403,headers,json:{error:'fixture-only'}});
  });
  await p.goto(game+'/app_2189.html');
  await p.addScriptTag({path:process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')});
  await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
  await p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()});
  await p.waitForTimeout(1400);
  await p.evaluate(({area,slot,powers})=>{
    const wrap=document.createElement('div');
    wrap.className='war-plan-page__content';
    wrap.innerHTML='<div class="war-plan-page__fringe">5/20　　382 325</div><div class="war-plan-page__graph"></div>';
    const graph=wrap.lastChild;
    const points=[90000,80000,73000,72000,67325];
    const nodes=[...points.map(()=>25),...powers].map((n,i)=>[{
      type:i<5||n===100?'pit':'generalsPit',index:i+1,status:i<5?2:i===5?1:0,score:points[i]??null,
      next:i<19?[{index:i+2}]:[],conditions:{multiplier:n,minStartRound:1,minLevelsDelta:1,presets:[]}
    }]);
    graph.innerHTML=nodes.slice(5).reverse().map(([n])=>'<div class="war-plan-graph__slot" data-node-index="'+n.index+'"><div class="war-plan-node">×'+n.conditions.multiplier+'</div></div>').join('');
    graph.__reactFiber$test={memoizedProps:{regionId:area,settings:{pitStartRound:155,bossPitStartRound:110,pvePitStartRound:151,
       generalsPitPresetId:'clan_gen_pr10'},warPlan:{slotId:slot,id:'fixture',nodes}}};
    document.body.append(wrap);
  },{area,slot,powers});
  const waitPoints=(id,value)=>p.waitForFunction(([id,value])=>
    document.querySelector('[data-node-index="'+id+'"]')?.dataset.hkLapPoints===value,[id,value]);
  const fringe=()=>p.locator('.war-plan-page__fringe').getAttribute('data-hk-lap-score');
  const data=()=>p.locator('[data-node-index]').evaluateAll(nodes=>Object.fromEntries(nodes.map(el=>[+el.dataset.nodeIndex,{...el.dataset}])));
  const change=async preset=>p.evaluate(v=>{document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps.settings.generalsPitPresetId=v},preset);
  await p.waitForFunction(()=>document.querySelector('[data-node-index="20"]').dataset.hkLapPoints);
  await p.waitForFunction(()=>document.querySelector('.war-plan-page__fringe').dataset.hkLapScore);
  if(process.env.OLD_HUNT){
    assert.equal(await fringe(),'Не хватает 140 вх.');
    console.log('PREVIOUS',await fringe(),(await data())[20].hkLapPoints);
    assert.equal((await data())[20].hkLapPoints,'—');
    return;
  }
  await waitPoints(20,'≈33K');
  const old=await data();
  console.log(engine,'initial',await fringe());
  for(const [i,n] of powers.entries()){
    const item=old[i+6],v=n===100?333000:n*660;
    assert.equal(item.hkLapPoints,'≈'+(v>=10000?Math.round(v/1000)+'K':v));
    if(n!==100)assert.equal(item.hkLapLevels,'Крысы ×'+n);
    assert(item.hkLapScore.replace(/\s/g,'').includes(String(v)));
  }
  assert.equal(await fringe(),'До вт ≈ 864K · Не хватает 140 вх.');
  const first=await fringe();
  await change('clan_gen_pr02');
  await waitPoints(20,'≈13K');
  assert.notEqual(await fringe(),first);
  await p.evaluate(()=>{
    const view=document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps;
    view.warPlan.nodes[5][0].conditions.presets=['clan_gen_pr01'];
  });
  await waitPoints(6,'Сложность');
  assert.match(await fringe(),/Часть/);
  await p.evaluate(()=>{
    const view=document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps;
    view.warPlan.nodes[5][0].conditions.presets=[];
    view.warPlan.nodes[5][0].score=5000;
  });
  await waitPoints(6,'≈3900');
  await change('missing-preset');
  await waitPoints(20,'Нет данных');
  assert.equal((await data())[9].hkLapPoints,'≈333K');
  assert.match(await fringe(),/Часть/);
  await change('clan_gen_pr10');
  await waitPoints(20,'≈33K');
  assert.deepEqual(errors,[]);
  assert.deepEqual(actions,[]);
  console.log('PASS',engine,'20 levels, 5 completed, 14 hunts with no samples, switching difficulty, partial total, no extra game calls');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
