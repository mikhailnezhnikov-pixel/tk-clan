'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
function part(a,b){const i=script.indexOf(a),j=script.indexOf(b,i+1);assert(i>=0&&j>i,a);return script.slice(i,j)}
const code=part('function gameApiCooldownRemainingMs(', 'async function gameApiFairSlot(')+
  part('function businessSlotIsActive(', 'async function finishPendingBusiness(')+
  part('function businessCanonicalPreflight(', 'function prepareOriginalBusinessRestore(');
function session(option=''){
  let now=1000000,scope='owner',until=now+22000;
  const calls=[],writes=[],errors=[],log=[],alerts=[],ticks=[];
  const old={buildingId:'B',slot:1,businessId:'T3-old',status:'ACTIVE',timer:0},pair=[{...old},'T3-new'];
  let slot={...old};
  const runner={running:false,state:{},signal:{aborted:false},
    start(){this.running=true},waitIfPaused:async()=>{},setStep(m){ticks.push(m)},
    finish(){this.running=false;this.done=true},fail(e){errors.push(e.message);this.running=false},reset(){this.running=false}};
  const c=vm.createContext({
    hkRunner:runner,hkFullyClosed:false,licenseState:{allowed:true},language:'ru',either:ru=>ru,
    businessBusy:false,requireLicense:()=>true,confirm:()=>true,alert:m=>alerts.push(m),log:m=>log.push(m),
    makePlan:()=>[pair],shopHiddenScope:()=>scope,playerDocument:{},businessWorkerState:()=>({max:1,busy:0}),
    hkAuthoritativePlayerRead:async()=>{
      calls.push(now);
      if(option==='changedSlot')slot.businessId='changed';
      if(option==='stock')c.inventory=[];
      if(option==='rejectRead'||option==='firstRead'&&calls.length===1||option==='lastRead'&&calls.length===2)
        throw limited(45);
      return {};
    },
    refreshBusinessData(){},renderPlan(){},preparedBusinessPlanSource:'',preparedBusinessPlan:null,
    layout:[old],inventory:[{businessId:'T3-new',quantity:1}],selectedSlots:new Set(),selectedStock:new Map(),
    businessDisplayName:id=>id,buildingSlotLabel:()=>'',findSlot:()=>slot,save(){},showVisualNotice(){},
    businessCanonicalMutation:async action=>{writes.push(action);slot.businessId=''},
    insertAndActivateBusinessCanonical:async(row,id)=>{writes.push('insert');if(option==='rejectWrite')throw limited(32);slot.businessId=id},
    restoreBusinessPairCanonical:()=>{writes.push('rollback')},
    Date:{now:()=>now},localStorage:{getItem:()=>String(until),setItem:(_,v)=>{until=+v}},apiBase:'game',
    gameApiRateLimitUntil:0,gameApiSlowUntil:0,gameApiNextRequestAt:0,gameApiRateGateTail:Promise.resolve(),
    GAME_API_429_SLOW_WINDOW_MS:30000,GAME_API_MIN_REQUEST_GAP_MS:2500,GAME_API_429_SLOW_GAP_MS:2500,GAME_API_READ_REQUEST_GAP_MS:500,
    SHOP_BUY_MIN_GAP_MS:500,SHOP_BUY_POST_429_GAP_MS:2500,recordDiagnostic(){},setHealth(){},hkNormalizedApiPath:p=>p,
    gameRetryDelay:async ms=>{
      now+=ms;
      if(option==='cancel')runner.signal.aborted=true;
      if(option==='changedAccount')scope='another';
      if(option==='changedPlan')pair[1]='another';
      if(option==='extend'&&now===1003000)until+=7000;
    },DOMException
  });
  vm.runInContext(code,c);
  const limited=sec=>c.gameApiRateLimitError('/player/me',{headers:{get:()=>String(sec)}});
  return {c,runner,ticks,calls,writes,log,alerts,errors,run:()=>c.executeBusinessPlan(),clock:()=>now,setTime:t=>now=t};
}
(async()=>{
  for(const [name,first] of [['',1022000],['extend',1029000],['firstRead',1022000],['lastRead',1022000]]){
    const t=session(name);await t.run();
    assert.equal(t.calls[0],first);assert.equal(t.ticks.some(s=>s.includes('22 сек.')),true);
    if(name.endsWith('Read'))assert.equal(t.calls.length,3);
    if(name==='firstRead')assert.equal(t.calls[1]-first,45000);
    if(name==='lastRead')assert.equal(t.calls[2]-t.calls[1],45000);
    assert.deepEqual(t.writes,['remove','insert']);assert(t.runner.done);assert.deepEqual(t.alerts,[]);
    assert(!t.c.businessBusy);assert.equal(t.errors.length,0);
  }
  for(const name of ['cancel','changedAccount','changedPlan','changedSlot','stock','rejectRead','rejectWrite']){
    const t=session(name);await t.run();assert(!t.runner.running);assert(!t.c.businessBusy);
    assert.deepEqual(t.writes,name==='rejectWrite'?['remove','insert']:[]);
    if(['cancel','changedAccount','changedPlan'].includes(name))assert.equal(t.calls.length,0);
    if(name==='rejectRead')assert.equal(t.calls.length,2);
    if(name.startsWith('reject'))assert.equal(t.log.filter(s=>s.includes('429')).length,1);
  }
  const t=session(),gate=()=>t.c.acquireGameApiRequestSlot('/player/business/insert','POST');
  await assert.rejects(gate(),{httpStatus:429,retryAfterMs:22000});
  for(const time of [1022000,1060000]){
    t.setTime(time);
    const send=path=>t.c.acquireGameApiRequestSlot(path,'POST');
    await send('/player/me');
    assert(t.c.gameApiNextRequestAt>time);
    for(const action of ['remove','insert','speedUp','activate']){
      await send('/player/business/'+action);
      assert.equal(t.clock(),time,action);
      assert.equal(t.c.gameApiNextRequestAt,time);
    }
    await send('/player/me');
    await send('/player/me');
    assert.equal(t.clock()-time,time===1022000?2500:200);
  }
  const blocked=t.c.gameApiRateLimitError('/player/business/remove',{headers:{get:()=>'45'}});
  await assert.rejects(gate(),{httpStatus:429,retryAfterMs:45000});
  t.setTime(t.clock()+blocked.retryAfterMs);
  const resumed=t.clock();
  await gate();await gate();assert.equal(t.clock(),resumed);
  console.log('PASS 22s, extension, Retry-After, stop, account, plan, slot, stock, no duplicate writes, business speed and cooldown');
})().catch(err=>{console.error(err);process.exitCode=1});
