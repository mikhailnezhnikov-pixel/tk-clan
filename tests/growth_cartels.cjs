'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const src=fs.readFileSync(process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const extract=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,a);return src.slice(i,j);};
const code=[extract('function costParts(','function walletAmount('),extract('function growthContainers(','const GROWTH_DONOR_STATE_ROWS='),extract('function growthArray(','function growthInventoryMap('),extract('function growthNutCost(','function growthHasClanCost('),extract('function growthLevelAction(','async function growthLoadLive('),extract('function growthResponseArray(','function growthMergeMutation('),extract('function growthBudgetAllows(','async function growthRunPriorityCopiesCore('),extract('async function growthRefreshEntity(','function growthGeneralWeightedTarget('),extract('async function growthFillPreviews(','function growthCopyFamily('),extract('function growthBestHamster(','function growthHamsterCurrencyAudit('),extract('async function growthRunLevelsCore(','async function growthRunHamstersCore(')].join('\n');
const clone=structuredClone;
const cH={currencies:[{id:'cur_nut',quantity:5}]},cG={currencies:[{id:'cur_nut',quantity:5}],items:[{id:'item_pit_token',quantity:2}]};
function row(id,kind,more={}){return {hamster_id:id,level:10,nextLevelUp:{costs:kind==='general'?cG:cH},...more};}
function environment({kind='general',rows,rate=false,missing=false,series=false,pit=2}={}){
 const key=kind==='general'?'player_hamster_generals':'playerHamsters';
 const state={playerHamsters:[],player_hamster_generals:[],currencies:[{id:'cur_nut',quantity:100}],items:[{id:'item_pit_token',quantity:pit}]};state[key]=rows||[row('first',kind)];const calls=[],logs=[],waits=[];
 const find=(key,id)=>state[key].find(r=>r.hamster_id===id);
 const ctx=vm.createContext({growthState:state,playerDocument:state,hkStateStore:{snapshot:state},hkRunner:{state:{startedAt:1},note(m,k){logs.push([m,k])},setStep(m){logs.push([m,'step'])}},GROWTH_GENERAL_BUDGET_ID:'item_pit_token',GROWTH_HAMSTER_BUDGET_ID:'cur_nut',GROWTH_ACTION_SAFETY:30,growthUpgradeProgress:null,growthLevelPreviews:new Map(),growthNormalizeDonorState:()=>{},growthHamsterMaxLevel:()=>150,growthGeneralWeightedTarget:()=>false,growthHamsterWeightedTarget:()=>false,growthGeneralById:(s,id)=>find('player_hamster_generals',id),growthHamsterById:(s,id)=>find('playerHamsters',id),growthFindNamed:(d,k,id)=>(d[k]||[]).find(r=>r.hamster_id===id),growthMergeMutation:(d)=>{for(const k of ['playerHamsters','player_hamster_generals'])for(const r of d[k]||[]){const existing=find(k,r.hamster_id);Object.assign(existing,r);}return state;},growthResponseHasResource:()=>false,growthCostSnapshot:()=>new Map(),growthApplyCostFallback:()=>{},growthResponseHas:()=>false,growthTotalPower:()=>0,growthFreshLevelPreview:id=>find('playerHamsters',id),growthCheckpoint:async()=>{},growthStateError:()=>false,sleep:async ms=>waits.push(ms),either:(a,b)=>a,locale:()=> 'en-US',growthDisplayName:id=>id,paymentLabel:id=>id,log:(m)=>logs.push(m),apiJson:async(p,m,b)=>{
   calls.push([p,m,b]);assert.equal(m,'POST');const r=find(key,b.hamster_id);assert(r);
   if(p.endsWith('/view')){if(rate){const e=Error('429');e.name='HKRateLimitError';throw e;}const result=clone(r);if(result.nextLevelUp&&!missing)result.nextLevelUp.diff=Number(r.hamster_id==='third'?30:10);return {[key]:[result]};}
   assert.equal(p,'/player/hamster/lvlUp');assert.equal(b.level_multiple,1);return {[key]:[{...clone(r),level:r.level+1,nextLevelUp:series==='costs'?{costs:clone(r.nextLevelUp.costs)}:series?clone(r.nextLevelUp):null}]};
 }});vm.runInContext(code,ctx);return {ctx,state,calls,logs,waits};
}
(async()=>{
 for(const kind of ['hamster','general'])for(const setting of ['missing','equal','different','partial','catalog','excluded','weak']){
 const ids=['blue','brown','green','khaki','orange','red','violet','turquoise'];
 const rows=ids.flatMap((f,i)=>Array.from({length:6},(_,j)=>{const r=row(f+'_'+j,kind,{faction_id:f});if(setting==='catalog')delete r.faction_id;
 if(setting==='partial'&&i===0)r.nextLevelUp.diff=5;
 if(['equal','different','weak'].includes(setting))r.nextLevelUp.diff=setting==='different'&&i===1?20:10;return r;}));
 const e=environment({kind,series:true,pit:24,rows});
 e.ctx.growthStaticHamsters=()=>rows.map(r=>({id:r.hamster_id,faction_id:r.hamster_id.split("_")[0]}));
 if(setting==='weak')e.state.playerFactions=ids.map(id=>({id,power:id==='brown'?40:50}));
 if(setting==='excluded'){
   if(kind==='general')continue;
   const excluded=new Set(rows.filter(r=>r.faction_id==='blue').map(r=>r.hamster_id));
   await e.ctx.growthRunLevelsCore(e.state,{limit:5,spent:0,excluded},1);
   assert(!e.calls.some(r=>excluded.has(r[2].hamster_id)));
   assert.equal(e.calls.filter(r=>r[0].endsWith('/lvlUp')).length,1);
   continue;
 }
 if(kind==='general')await e.ctx.growthRunGeneralsCore(e.state,{generalPitPercent:100,generalLevelUpMode:'x1',generalMobsterPitWeight:1});else await e.ctx.growthRunLevelsCore(e.state,{limit:60,spent:0},1);
 const reads=e.calls.filter(x=>x[0].endsWith('/view')).map(x=>x[2].hamster_id),writes=e.calls.filter(x=>x[0].endsWith('/lvlUp')).map(x=>x[2].hamster_id);
 assert.equal(writes.length,12);
 if(kind==='general'){
   const t=e.ctx.hkRunner.state.generalProgress;
   assert.equal(t.count,12);assert.equal(t.levels,12);assert.equal(t.nuts,60);assert.equal(t.pit,24);
   assert(t.approxPit&&t.approxNuts&&t.approxGain);
   const receipts=e.logs.filter(r=>Array.isArray(r)&&r[1]==='ok');
   assert.equal(receipts.length,12);
   assert(receipts.every(r=>r[0].includes('силы / жетон')));
 }
 const factions=writes.map(id=>id.split('_')[0]);
 if(setting==='weak')assert.equal(factions[0],'brown');
 if(setting==='different')assert.deepEqual([...new Set(factions)],['brown']);
 else if(setting==='partial'){
   assert(!factions.includes('blue'));
   assert.equal(new Set(factions.slice(0,7)).size,7);
 }else assert.equal(new Set(factions.slice(0,8)).size,8);
 assert.equal(reads.length,({partial:7,missing:8,catalog:8})[setting]||0);
 assert.equal(e.waits.filter(n=>[300,350,1000].includes(n)).length,0);
 if(reads.length)assert.equal(e.calls.findIndex(r=>r[0].endsWith('/lvlUp')),reads.length);
 console.log(kind,setting,'OK');
 }
})().catch(err=>{console.error(err);process.exitCode=1})
