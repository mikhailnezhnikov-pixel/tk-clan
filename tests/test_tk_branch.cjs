const fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict")
const s=fs.readFileSync(path.join(__dirname,"../baseline/topking/HamsterKingMobile.current.user.js"),"utf8")
const src=s.slice(s.indexOf('let tkBranchTimer='),s.indexOf('let pitCapacityKey='))
assert(s.includes('scheduleTkWeekly();scheduleTkBranch();'))
;(async()=>{
 for(const mode of ['ok','other','switch','busy','hidden','no-slot','weekly','error']){
  const calls=[],writes=[],timers=[]
  const ctx=vm.createContext({
   setTimeout:(f,ms)=>{timers.push(ms);return 123},recordDiagnostic:()=>{},tkWeeklyBusy:mode==='weekly',document:{hidden:mode==='hidden'},clanSkillScanning:false,clanActivityAutoBusy:false,hkFullyClosed:false,hkRunner:{running:mode==='busy'},apiHeaders:{Authorization:true},
   licenseState:{token:true,pitCapacitySync:mode!=='other',allowed:true,playerId:'me'},playerDocument:{player:{id:'me'}},playerIdentity:p=>p.id,
   CLAN_SHOP_FACT_API_BASE:"fixture",licensedServerJson:async(_,endpoint,body)=>{writes.push({endpoint,body})},
   apiJson:async (url,method)=>{
    calls.push([url,method])
    if(mode==='error')throw Error('offline')
    if(mode==='switch')ctx.playerDocument.player.id='different'
    return {player_war_plan_slots:mode==='no-slot'?[]:[{id:'regional_war_plan_slot',region_id:'city_name_moscow_02',end_timer:300000,config:{nodes:[[{node_index:3,finished:true},{node_index:5,finished:false}]]}}]}
   }
  })
  vm.runInContext(src,ctx);await ctx.refreshTkBranch()
  assert.equal(writes.length,mode==='ok'?1:0,mode)
  assert.equal(calls.length,['other','hidden','busy','weekly'].includes(mode)?0:1,mode)
  if(mode==='ok'){
   assert.deepEqual(calls,[['/war_plans','GET']]);assert.equal(writes[0].endpoint,'/district-progress')
   assert.deepEqual([...writes[0].body.finished],[3]);await ctx.refreshTkBranch();assert.equal(calls.length,1)
  }
  if(mode==='error')assert.equal(timers[0],120000)
 }
 console.log('branch checks passed')
})()
