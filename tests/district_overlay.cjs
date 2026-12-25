'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
 try{
  const p=await browser.newPage({locale:'ru-RU',isMobile:true,hasTouch:true,viewport:{width:375,height:720}});
  const game='https://app.hamsterking.games',area=process.env.HK_TEST_DISTRICT||'city_name_moscow_02';
  const slot='regional_war_plan_slot';
  const errors=[],actions=[];
  let assignments=0;
  const profile={player:{id:123,nickname:'Fixture'},version:'3.3.0.423-prod.r.c',type:'success',
    playerFactions:['blue','brown','green','khaki','orange','red','turquoise','violet','lap','lap_helper']
      .map((id,i)=>({id,power:i<8?10000000+i*500000:100})),
    currencies:['cur_pit_pass','cur_pit_2_pass','cur_pit_3_pass'].map(currency_id=>({currency_id,quantity:100,max_value:100}))};
  for(const key of ['pit','pit2','pit_pve'])profile[key]={level:100,min_pit_level:100,is_finish:true};
  const graph=[{index:1,level:0,next:[3]},{index:2,level:0,next:[3]},{index:3,level:1,next:[]}];
  const node=(node_index,battle_type,multiplier)=>({node_index,battle_type,finished:false,
    unlock_state:node_index===3?'LOCKED':'OPENED',conditions:{min_start_level:0,min_levels_to_win:1,multiplier}});
  const plan={id:'fixture',region_id:area,graph,config:{nodes:[[node(1,'PIT',75),node(2,'PIT_2',75)],[node(3,'PIT_PVE',50)]]},
    leaderboard_type:area+'_clan_lb_2026-12-22T12:00:00.000Z'};
  await p.clock.install({time:new Date('2026-12-26T15:00:00Z')});
  p.setDefaultTimeout(9000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{
    const req=r.request(),url=new URL(req.url()),route=url.pathname;
    const headers={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
    if(req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><body></body>'});
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    const ok=json=>r.fulfill({json,headers});
    if(route==='/player/me'||route==='/player/hamster/info')return ok(profile);
    if(route==='/war_plans')return ok({player_war_plan_settings:{pit_start_level:39,pit_2_start_level:25,pit_pve_start_level:39},
      player_war_plan_slots:[{...plan,id:slot,war_plan_id:plan.id,end_timer:10000}]});
    if(route==='/region/war_plan')return ok({region_war_plan:plan});
    if(route==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
    if(route==='/api/v1/district-route'){assignments++;return ok({ok:true,route:{region:area,starts_at:1797940800,ends_at:1798545600,days:[[2],[3],[],[],[],[],[]]}});}
    if(url.hostname==='hk-api.tk-clan.ru')return ok({ok:true,wait:600});
    if(req.method()==='POST'&&url.hostname==='hk-game-api.hwgame.cloud'&&route!=='/leaderboard')actions.push(route);
    return r.fulfill({status:403,headers,json:{error:'fixture-only'}});
  });
  await p.goto(game+'/app_2189.html');
  await p.addScriptTag({path:process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')});
  await p.waitForFunction(()=>!window.fetch.toString().includes('[native code]'));
  await p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()});
  await p.waitForTimeout(1400);
  await p.evaluate(({area,slot})=>{
    const wrap=document.createElement('div');
    wrap.className='war-plan-page__content';
    wrap.innerHTML='<div class="war-plan-page__fringe"></div><div class="war-plan-page__graph"></div>';
    const graph=wrap.lastChild;
    graph.innerHTML=[1,2,3].map(i=>'<div class="war-plan-graph__slot" data-node-index="'+i+'"><div class="war-plan-node"></div></div>').join('');
    const node=(type,index)=>({type,index,status:index===3?0:1,next:index===3?[]:[{index:3}],
      conditions:{multiplier:index===3?50:75,minStartRound:1,minLevelsDelta:1}});
    graph.__reactFiber$test={memoizedProps:{regionId:area,settings:{pitStartRound:40,bossPitStartRound:26,pvePitStartRound:40},
      warPlan:{slotId:slot,id:'fixture',nodes:[[node('pit',1),node('bossPit',2)],[node('pvePit',3)]]}}};
    document.body.append(wrap);
  },{area,slot});
  const waitNext=i=>p.waitForFunction(n=>document.querySelector('[data-node-index="'+n+'"]')?.dataset.hkLapRoute==='next',i);
  const read=()=>p.locator('[data-node-index]').evaluateAll(els=>els.map(e=>({...e.dataset})));
  await waitNext(2);
  assert.equal(assignments,1);
  const rows=await read();
  console.log(rows);
  assert.deepEqual(rows.map(row=>row.hkLapPoints),['≈42K','≈24K','≈28K']);
  for(const row of rows)assert.match(row.hkLapLevels,/^\d+–\d+–\d+$/);
  assert.equal(rows[2].hkLapRoute,'path');
  assert.deepEqual(rows.map(row=>row.hkLapStart),['40','26','40']);
  // Changing the selected start updates points but never hides the three budget levels.
  await p.evaluate(()=>{
    const view=document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps;
    Object.assign(view.settings,{pitStartRound:150,bossPitStartRound:153,pvePitStartRound:151});
    view.warPlan.nodes[1][0].conditions.multiplier=75;
    const panel=document.createElement('div');
    panel.className='war-plan-settings-page__pits';
    const setting=document.createElement('div');
    setting.className='war-plan-settings-page__pit';
    setting.__reactFiber$test={memoizedProps:{titleKey:'ui_pve_pit_title',value:151,max:160}};
    panel.append(setting);document.body.append(panel);
  });
  await p.waitForFunction(()=>document.querySelector('[data-node-index="3"]').dataset.hkLapStart==='151');
  const high=await read();
  assert.deepEqual(high.map(x=>x.hkLapLevels),rows.map(x=>x.hkLapLevels));
  assert.deepEqual(high.map(x=>x.hkLapStart),['150','153','151']);
  assert.match(high[0].hkLapScore.replace(/\s/g,''),/150.*237000/);
  assert.match(high[2].hkLapScore.replace(/\s/g,''),/151.*239550/);
  assert.equal(high[2].hkLapPoints,'≈240K');
  assert.equal(await p.locator('.war-plan-settings-page__pit').getAttribute('data-hk-lap-settings'),'Округ · '+rows[2].hkLapLevels);
  const refreshPlayer=()=>p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()});
  profile.player.vip_status_applied=true;
  profile.player.vip_status_end_timer=86400000;
  for(const key of ['pit','pit2','pit_pve'])profile[key].min_pit_level=150;
  await p.evaluate(()=>{document.querySelector('.war-plan-settings-page__pit').__reactFiber$test.memoizedProps.max=151});
  const initial=profile.playerFactions;
  profile.playerFactions=initial.map((r,i)=>({...r,power:i<8?45000000:700000000}));
  profile.playerFactions.push({id:'pit_helper',power:105000000});
  await refreshPlayer();
  await p.waitForFunction(()=>document.querySelector('[data-node-index="3"]').dataset.hkLapLevels==='152–155–156');
  assert.equal((await read())[2].hkLapStart,'151');
  assert.equal((await read())[2].hkLapPoints,'≈240K');
  const boosted=await read();
  assert.equal(await p.locator('.war-plan-settings-page__pit').getAttribute('data-hk-lap-settings'),'Округ · 152–155–156 · старт ≤ 151');
  assert.equal(boosted[0].hkLapStart,'150');
  assert.equal(boosted[1].hkLapStart,'153');
  assert.equal(new Set(boosted.map(r=>r.hkLapLevels)).size,3);
  profile.playerFactions=initial;
  await refreshPlayer();
  await p.waitForFunction(()=>Number(document.querySelector('[data-node-index="3"]').dataset.hkLapLevels.split('–')[0])<100);
  await p.evaluate(()=>{
    const view=document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps;
    Object.assign(view.settings,{pitStartRound:40,bossPitStartRound:26,pvePitStartRound:40});
    view.warPlan.nodes[1][0].conditions.multiplier=50;
    document.querySelector('.war-plan-settings-page__pits').remove();
  });
  await p.waitForFunction(()=>document.querySelector('[data-node-index="3"]').dataset.hkLapStart==='40');
  assert.match((await p.locator('.war-plan-page__fringe').getAttribute('data-hk-lap-score')).replace(/\s/g,''),/51375/);
  await p.evaluate(()=>{document.querySelector('[data-group="battles"]').click();document.querySelector('[data-module="districtRoute"]').click()});
  await p.waitForFunction(()=>document.querySelector('#hk-route [data-path]'),null,{timeout:20000});
  assert.equal(await p.locator('#hk-route [data-path]').inputValue(),'2-3');
  await waitNext(2);
  assert.match((await p.locator('#hk-route').textContent()).replace(/\s/g,''),/51375/);
  await p.locator('#hk-route [data-path]').selectOption('1-3',{force:true});
  await waitNext(1);
  assert.match((await p.locator('.war-plan-page__fringe').getAttribute('data-hk-lap-score')).replace(/\s/g,''),/69375/);
  await p.evaluate(()=>{
    document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps.settings.pvePitStartRound=26;
  });
  await p.waitForFunction(()=>document.querySelector('[data-node-index="3"]').dataset.hkLapPoints==='≈16K');
  await p.evaluate(()=>document.querySelector('#hk-panel').style.setProperty('display','block','important'));
  const card=p.locator('#hk-route .hk-entry-plan');
  const advice=p.locator('#hk-route .hk-district-levels');
  assert.equal(await advice.locator('div b').count(),3);
  assert.match(await advice.textContent(),/Старт 40 .*×75/);
  assert.ok(await advice.evaluate(el=>el.clientWidth>200&&el.scrollWidth<=el.clientWidth+1));
  assert.match(await card.textContent(),/29\.12 · 21:00 Якутск/);
  assert.match(await card.textContent(),/Хватит бесплатных входов/);
  assert.match(await card.textContent(),/2 × 100/);
  assert.ok(await card.evaluate(el=>el.clientWidth>200&&el.scrollWidth<=el.clientWidth+1));
  plan.config.nodes[1][0].conditions.multiplier=150;
  await p.evaluate(()=>{
    document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps.warPlan.nodes[1][0].conditions.multiplier=150;
    document.querySelector('#hk-route [data-refresh]').click();
  });
  await p.waitForFunction(()=>document.querySelector('[data-node-index="3"]').dataset.hkLapRoute==='short');
  await p.waitForFunction(()=>document.querySelector('#hk-route .hk-entry-plan')?.textContent.includes('Не хватает 50 входов'),null,{timeout:30000}).catch(async e=>{console.error((await p.locator('#hk-route').textContent()).slice(0,600));throw e});
  assert.match(await card.textContent(),/Первая остановка · №3/);
  assert.match(await p.locator('.war-plan-page__fringe').getAttribute('data-hk-lap-score'),/Не хватает 50/);
  assert.equal(await card.locator('tbody tr:last-child td:last-child').textContent(),'50');
  assert.equal(await card.locator('tbody tr:last-child td:nth-child(3) b').textContent(),'+0');
  assert.ok(await card.evaluate(el=>el.clientWidth>200&&el.scrollWidth<=el.clientWidth+1));
  plan.config.nodes[1][0].conditions.multiplier=50;
  await p.evaluate(()=>{document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps.warPlan.nodes[1][0].conditions.multiplier=50});
  await p.clock.setSystemTime(new Date('2027-02-01T10:00:00Z'));
  await p.evaluate(()=>{
    document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps.settings.pitStartRound=1;
  });
  await waitNext(2);
  assert.equal((await read())[0].hkLapPoints,'≈750');
  await p.evaluate(({slot,area})=>{
    document.querySelector('.war-plan-page__graph').__reactFiber$test.memoizedProps.regionId='city_name_lapland_01';
    const page=document.createElement('div');
    page.className='pit-page';
    page.innerHTML='<div class="pit-page__header"></div><div class="pit-page__action_payment"></div>';
    page.firstChild.__reactFiber$test={memoizedProps:{pit:{type:'pve'},mode:{type:'war-plan',payload:{slotId:slot,regionId:area},startRound:40,multiplier:75}}};
    document.body.append(page);
  },{slot,area});
  await p.waitForFunction(()=>document.querySelector('[data-hk-lap-route=fight]'));
  assert.equal(await p.locator('[data-hk-lap-points]').count(),0);
  const fight=await p.locator('[data-hk-lap-route=fight]').getAttribute('data-hk-lap-score');
  assert.match(fight.replace(/\s/g,''),/75×555≈41625/);
  assert.deepEqual(errors,[]);
  assert.deepEqual(actions,[]);
  console.log('Regular maps, assigned and manual branches, score updates and post-event operation OK');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
