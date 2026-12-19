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
assert(!script.includes('hk-fair-sum-limit'));
const safe=vm.runInNewContext(block('function costParts(', 'function walletAmount(')+
  block('function premiumReroll(', 'function itemFamily(')+'\nsafeReroll',context);
const paid={items:[{id:'item_event_nyear_cur',quantity:1}],currencies:[],clan_currency_cost:[]};
assert(safe(paid,false));
assert(!safe({...paid,clan_currency_cost:[{id:'gold',quantity:1}]},false));
assert(!safe({items:[],currencies:[{id:'cur_prem',quantity:1}],clan_currency_cost:[]},false));
const total=vm.runInNewContext(fairCode+'\nfairBoardTotal',context);
const qty=(id,quantity)=>({id,quantity});
const catalog={fairs:[{id:'f',fair_slots:[0,1,2,3,4,5].map(id=>({id}))}],shop_lots:[
  {id:'a',cost:{items:[qty('ticket',120000)],clan_currency_cost:[],currencies:[]}},
  {id:'b',cost:{items:[],clan_currency_cost:null,currencies:[qty('ticket','80000')]}},
  {id:'c',cost:{items:[],clan_currency_cost:[qty('gold',5000)],currencies:[]}},
  {id:'bad',cost:{items:[qty('ticket',-20)]}}
]};
const current={id:'f',fair_slots:[{id:0,shop_lot_id:'a'},{id:1,shop_lot_id:'b',is_vip:true},
  {id:2,shop_lot_id:null},{id:3,shop_lot_id:'a',is_bought:true},{id:4,shop_lot_id:''}]};
assert.equal(total(current,catalog),200000);
const extra=shop_lot_id=>({...current,fair_slots:[...current.fair_slots,{id:5,shop_lot_id}]});
assert.equal(total(extra('a'),catalog),320000);
assert.equal(total(extra('c'),catalog,true),205000);
assert.throws(()=>total(extra('c'),catalog),/Разные валюты/);
assert.throws(()=>total(extra('bad'),catalog),/слота/);
assert.throws(()=>total(extra('missing'),catalog),/слота/);
assert.throws(()=>total({id:'f',fair_slots:[{id:0,shop_lot_id:null}]},catalog),/нет товаров/);
// Event fair, three payment units, VIP lots, and out-of-order bonus placeholders.
const eventRows=[150000,250000,50000,10000,25000,150000,50000,150000,50000];
const eventShop={shop_lots:eventRows.map((amount,i)=>({id:'lot'+i,
  cost:{items:[qty(i===1?'star':i===7?'bell':'ball',amount)]}}))};
const eventBoard={id:'fair_event_base',fair_slots:[0,9,1,2,10,3,4,11,5,6,7,8].map(id=>({
  id,is_bought:false,is_vip:id>=6&&id<9,shop_lot_id:id<9?'lot'+id:'bonus_'+id+'_locked'
}))};
const count={};
assert.equal(total(eventBoard,eventShop,true,undefined,count),885000);
assert.equal(count.priced,9);
assert.throws(()=>total(eventBoard,eventShop,false),/Разные валюты/);
const active=structuredClone(eventBoard);
active.fair_slots[1].shop_lot_id='lot4';
assert.equal(total(active,eventShop,true),885000);
const expanded=structuredClone(active);
expanded.fair_slots.unshift({id:12,shop_lot_id:'mf_fairlot_event_business_tier3_1_locked'},
  {id:13,shop_lot_id:'missing'},{id:14,shop_lot_id:'lot1'});
assert.equal(total(expanded,eventShop,true),885000);
for(const row of expanded.fair_slots)if(row.id>=9)row.shop_lot_id='lot1';
for(const purchased of [0,3,6,9]){
  for(const row of expanded.fair_slots)row.is_bought=row.id<purchased;
  const left=eventRows.slice(purchased).reduce((a,b)=>a+b,0);
  if(purchased===9)assert.throws(()=>total(expanded,eventShop,true),/нет товаров/);
  else assert.equal(total(expanded,eventShop,true),left);
}
const withGap=structuredClone(active);
withGap.fair_slots=withGap.fair_slots.filter(s=>s.id!==1);
const config={...eventShop,fairs:[{id:active.id,fair_slots:active.fair_slots}]};
assert.equal(total(withGap,config,true),635000);
const partial={shop_lots:eventShop.shop_lots.filter(lot=>lot.id!=='lot1')};
assert.throws(()=>total(eventBoard,partial,true),/слота № 2 · lot1/);
const costNode={textContent:'250\u202f000'};
const card={dataset:{lotId:'lot1'},querySelector:()=>costNode,
  props:{id:1,lot:{id:'lot1',paymentId:'star'}}};
