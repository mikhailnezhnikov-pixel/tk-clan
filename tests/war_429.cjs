'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('async function runWarCombat('),script.indexOf('function renderWars('));
async function run(mode,inline=false){
  let now=0,until=0,day=1,owner='one',passes=mode.startsWith('paid')?0:6;
  let fights=0,bought=0,accepted=0,limited=false,opponents=0,warId='war',defense=900000;
  const calls=[],messages=[],steps=[],expected=passes||1;
  const plan={paymentMode:passes?'FREE':'PREM',steps:Array.from({length:expected},()=>({payment:passes?'FREE':'PREM',cost:10}))};
  const runner={running:false,signal:{aborted:false},start(){this.running=true},waitIfPaused:async()=>{},
    setStep(s){steps.push(s)},finish(){this.done=true;this.running=false},fail(e){this.error=e.message;this.running=false},reset(){this.stopped=true;this.running=false}};
  const doc=()=>({passes}),active=()=>({id:warId,health:defense,initial_health:900000});
  const limit=()=>{limited=true;until=now+45000;throw Object.assign(Error('limit'),{httpStatus:429,retryAfterMs:45000})};
  const note=label=>{assert(now>=until,'unexpected request '+label);calls.push([label,now])};
  const c=vm.createContext({
    requireLicense:()=>true,licenseState:{allowed:true},hkRunner:runner,shopHiddenScope:()=>owner,gamePeriodBounds:()=>({dayStart:day}),
    warCombat:{loaded:true,activeWar:active(),available:passes,opponents:[1,2,3]},dailyWarPlan:()=>({plan}),warSelectedPlan:()=>plan,
    warPlanLabel:()=>'',warWeakestOpponent:()=>({id:String(opponents)}),warOpponentEffectivePower:()=>3,confirm:()=>true,
    gameApiCooldownRemainingMs:()=>Math.max(0,until-now),hkFullyClosed:false,WAR_FREE_PASS_ID:'pass',DOMException,
    Date:{now:()=>now},either:s=>s,locale:()=>'ru-RU',playerDocument:doc(),log:(s,type)=>messages.push([s,type]),
    pitCanonWhole:n=>Number(n),pitCanonResourceQuantity:(d,id)=>id==='pass'?d.passes:100,runtimeSmokeResetModule(){},hkRuntimeSmokeRecord(){},
    hkAuthoritativePlayerRead:async reason=>{note(reason);if(!limited&&((mode==='start'&&reason==='wars:preflight')||(mode==='final'&&reason==='wars:complete')))limit();return doc()},
    warFetchActiveBattles:async()=>{note('active');return{alliance_attack_war:active()}},
    warFetchOpponents:async()=>{note('opponents');opponents++;if(mode==='list'&&opponents===2)limit();return[1,2,3]},
    warFetchAttackCost:async()=>10,warCrystalRefillCost:n=>n,warAcceptResponse(){c.playerDocument=doc()},warWinrateSummary:()=>'',
    gameRetryDelay:async ms=>{
      now+=ms;
      if(now<until){
        if(mode==='stop')runner.signal.aborted=true;
        if(mode==='day')day++;
        if(mode==='account')owner='two';
        if(mode==='war')warId='another';
        if(mode==='dead')defense=0;
        if(mode==='extended'&&until-now===44000&&until<50000)until+=10000;
      }
    },
    apiJson:async(path,method,payload,auth,retries,timeout,source,check)=>{
      await check();note(source);
      if(source==='wars:buy'){bought++;if(mode==='paidLimit')limit();passes++;return{}}
      fights++;
      if(mode==='timeout')throw Error('timeout');
      if(mode==='paidFight'&&fights===1)limit();
      if((mode==='repeat'&&fights>=2)||(fights===2&&!limited&&mode!=='normal'&&mode!=='final')){
        if(mode==='spent')passes--;
        limit();
      }
      passes--;accepted++;defense-=1225;
      return{battle_result:{is_win:true},alliance_attack_war:active()};
    },
    renderWars(){},loadWarCombat:async()=>{},readPublicWar:async()=>({}),warLastReadAt:0,warSnapshot:null
  });
  vm.runInContext(code,c);await c.runWarCombat(inline?{plan}:undefined);
  assert(!runner.running);
  return{runner,calls,messages,steps,fights,accepted,bought,opponents,passes};
}
(async()=>{
  for(const mode of ['normal','limit','extended','start','list','final']){
    const t=await run(mode);
    assert(t.runner.done,mode+' '+t.runner.error);assert.equal(t.accepted,6);assert.equal(t.passes,0);assert.equal(t.bought,0);
    if(['limit','extended'].includes(mode)){
      assert.equal(t.fights,7);assert.equal(t.opponents,7);
      const resume=t.calls.findIndex(a=>a[0]==='wars:resume');
      assert.deepEqual(t.calls.slice(resume,resume+4).map(a=>a[0]),['wars:resume','active','opponents','wars:fight']);
      assert.equal(t.calls[resume][1]-t.calls[resume-1][1],mode==='extended'?55000:45000);
    }
  }
  for(const mode of ['stop','account','day','war','spent','repeat','timeout','dead']){
    const t=await run(mode);
    assert.equal(t.fights,mode==='repeat'?3:mode==='timeout'?1:2);
    if(mode==='dead')assert(t.runner.done);else if(mode==='stop')assert(t.runner.stopped);else assert(t.runner.error);
  }
  const paid=await run('paidLimit');assert.equal(paid.bought,1);assert.equal(paid.fights,0);assert(paid.runner.error);
  const once=await run('paidFight');assert.equal(once.bought,1);assert.equal(once.accepted,1);
  const daily=await run('repeat',true);assert(daily.runner.error.includes('1/6'));assert.equal(daily.messages.filter(([s])=>s.includes('429')).length,0);
  assert.equal((await run('repeat')).messages.filter(([s])=>s.includes('429')).length,1);
  console.log('PASS war cooldown, 6 fights, extended wait, no repeat on changed state, payment, stop, log');
})().catch(err=>{console.error(err);process.exitCode=1});
