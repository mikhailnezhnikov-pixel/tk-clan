'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
function part(a,b){const i=script.indexOf(a),j=script.indexOf(b,i+1);assert(i>=0&&j>i,a);return script.slice(i,j)}
const code=part('function gameApiCooldownRemainingMs(', 'async function gameApiFairSlot(')+
 part('function rumorHunterType(', 'function rumorHunterAccountResearch(')+
 part('HKRumorCityHunter.prototype.doSearch=', 'function rumorHunterQueuedCities(');
function simulate(mode=''){
  let now=1000000,stored=0,reads=0,changed=false;
  const calls=[],lease={deadline:now+90000};
  function Hunter(){}
  const c=vm.createContext({
    HKRumorCityHunter:Hunter,rumorHunterLease:lease,performance:{now:()=>now},Date:{now:()=>now},hkFullyClosed:false,
    hkRunner:{signal:{aborted:false},setStep(){},waitIfPaused:async()=>{}},DOMException,apiBase:'game',
    localStorage:{getItem:()=>stored,setItem:(key,v)=>stored=+v},gameApiRateLimitUntil:0,gameApiSlowUntil:0,gameApiNextRequestAt:0,gameApiRateGateTail:Promise.resolve(),
    GAME_API_429_SLOW_WINDOW_MS:30000,GAME_API_MIN_REQUEST_GAP_MS:2500,GAME_API_429_SLOW_GAP_MS:2500,GAME_API_READ_REQUEST_GAP_MS:500,
    SHOP_BUY_MIN_GAP_MS:500,SHOP_BUY_POST_429_GAP_MS:2500,recordDiagnostic(){},setHealth(){},hkNormalizedApiPath:p=>p,
    RUMOR_HUNTER_JACKPOTS:3,rumorGameWaitingDate:'',playerDocument:{},either:ru=>ru,
    gameRetryDelay:async ms=>{now+=ms},rumorHunterSleep:async ms=>{now+=ms;if(mode==='lease')c.rumorHunterLease=null;if(mode==='scope')changed=true},
    dailyAssertApiReady:()=>assert(now>=stored),dailyRethrowControlError:e=>{if(e.httpStatus===429)throw e},
    requireRumorSearchScope:()=>{if(changed)throw Error('changed')},rumorHistoryCell:()=>mode==='history'?'rumor_normal':'',
    rumorHunterPushProgress(){},rumorRememberConfirmed(){},rumorConfirmedId:r=>r.rumor_id||'',
    hkAuthoritativePlayerRead:async()=>{reads++;assert(now>=stored);return mode==='missing'?{}:mode==='saved'?{rumor_id:'rumor_jackpot'}:{rumors:{researched_cells:[]}}},
    rumorWaitForOpeningRetry:async wait=>{wait.count++;now+=5000},
    apiJson:async(path,method,payload,auth,retry,ms,origin,before)=>{
      await c.acquireGameApiRequestSlot(path,method,origin);await before();calls.push(now);
      if(mode==='opening'&&calls.length===1)throw Object.assign(Error('new rumors are not available'),{httpStatus:409});
      if(mode==='invalid')throw Object.assign(Error('no rumor'),{httpStatus:406});
      if(mode==='repeat'||(calls.length===1&&mode&&!['opening','invalid'].includes(mode)))throw c.gameApiRateLimitError(path,{headers:{get:()=>'45'}});
      return {rumor_id:'rumor_trash'};
    }
  });
  vm.runInContext(code,c);
  const hunter=Object.assign(new Hunter(),{scope:'player',date:'today',lease,observations:new Map,invalid406:new Set,coordToGid:new Map([['1','a'],['2','b']]),probeReasons:new Map,searchable:new Set(['1','2']),posts:0,probes:0,wait409:0,log(){},display:x=>x,jackpots:()=>new Set()});
  return {calls,hunter,read:()=>reads,run:(k='1')=>hunter.doSearch(k,'test'),clock:()=>now,collect:()=>c.acquireGameApiRequestSlot('/rumors/search','POST','rumors:collect')};
}
(async()=>{
  let t=simulate();await t.run();await t.run();await t.run('2');assert.deepEqual(t.calls,[1000000,1001000]);
  await t.collect();const start=t.clock();await t.collect();assert.equal(t.clock()-start,2500);
  t=simulate('retry');await t.run();await t.run('2');assert.deepEqual(t.calls,[1000000,1045000,1047500]);assert.equal(t.read(),1);
  t=simulate('repeat');await assert.rejects(t.run(),{httpStatus:429});assert.equal(t.calls.length,2);
  t=simulate('saved');assert.equal((await t.run()).type,'JACKPOT');assert.equal(t.calls.length,1);
  t=simulate('missing');await assert.rejects(t.run(),/сверить/);assert.equal(t.calls.length,1);
  t=simulate('lease');assert.equal((await t.run()).source,'lease');assert.equal(t.read(),0);
  t=simulate('scope');await assert.rejects(t.run(),/changed/);assert.equal(t.read(),0);
  t=simulate('opening');await t.run();assert.equal(t.hunter.wait409,1);assert.equal(t.calls[1]-t.calls[0],5000);
  t=simulate('history');await t.run();assert.equal(t.calls.length,0);
  t=simulate('invalid');await t.run();await t.run();assert.equal(t.calls.length,1);
  console.log('PASS rumor hunt pacing, daily collection, 406, 409, 429, recovered cells, history, assignment and account');
})().catch(err=>{console.error(err);process.exitCode=1});