const tab={querySelectorAll:()=>[card],props:{fairView:{id:eventBoard.id}}};
const screenTotal=vm.runInNewContext(fairCode+'\nfairBoardTotal',{...context,
  document:{querySelectorAll:()=>[tab]},hkPetMissionsVisible:()=>true,
  hkPetMissionsProps:(node,match)=>match(node.props)?node.props:null});
assert.equal(screenTotal(eventBoard,partial,true),885000);
costNode.textContent='x1 250 000';
assert.throws(()=>screenTotal(eventBoard,partial,true),/слота № 2/);
costNode.textContent='250 000';
card.dataset.lotId=card.props.lot.id='stale';
assert.throws(()=>screenTotal(eventBoard,partial,true),/слота № 2/);
async function scenario(prices,change=false,trace=[]){
  let retry=change==='retry';
  const step=text=>assert(!text.includes('Сумма на поле'));
  const lot=(id,q)=>({id,cost:{items:[{id:'item_price',quantity:q}]}});
  const shop={shop_lots:[lot('cheap',10000),lot('regular',20000),lot('expensive',50000),lot('end',40000)]};
  const board=id=>({fair:[{id:'f',fair_slots:Array.from({length:15},(_,i)=>({id:i,shop_lot_id:i===8?id:i>=9?'unknown':'regular'})),fair_reroll_cost:{items:[]}}]});
  let calls=0,done=false,partial=false,error=null;
  const fields={only:{checked:change!=='off'},sum:{value:200000},'sum-mixed':{},'premium-reroll':{},'sum-now':{}};
  const ctx={...context,root:{querySelector:s=>fields[s.slice(9)]},shopHiddenScope:()=>1,selectedFairId:'f',
    hkRunner:{running:false,start(options){step(options.step)},waitIfPaused:async()=>{},setStep:step,finish(text){step(text);done=true},finishPartial(){partial=true},fail(e){error=e},reset(){}},
    fairPreparing:false,fairRunning:false,fairStop:false,hkFullyClosed:false,licenseState:{allowed:true},fairStartBlockedUntil:0,
    requireLicense:()=>true,moduleMutationBusy:()=>false,updateFairControls(){},renderFair(){},log(){},locale:()=>'en',
    fairDocument:null,playerDocument:null,shopViewDocument:null,confirm:()=>true,
    fairState:(id,d)=> (d||ctx.fairDocument).fair[0],safeReroll:()=>true,costParts:()=>[],
    fairRerollCapacity:()=>({free:true}),isEventFairState:()=>false,budgetDecision:()=>({allowed:true}),
    fairRunnerNote(text,type){trace.push([text,type])},fairRerollStateSignature:()=>({}),updateWalletFromResponse(){},fairRerollTimeoutError:()=>false,
    DOMException,apiJson:async(path,method,payload,a,b,c,d,guard)=>{
      if(path==='/shop/view')return shop;
      if(path==='/player/me')return board(prices[calls]);
      assert.equal(path,'/fair/reroll');
      if(change==='mode')fields.only.checked=false;
      else if(change===true)fields.sum.value=1;
      await guard();
      if(retry){retry=false;throw Error('HTTP 401')}
      calls++;
      if(change==='partial')return {fair:[]};
      return board(prices[calls]);
    }};
  const exec=vm.runInNewContext(fairCode+'\nrunFairSum',ctx);
  await exec();
  return {calls,done:done||fields["sum-now"].textContent?.startsWith("Цель достигнута"),partial,error};
}
(async()=>{
  assert.deepEqual(await scenario(['regular']),{calls:0,done:true,partial:false,error:null});
  assert.deepEqual(await scenario(['expensive','end']),{calls:1,done:true,partial:false,error:null});
  assert.deepEqual(await scenario([...Array(14).fill('expensive'),'cheap']),{calls:14,done:true,partial:false,error:null});
  for(const mode of [false,'retry','partial']){
    const trace=[];
    const result=await scenario(['expensive','expensive','expensive','end'],mode,trace);
    assert.equal(result.done,true,mode+" "+result.error);
    assert.deepEqual(trace,[['Сумма на поле · 210,000',''],['Сумма на поле · 210,000',''],['Сумма на поле · 200,000 ✓','ok']]);
  }
  const empty=[];
  const bad=await scenario(['expensive','unknown'],false,empty);
  assert.deepEqual(empty,[]);
  assert.equal(bad.calls,1);assert.match(bad.error.message,/слота/);
  assert.equal((await scenario(['expensive'],true)).calls,0);
  assert.equal((await scenario(['expensive'],'mode')).calls,0);
  assert.equal((await scenario(['expensive'],'off')).calls,0);
  console.log('Lapland and fair checks passed');
})().catch(err=>{console.error(err);process.exitCode=1});
