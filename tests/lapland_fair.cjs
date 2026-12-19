'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const block=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+1);assert(i>=0&&j>i,a);return script.slice(i,j)};
const context={
  escapeHtml:String,either:ru=>ru,
  HK_PITS_CANON_DEFINITIONS:['normal','boss','gang'].map(id=>({id,currencyId:id})),
  pitCanonActiveState:(id,doc)=>doc.active||null,pitRaceSnapshot:()=>({is_finish:true}),
  pitCanonResourceQuantity:(d,type)=>d[type]||0,pitCanonCurrencyMax:()=>100
};
const route=vm.runInNewContext(block('const hkRoute =','const hkEquipment =')
  .replace('return {open,render};','return {routes,checkStep,lapCost,forecast,reference,samePit,weight:r=>{rates=r;byPoints=true}};')+'\nhkRoute',context);
const lap=route.lapland;
assert.equal(lap.reference.length,20);
assert.equal(lap.forecast(lap.reference).battles,1145);
assert.deepEqual({...lap.forecast(lap.reference).totals},{normal:395,boss:540,rats:210});
assert.equal(lap.forecast(lap.reference).points,null);
const nodes=lap.reference.map(({pit,qty},i)=>[{
  node_index:i+1,battle_type:({normal:'PIT',boss:'PIT_2',rats:'PIT_GENERALS'})[pit],
  conditions:{multiplier:qty},finished:false,unlock_state:i?'LOCKED':'OPENED'
}]);
const graph=nodes.map((_,i)=>({index:i+1,level:i,next:i===19?[]:[i+2]}));
nodes[0].push({...nodes[0][0],node_index:21,battle_type:'PIT',conditions:{multiplier:10}});
graph.push({index:21,level:0,next:[2]});
const game={graph,config:{nodes}},doc={normal:50,boss:15,cur_pit_generals_pass:10};
let [best]=lap.routes(game,game,doc,1);
assert.equal(best.value,1145);
assert.equal(best.next.id,1);
assert.equal(lap.checkStep({doc},best),'');
lap.weight({normal:3,boss:1,rats:2});
assert.equal(lap.routes(game,game,doc,1)[0].next.id,21);
nodes[0][0].finished=true;
assert.equal(lap.routes(game,game,doc,1)[0].next.id,2);
assert.equal(lap.routes(game,game,doc,1).length,1);
const pit={is_finish:false,region_id:'lap',war_plan_slot:'regional_war_plan_slot',war_plan_node_index:1,mass_multiplier:15};
assert(route.samePit(pit,'lap',best.next));
assert(!lap.samePit(pit,'lap',best.next));
pit.war_plan_slot='event_regional_war_plan_slot';
assert(lap.samePit(pit,'lap',best.next));
assert(!route.samePit(pit,'lap',best.next));
const item=id=>({id,quantity:5}),cost=(...items)=>({nextLevelUp:{costs:{items}}});
const nut=item('item_event_nyear_cur_lapnut'),token=item('item_event_nyear_cur_laptoken');
assert(lap.lapCost(cost(nut),false));
assert(lap.lapCost(cost(nut,token),true));
assert(!lap.lapCost(cost(nut,item('item_pit_token')),true));
assert(!lap.lapCost(cost(token),false));
assert(!lap.lapCost(cost(nut,nut),false));
assert(!lap.lapCost({nextLevelUp:{costs:{items:[nut],currencies:[item('cur_prem')]}}},false));
const lane=vm.runInNewContext(block('function gameApiFastLaneGap(','async function acquireGameApiRequestSlot(')+'\ngameApiFastLaneGap',{hkNormalizedApiPath:v=>v});
assert.equal(lane('/player/hamster/lvlUp','POST'),900);
assert.equal(lane('/player/hamster/lvlUp/view','POST'),500);
assert.equal(lane('/other','POST'),null);

const fairCode=block('async function fairSpin(','async function runFair(){');
assert(!fairCode.includes('/shop/buy')&&!fairCode.includes('executeFairPurchase'));
async function scenario(prices,limit=5,change=false){
  const lot=(id,q)=>({id,cost:{items:[{id:'item_price',quantity:q}]}});
  const shop={shop_lots:[lot('cheap',10000),lot('regular',20000),lot('expensive',30000)]};
  const board=id=>({fair:[{id:'f',fair_slots:Array.from({length:10},(_,i)=>({id:i,shop_lot_id:i===9?id:'regular'})),fair_reroll_cost:{items:[]}}]});
  let calls=0,done=false,partial=false,error=null;
  const fields={sum:{value:200000},'sum-limit':{value:limit},'sum-mixed':{},'premium-reroll':{},'sum-now':{}};
  const ctx={...context,root:{querySelector:s=>fields[s.slice(9)]},shopHiddenScope:()=>1,selectedFairId:'f',
    hkRunner:{running:false,start(){},waitIfPaused:async()=>{},setStep(){},finish(){done=true},finishPartial(){partial=true},fail(e){error=e},reset(){}},
    fairPreparing:false,fairRunning:false,fairStop:false,hkFullyClosed:false,licenseState:{allowed:true},fairStartBlockedUntil:0,
    requireLicense:()=>true,moduleMutationBusy:()=>false,updateFairControls(){},renderFair(){},log(){},locale:()=>'en',
    fairDocument:null,playerDocument:null,shopViewDocument:null,confirm:()=>true,
    fairState:(id,d)=> (d||ctx.fairDocument).fair[0],safeReroll:()=>true,costParts:()=>[],
    fairRerollCapacity:()=>({free:true}),isEventFairState:()=>false,budgetDecision:()=>({allowed:true}),
    fairRunnerNote(){},fairRerollStateSignature:()=>({}),updateWalletFromResponse(){},fairRerollTimeoutError:()=>false,
    DOMException,apiJson:async(path,method,payload,a,b,c,d,guard)=>{
      if(path==='/shop/view')return shop;
      if(path==='/player/me')return board(prices[0]);
      assert.equal(path,'/fair/reroll');
      if(change)fields.sum.value=1;
      await guard();
      return board(prices[++calls]);
    }};
  const exec=vm.runInNewContext(fairCode+'\nrunFairSum',ctx);
  await exec();
  return {calls,done:done||fields["sum-now"].textContent?.startsWith("Цель достигнута"),partial,error};
}
(async()=>{
  assert.deepEqual(await scenario(['regular']),{calls:0,done:true,partial:false,error:null});
  assert.deepEqual(await scenario(['expensive','regular']),{calls:1,done:true,partial:false,error:null});
  assert.deepEqual(await scenario(['expensive','expensive'],1),{calls:1,done:false,partial:true,error:null});
  assert.equal((await scenario(['expensive','unknown'])).calls,1);
  assert.equal((await scenario(['expensive'],1,true)).calls,0);
  console.log('Lapland and fair checks passed');
})().catch(err=>{console.error(err);process.exitCode=1});
