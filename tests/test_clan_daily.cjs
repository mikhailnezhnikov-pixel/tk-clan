const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8')
function part(a,b){const start=script.indexOf(a),end=script.indexOf(b,start);assert(start>=0&&end>start);return script.slice(start,end)}
const code=part('function clanShopHistoryHash','function clanShopPurchaseHistoryRows')+part('let clanActivityAutoBusy=','// TK weekly results.')+part('async function syncClanActivityAutomatic','let clanActivityHistorySyncing=')
assert(script.includes('function installClanShopDomHistoryCapture(){scheduleClanActivity();'))
let now=Date.parse('2026-12-15T10:59:55Z')
const item={timestamp:Date.parse('2026-12-14T16:00:00Z'),member_id:1,nickname:'fixture',shop_lot_id:'a'}
function session(store=new Map()){
 const sent=[],reads=[],timers=[]
 const c=vm.createContext({
  Date:class extends Date{static now(){return now}},hkStorageDb:true,
  hkStorageTransaction:async(_,f)=>f({get:k=>store.get(k),put:(v,k)=>store.set(k,v)}),
  setTimeout:(f,ms)=>{timers.push(f);return 1},document:{hidden:false},navigator:{},hkFullyClosed:false,
  licenseState:{allowed:true,playerId:'me',token:'yes'},apiHeaders:{Authorization:'test'},
  gameApiCooldownRemainingMs:()=>0,hkRunner:{running:false},tkBranchBusy:false,tkWeeklyBusy:false,clanSkillScanning:false,
  playerDocument:{player:{id:'me'}},playerIdentity:p=>p.id,gameText:n=>n,CLAN_SHOP_FACT_API_BASE:'fixture',
  log:()=>{},recordDiagnostic:()=>{},gameRetryDelay:async()=>{},
  apiJson:async(path,method)=>{
   assert.equal(method,'GET');reads.push(path)
   if(c.limited)throw Object.assign(Error('limited'),{httpStatus:429})
   if(c.change)c.playerDocument.player.id='other'
   if(path==='/clan/skill_lines/history')return {clan_skill_lines_history:[{...item,level:2}]}
   if(path==='/clan/shop_history')return {clan_shop_lot_history:c.empty?[]:c.partial?[item,{...item,shop_lot_id:'old'}]:[item,item]}
   if(path==='/shop/view')return {shop_lots:[{id:'a',lot_view:{name:c.english?'Clan Skill Points x15':'cur_clan_skill_point_name',quantity:15}}]}
   throw Error('unexpected path')
  },
  licensedServerJson:async(_,path,{rows})=>{
    assert.equal(path,'/clan-activity/automatic');sent.push(rows)
    return {ok:true,received:c.badAck&&rows[0].kind==='purchase'?0:rows.length}
  }
 })
 vm.runInContext(code,c)
 return {c,store,sent,reads,timers,run:()=>c.syncClanActivityAutomatic()}
}
;(async()=>{
 const cooling=session();cooling.c.gameApiCooldownRemainingMs=()=>22000;await cooling.run();assert.equal(cooling.reads.length,0);assert.equal(cooling.store.size,0)
 const x=session();x.c.scheduleClanActivity();x.c.tkBranchBusy=true;await x.timers.shift()()
 assert.equal(x.reads.length,0);x.c.tkBranchBusy=false;await x.timers.shift()()
 assert.deepEqual(x.sent.map(a=>a.length),[2,1])
 const [one,two]=x.sent[0];assert.notEqual(one.event_key,two.event_key);assert.equal(one.day,'2026-12-15')
 assert.equal(one.delta,15)
 await x.run();assert.equal(x.sent.length,2)
 now+=5000;await x.run();assert.equal(x.sent.length,4)
 assert.equal(x.sent[2][0].event_key,one.event_key)
 const y=session();y.c.english=true;y.c.badAck=true;await y.run()
 assert.equal(y.sent[0][0].event_key,one.event_key)
 const resumed=session(y.store);await resumed.run();assert.equal(resumed.sent.length,0)
 now+=900000;await resumed.run();assert.equal(resumed.reads.length,0);assert.equal(resumed.sent[0][1].event_key,two.event_key)
 const z=session();z.c.partial=true;await z.run();assert.deepEqual(z.sent.map(a=>a.length),[1,1])
 now+=3600000;z.c.partial=false;await z.run();assert.deepEqual(z.sent.map(a=>a.length),[1,1,2])
 const k=session();k.c.limited=true;await k.run();k.c.limited=false;now+=3599999;await k.run();assert.equal(k.reads.length,1)
 now++;await k.run();assert.equal(k.sent.length,2)
 const empty=session();empty.c.empty=true;await empty.run();assert.equal(empty.sent[0][0].kind,'skill');assert.equal(empty.sent.length,1)
 const sw=session();sw.c.change=true;await sw.run();assert.equal(sw.sent.length,0)
 console.log('Daily activity checks passed')
})()
