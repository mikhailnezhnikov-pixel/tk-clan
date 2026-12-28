'use strict';
// Run with Node, no game account or network.
const assert=require('node:assert/strict'),vm=require('node:vm');
const src=require('node:fs').readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const read=(start,end)=>{
  const a=src.indexOf(start),b=src.indexOf(end,a+1);
  assert(a>=0&&b>a,start);return src.slice(a,b);
};
const m=vm.runInNewContext(read('function hkDoorsModel(){','const hkDoors=(()=>{')+'hkDoorsModel()');
const slot=(id,key)=>({id,shop_lot_id:m.lotPrefix+key,is_bought:false});
const profile=(...items)=>({fair:[{id:'fair_default',fair_slots:[]},{id:m.fairId,fair_slots:items}]});
const summarize=(data,c=m.catalog(),lang='ru')=>JSON.parse(JSON.stringify(m.summarize(m.profile(data),c,lang)));
assert.equal(m.profile({}),null);
assert.equal(m.profile({fair:[]}),null);
const demo=profile(slot(3,'invest_a_hard'),slot('1','caps_b_easy'),slot(2,'tools_b_medium'));
const [left,center,right]=summarize(demo);
assert.equal(left.id,1);
assert.deepEqual(left.entry,{cur_cap:10});
assert.deepEqual(left.total,{cur_cap:250010,cur_prem:25});
assert.equal(center.entry.cur_prem,500);
assert.equal(center.total.cur_prem,650);
assert.equal(right.total.cur_prem,2300);
assert.deepEqual(right.reward,{item_event_nyear_cur_lapnut:90000,item_event_nyear_cur_laptoken:7500000});
assert.equal(right.total.item_invest_cur,4000000);
const ranks=['easy','medium','hard'];
for(const material of ['caps','tools','nuts','invest','pit'])for(const variant of ['a','b']){
  const rows=summarize(profile(...ranks.map((level,i)=>slot(i+1,material+'_'+variant+'_'+level))));
  for(const [i,d] of rows.entries()){
    assert.equal(d.stages.length,15);
    assert.deepEqual(d.stages.map(x=>x.number),Array.from({length:15},(_,j)=>j+1));
    assert.equal(d.reward.item_event_nyear_cur_lapnut,[2250,45000,90000][i]);
    assert.equal(d.reward.item_event_nyear_cur_laptoken,[1875000,3750000,7500000][i]);
    assert.equal(d.total.cur_prem,[25,650,2300][i]);
    assert(d.stages.some(t=>t.unknownGoal&&t.title.includes('?')));
  }
}
assert(summarize(profile(slot(2,'tools_b_easy'))).every(d=>d.error==='slot'));
assert.equal(summarize(profile(slot(2,'tools_b_medium'),slot(2,'nuts_b_medium')))[1].error,'slot');
assert.equal(summarize(profile({id:1,shop_lot_id:'unrelated',is_bought:true}))[0].bought,true);
const catalog=m.catalog(),zone='event_nyear_26_surprises_caps_b_easy';
const raw=Array.from({length:16},(_,i)=>({quest_id:'qst_'+zone+'_'+i,
  meta:{zone,number:i,name:zone.split('caps_b_easy')[0]+(i===1?'fair':'caps_paid')+'_name'},
  claim_costs:i>1?{currencies:[{id:'cur_cap',quantity:1}]}:undefined,
  reward_view:{items:[{id:'bonus',count:10},{id:'bonus',quantity:'2'}]}}));
const lot={id:m.lotPrefix+'caps_b_easy',cost:{currencies:[{id:'cur_cap',quantity:20}]}};
const q=()=>structuredClone(raw);
catalog.chains=m.quests(q().reverse());catalog.entries=m.lots([lot]);
catalog.labels.ru=m.labels({event_nyear_26_surprises_fair_name:'Ярмарка × {{count}}'});
demo.quests={daily:{player:[{id:'qst_'+zone+'_1',goal:0}]}};
const updated=summarize(demo,catalog);
assert.equal(updated[0].stages[0].title,'Ярмарка × 0');
assert.equal(updated[0].stages[0].unknownGoal,false);
assert.deepEqual(updated[0].paid,{cur_cap:14});
assert.deepEqual(updated[0].total,{cur_cap:34});
assert.deepEqual(updated[0].reward,{bonus:180});
assert.equal(updated[1].error,'catalog');
assert.equal(summarize(demo,catalog,'en')[0].stages[0].title,'Buy 0 lots at fairs');
for(const change of [
  x=>x.pop(), x=>x[3].meta.number=2, x=>x[4].quest_id=x[2].quest_id,
  x=>delete x[1].reward_view, x=>delete x[2].claim_costs,
  x=>x[3].claim_costs.currencies[0].quantity=-5, x=>x[4].reward_view.items[0].count=null,
  x=>x[4].reward_view.items[0].count=Number.MAX_SAFE_INTEGER
]){
  const broken=q();change(broken);catalog.chains=m.quests(broken);
  assert.equal(summarize(demo,catalog)[0].error,'catalog');
}
catalog.chains=m.quests(raw);
for(const lots of [[],[lot,lot],[{...lot,cost:null}],[{...lot,external_cost:true}]]){
  catalog.entries=m.lots(lots);
  assert.equal(summarize(demo,catalog)[0].error,'catalog');
}
const states=vm.runInNewContext(read('function fairStates(documentValue=', 'function fairState(id,')+'fairStates');
assert.equal(states(demo).length,1);
assert.equal(states(demo)[0].id,'fair_default');
const normalize=vm.runInNewContext(read('function normalizeFairCatalog(', 'async function gameRetryDelay(')+'normalizeFairCatalog');
assert.equal(normalize({shop_lots:[lot]}).length,0);
const script=read('const hkDoors=(()=>{','const hkRoute =');
assert(!/localStorage|sessionStorage|setInterval|\bfetch\(|XMLHttpRequest/.test(script));
assert.equal(script.split('apiJson(').length,2);
assert(script.includes('apiJson("/player/me","POST",null,false,0,18000,"doors:profile")'));
console.log('PASS 30 door combinations, 450 stages, live data priority, unknown goals, invalid catalogs, fair isolation and read-only refresh');
// Defensive check at the common mutation boundary, including stale saved presets.
const send=vm.runInNewContext(read('async function apiJson(path,','async function hkAuthoritativePlayerRead(')+'apiJson',{
  hkFullyClosed:false,hkRequestSource:()=>({}),hkIsMutationRequest:()=>true,either:ru=>ru,
  hkPlayerReadEpoch:0,dailyCombatBeforeSend:null,hkMutationGate:{run(){throw Error('regular request reached gate')}}
});
(async()=>{
  for(const [path,payload] of [
    ['/shop/buy',{shop_lot_id:lot.id}],
    ['/shop/buy',{fair_id:m.fairId,slot_id:1}],
    ['/fair/reroll',{fair_id:m.fairId}],
    ['/quest/claim',{quest_id:raw[1].quest_id}]
  ])await assert.rejects(send(path,'POST',payload),/только для просмотра/);
  await assert.rejects(send('/shop/buy','POST',{fair_id:'fair_default'}),/regular request reached gate/);
  console.log('PASS saved preset protection, no door purchases, rerolls or claims, regular fair unaffected');
})().catch(err=>{console.error(err);process.exit(1)});
