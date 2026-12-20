const path=require('node:path')
const {chromium}=require('playwright')
const assert=require("node:assert/strict")
;(async()=>{
let b=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
try{
const game='https://app.hamsterking.games',areas=["city_name_lapland_02","city_name_moscow_02"];
const p=await b.newPage({locale:'ru-RU',isMobile:true,hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:1})
const errors=[];
await p.clock.install({time:new Date('2026-12-19T10:00:00Z')});
p.on('pageerror',e=>errors.push(e.message.slice(0,90)))
const cors={'Access-Control-Allow-Origin':game,'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
let round={level:100,min_pit_level:100,is_finish:true,health:1},done=false,bound=false,passes=10,mut=[];
const conditions={multiplier:10,min_start_level:0,min_levels_to_win:1};
function plan(){return {id:'test',leaderboard_type:areas[0]+'_clan_lb_2026-12-15T12:00:00.000Z',
graph:[{index:1,level:0,next:[]},{index:2,level:0,next:[3]},{index:3,level:1,next:[]}],
config:{nodes:[[{node_index:1,battle_type:'PIT',conditions,finished:false,unlock_state:bound?'BLOCKED_BY_CHOICE':'OPENED'},
{node_index:2,battle_type:'PIT_2',conditions,finished:done,best_score:done?4300:null,unlock_state:'OPENED'}],
[{node_index:3,battle_type:'PIT_GENERALS',conditions,finished:false,unlock_state:done?'OPENED':'LOCKED'}]]}}}
const businesses=[0,1,2,3,5,8].map(t=>'item_bsn_r1t'+t+'_test')
const profile=()=>({business_building:[{id:'house',num_slots:7,active_business:businesses.map((business_id,slot)=>({business_id,slot,status:'ACTIVE'}))}],
 items:businesses.map(item_id=>({item_id,quantity:3})),type:'success',playerFactions:[{id:'lap',power:600000},{id:'lap_helper',power:132225}],player:{id:123,nickname:"Fixture"},pit2:round,pit:{is_finish:true,level:10},pit_pve:{is_finish:true,level:15},
 currencies:['cur_pit_pass','cur_pit_2_pass','cur_pit_3_pass'].map((currency_id,i)=>({currency_id,quantity:i===1?passes:i===2?3:25,max_value:25})),inventory:{items:[]}});
p.setDefaultTimeout(7500)
p.on('dialog',d=>d.accept())
p.on('pageerror',e=>errors.push(e.message))
await p.route('**/*',r=>{
 const req=r.request(),u=new URL(req.url()),path=u.pathname;
 if(u.origin===game&&req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><body></body>'});
 if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
 const ok=json=>r.fulfill({json,headers:cors});
 if(path==='/player/me')return ok(profile());
 if(path==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
 if(path==='/api/v1/district-route')return ok({ok:true,route:{region:areas[0],title:'Гаражный кооператив',starts_at:1797336000,ends_at:1797940800,days:[[2],[3],[],[],[],[],[]]}})
 if(path==='/war_plans')return ok({player_war_plan_settings:{pit_start_level:10,pit_2_start_level:100},player_war_plan_slots:[{id:"regional_war_plan_slot",region_id:"city_name_moscow_04"},{...(bound?plan():{}),id:'event_regional_war_plan_slot',war_plan_id:bound?'test':null,region_id:bound?areas[0]:null,end_timer:400000000}]})
 if(path==='/region/war_plan')return ok({region_war_plan:plan()});
 if(path.startsWith('/player/boss_pit/')){
  mut.push(path.split('/').at(-1))
  if(path.endsWith('/start')){const args=req.postDataJSON();assert.deepEqual(args,{mass_multiplier:10,war_plan_slot:'event_regional_war_plan_slot',war_plan_node_index:2,region_id:areas[0]});round={...round,...args,is_finish:false};bound=true;passes=0;}
  if(path.endsWith('/battle')){if(round.level===100)round.level++;else round.health=0;}
  if(path.endsWith('/finish')){round.is_finish=true;done=true;
   return ok({...profile(),pit2_reward:{war_plan_points:[{id:"event_regional_war_plan_slot",quantity:3785},{id:"regional_war_plan_slot",quantity:123}]}});}
  return ok(profile());
 }
 if(u.hostname==='hk-api.tk-clan.ru')return ok({ok:true,wait:600})
 return r.fulfill({status:403,headers:cors,json:{error:'test-only'}})
})
await p.goto(game+'/app_2189.html')
await p.addScriptTag({path:path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js')})
await p.waitForFunction(()=>!window.fetch.toString().includes("[native code]"),null,{timeout:5000})
await p.evaluate(async()=>{await (await fetch('https://hk-game-api.hwgame.cloud/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json()})
await p.waitForTimeout(1500)
await p.evaluate(()=>{document.querySelector('[data-group="battles"]').click();document.querySelector('[data-module="lapland"]').click();document.querySelector('#hk-lapland').closest('#hk-panel')?.classList.add('open')})
const box=p.locator('#hk-lapland')
await box.locator('[data-area]').selectOption(areas[0],{force:true})
assert.equal(await box.locator('[data-area] option').count(),6);
assert((await box.innerText()).includes("Лапландия"))


await p.waitForFunction(()=>document.querySelector('#hk-lapland [data-refresh]:enabled'),null,{timeout:30000})
const checkGraph=async()=>{
  await p.evaluate(()=>{
    const graph=document.createElement('div')
    graph.className='war-plan-page__graph'
    graph.innerHTML=[1,2,3].map(idx=>'<div class="war-plan-graph__slot" data-node-index="'+idx+'"><div class="war-plan-node"></div></div>').join('')
    const node=(type,index,status,next=[])=>({type,index,status,next,conditions:{multiplier:20,minStartRound:1,minLevelsDelta:1}})
    graph.__reactFiber$test={memoizedProps:{
      regionId:'city_name_lapland_02',settings:{pitStartRound:11,bossPitStartRound:101},
      warPlan:{slotId:'event_regional_war_plan_slot',id:'test',nodes:[[node('pit',1,1),node('bossPit',2,1,[{index:3}])],[node('generalsPit',3,0)]]}
    }}
    const wrapper=document.createElement('div')
    wrapper.className='war-plan-page__content'
    wrapper.innerHTML='<div class="war-plan-page__fringe"></div>'
    const settings=document.createElement('div')
    settings.className='war-plan-settings-page__pits'
    for(const titleKey of ['ui_pit_title','ui_boss_pit_title','ui_pve_pit_title','ui_generals_pit_title']){
      const el=document.createElement('div')
      el.className=titleKey==='ui_generals_pit_title'?'war-plan-settings-page__boss':'war-plan-settings-page__pit'
      el.__reactFiber$test={memoizedProps:{titleKey,max:160}}
      settings.append(el)
    }
    wrapper.append(graph,settings)
    document.body.append(wrapper)
  })
  await p.waitForFunction(()=>document.querySelector('[data-node-index="2"][data-hk-lap-route=next]'))
  const graph=p.locator('.war-plan-page__graph')
  assert.equal(await graph.locator('[data-node-index="3"]').getAttribute('data-hk-lap-route'),'path')
  assert.equal(await graph.locator('[data-node-index="1"]').getAttribute('data-hk-lap-route'),null)
  assert.equal(await graph.locator('[data-node-index="2"]').evaluate(e=>getComputedStyle(e,'::after').pointerEvents),'none')
  assert.equal(await graph.locator('[data-hk-lap-points]').count(),3)
  assert.equal(await graph.locator('[data-hk-lap-levels]').count(),2)
  const chips=await graph.locator('[data-hk-lap-levels]').evaluateAll(els=>els.map(e=>e.dataset.hkLapLevels))
  for(const chip of chips)assert.match(chip,/^\d+–\d+–\d+$/)
  assert.notEqual(chips[0],chips[1])
  const hints=await p.locator('[data-hk-lap-settings]').evaluateAll(els=>els.map(e=>e.dataset.hkLapSettings))
  assert.deepEqual(hints,['❄ Lap · '+chips[0],'❄ Lap · '+chips[1],'❄ Lap · 132K'])
  assert.equal(await graph.locator('[data-node-index="2"] .war-plan-node').evaluate(e=>getComputedStyle(e).outlineColor),'rgb(255, 202, 56)')
  const fringe=p.locator('.war-plan-page__fringe')
  if(!done){
    assert((await fringe.getAttribute('data-hk-lap-score')).includes('Часть ветки ≈'))
    await graph.evaluate(e=>{
      const v=e.__reactFiber$test.memoizedProps
      v.settings={pitStartRound:40,bossPitStartRound:26}
      for(const n of v.warPlan.nodes[0])n.conditions.multiplier=75
    })
    await p.waitForFunction(()=>document.querySelector('[data-node-index="2"]').dataset.hkLapPoints==='≈24K')
    assert.equal(await graph.locator('[data-node-index="1"]').getAttribute('data-hk-lap-points'),'≈42K')
    assert.deepEqual(await graph.locator('[data-hk-lap-levels]').evaluateAll(els=>els.map(e=>e.dataset.hkLapLevels)),chips)
    await graph.evaluate(e=>{e.__reactFiber$test.memoizedProps.warPlan.nodes[0][1].conditions.minStartRound=32})
    await p.waitForFunction(()=>document.querySelector('[data-node-index="2"]').dataset.hkLapPoints==='0')
    return
  }
  const label=await graph.locator('[data-node-index="2"]').getAttribute('data-hk-lap-score')
  assert(label.replaceAll(/\s/g,'').includes('7570'),label)
  assert((await fringe.getAttribute('data-hk-lap-score')).replace(/\s/g,'').includes('Итог≈8070'))
  await graph.evaluate(e=>{e.__reactFiber$test.memoizedProps.settings.bossPitStartRound=80})
  await p.waitForFunction(()=>document.querySelector('[data-node-index=\"2\"]').dataset.hkLapScore.includes('Ур. 80'))
  await graph.evaluate(e=>{e.__reactFiber$test.memoizedProps.warPlan.slotId='regional_war_plan_slot'})
  await p.waitForFunction(()=>!document.querySelector('[data-hk-lap-route]'))
  assert.equal(await graph.locator('[data-hk-lap-points],[data-hk-lap-levels]').count(),0)
  await graph.evaluate(e=>e.remove())
  await p.evaluate(()=>{
    const page=document.createElement('div')
    page.className='pit-page'
    page.innerHTML='<div class="pit-page__round"><div class="pit-page__round-rewards"></div></div><div class="pit-page__action pit-page__action_payment"></div>'
    page.firstChild.firstChild.__reactFiber$test={memoizedProps:{pit:{type:'boss'},mode:{type:'war-plan',payload:{slotId:'event_regional_war_plan_slot',regionId:'city_name_lapland_02'},startRound:101,multiplier:20}}}
    document.body.append(page)
  })
  await p.waitForFunction(()=>document.querySelector('[data-hk-lap-route=fight]'))
  const score=await p.locator('[data-hk-lap-route=fight]').getAttribute('data-hk-lap-score')
  assert(score.replaceAll(/\s/g,'').includes('20×378,5≈7570'),score)
  console.log('Game graph and fight estimate by start round OK')
}
await checkGraph()
await p.locator('.war-plan-page__content').evaluate(e=>e.remove())

for(const name of ['remove','insert']){
  assert.deepEqual(await p.locator('#hk-'+name+'-tier option').evaluateAll(o=>o.map(x=>x.value)),['3'])
}
await p.locator('#hk-select-remove').evaluate(e=>e.click())
assert.deepEqual(await p.locator('#hk-business-lists [data-slot]:checked').evaluateAll(o=>o.map(x=>x.dataset.slot)),['house|2'])
assert.deepEqual(await p.locator('#hk-business-lists [data-stock]').evaluateAll(o=>o.map(x=>x.dataset.stock)),[businesses[2]])
console.log('T3 only on both sides OK')
const tab=async key=>{
 await box.locator('[data-lap-section="'+key+'"]').click({timeout:5000})
 assert.equal(await box.locator('[data-lap-section][aria-pressed=true]').getAttribute('data-lap-section'),key)
}
const capture=async (name)=>{
 if(!process.env.SHOT)return
 await box.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));await p.waitForTimeout(300)
 await p.screenshot({path:process.env.SHOT+'/'+name+'.png'})
}
assert.equal(await box.locator('[data-lap-section]').count(),6)
assert.equal(await box.locator('.hk-lap-funds>div').count(),3)
assert.equal(await box.locator('[data-fight]').count(),1)
assert.equal(await box.locator('[data-path]').count(),0)
await box.locator('[data-finish]').check()
await capture('fight')
await tab('path')
assert.equal(await box.locator('[data-path]').count(),1)
assert.equal(await box.locator('[data-fight]').count(),0)
const branch=await box.locator('[data-path]').inputValue()
await capture('path')
await tab('points')
assert.equal(branch,'2-3')
assert.match(await box.locator('.hk-lap-recommend').innerText(),/Рекомендованная ветка/)
assert.match(await box.locator('.hk-lap-personal').innerText(),/Неполный итог/)
assert.equal(await box.locator('[data-lap-pit=normal]').count(),0)
assert.equal(await box.locator('[data-lap-pit=rats] b').innerText(),'—')
assert.match(await box.locator('[data-lap-pit=boss] small').innerText(),/10 × /)
await capture('forecast')
await box.locator('summary').click()
await box.locator('[data-rate=normal]').fill('123')
await tab('hamster')
assert.equal(await box.locator('[data-lap-up]').getAttribute('data-lap-up'),'hamster')
await box.locator('[data-budget]').fill('23')
await tab('general')
assert.equal(await box.locator('[data-lap-up]').getAttribute('data-lap-up'),'general')
assert.equal(await box.locator('[data-budget]').inputValue(),'10')
await box.locator('[data-budget]').fill('17')
await tab('map')
assert.equal(await box.locator('.hk-route-steps>div').count(),20)
assert.equal(await box.locator('[data-fight],[data-lap-up],[data-predict]').count(),0)
await tab('points')
assert.equal(await box.locator('[data-rate=normal]').inputValue(),'123')
await tab('hamster')
assert.equal(await box.locator('[data-budget]').inputValue(),'23')
await tab('general')
assert.equal(await box.locator('[data-budget]').inputValue(),'17')
for(const width of [320,390,1240]){
 await p.setViewportSize({width,height:844})
 await p.waitForTimeout(180)
 for(const key of ['fight','path','points','hamster','general','map']){
  await tab(key)
  const diff=await box.evaluate(el=>el.scrollWidth-el.clientWidth)
  assert(diff<2,'overflow '+width+' '+key+' '+diff)
 }
 if(width===1240){await tab('fight');await capture('wide')}
}
await tab('path')
assert.equal(await box.locator('[data-path]').inputValue(),branch)
await box.locator('[data-lap-go=fight]').click()
assert(await box.locator('[data-finish]').isChecked())
assert.deepEqual(mut,[])
console.log("Six Lapland sections, preserved values, no actions when switching")
await box.locator('[data-fight]').evaluate(x=>x.click())
await p.waitForFunction(()=>document.querySelector('#hk-lapland [data-refresh]:enabled'),null,{timeout:65000})

assert.deepEqual(mut,['start','battle','battle','finish'])
assert(await box.locator('[data-fight]').isDisabled())
assert((await box.textContent()).includes('подтвердила'))
await tab('points')
const values=await box.locator('.hk-lap-rates').innerText()

assert(values.includes('378,5'),values)
if(!await box.locator('[data-lap-help]').evaluate(e=>e.open))await box.locator('summary').click()
await box.locator('[data-rate=rats]').fill('25')
await box.locator('[data-predict]').click()
await p.waitForFunction(()=>document.querySelector('#hk-lapland [data-refresh]:enabled'),null,{timeout:30000})
for(const key of ['points','fight','path']){
  await tab(key)
  const totals=await box.locator('.hk-lap-personal b').allTextContents()
  assert.deepEqual(totals.map(t=>t.replace(/\s/g,'')),['4300','+250','≈4550'])
}
await tab('points')
console.log('Regional best scores combined with future fights in both sections OK')
await checkGraph()
assert.deepEqual(errors,[])
assert(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('hk-lapland-section:')&&localStorage.getItem(k)==='points')))
console.log('Battle, progression, persisted section and score calculation OK')
}finally{await b.close()}
})()
