'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('const hkRoute ='),script.indexOf('const hkEquipment ='));
const types=['normal','boss','gang'],ticket='item_pit_pass_ticket',hour=3600000;
const route=vm.runInNewContext(code.replace('return {open,render};',
  'rounds={normal:40,boss:26,gang:40};return {routes,districtBudget,scheduleDistrict,personalForecast,districtWeek};')+'\nhkRoute',{
  escapeHtml:String,either:ru=>ru,
  HK_PITS_CANON_DEFINITIONS:types.map(id=>({id,currencyId:id})),
  pitCanonActiveState:(id,d)=>d[id]?.is_finish===false?d[id]:null,pitRaceSnapshot:(id,d)=>d[id],
  pitCanonResourceQuantity:(d,id)=>d.balance[id]??0,pitCanonCurrencyMax:(d,id)=>d.cap[id]??0
});
const sat=Date.parse('2026-12-19T13:00:00Z'),end=Date.parse('2026-12-22T12:00:00Z');
const budget=(doc,at=sat)=>route.districtBudget(doc,Math.floor((at/1000-route.districtWeek(at/1000))/86400),at);
const schedule=(doc,nodes,at)=>route.scheduleDistrict(nodes.map(([pit,qty],i)=>({id:i+1,pit,qty})),budget(doc,at),doc,'moscow');
const base=()=>({balance:{normal:10,boss:4,gang:5},cap:{normal:50,boss:25,gang:30}});
const quote=(quantity=1,is_prem=false)=>({pass_costs:[{is_prem,mass_multiplier:1,cost:{items:[{id:ticket,quantity}]}}]});
{
 const d=base();
 assert.equal(budget(d).end,end);
 assert.deepEqual([...budget(d).byPit.normal.resets],[50,50]);
 assert.equal(budget(d,end-86400001).windows.length,2);
 assert.equal(budget(d,end-86400000).windows.length,1);
 assert.equal(budget(d,end-1).windows.length,1);
 assert.equal(budget(d,end).end,end+7*86400000);
 assert.equal(budget(d,end).windows.length,7);
 const r=schedule(d,[['normal',75],['boss',25],['gang',30]]);
 assert.equal(r.missing,25);assert.equal(r.count,0);
 assert.deepEqual({...r.restored},{normal:40,boss:21,gang:25});
 assert.deepEqual({...r.gaps},{normal:25,boss:0,gang:0});
 assert.deepEqual([...schedule(d,[['normal',10],['normal',50],['normal',50]]).days],[4,5,6]);
 d.balance.normal=80;
 assert.equal(schedule(d,[['normal',75],['normal',75]]).missing,25);
}
{
 const d=base();
 d.normal={refresh_pit_timer:hour};d.boss={refresh_pit_timer:3*hour};
 const b=budget(d,end-2*hour);
 assert.equal(b.byPit.normal.resets.length,1);
 assert.equal(b.byPit.boss.resets.length,0);
 assert.equal(b.byPit.gang.resets.length,0);
 assert.equal(schedule(d,[['normal',50],['boss',25]],end-2*hour).missing,21);
 d.normal={is_finish:false,war_plan_slot:'regional_war_plan_slot',war_plan_node_index:1,region_id:'moscow',mass_multiplier:75};
 const active=schedule(d,[['normal',75],['normal',10]],end-1);
 assert.equal(active.need.normal,10);assert.equal(active.count,2);
 d.normal.region_id='another';
 assert.equal(schedule(d,[['normal',75]],end-1).missing,65);
}
{
 const d=base();
 d.balance[ticket]=10;
 d.normal=quote();d.boss=quote();d.gang=quote(1,true);
 const r=schedule(d,[['normal',20],['boss',10],['gang',10]],end-1);
 assert.equal(r.spent,10);assert.equal(r.missing,11);
 assert.equal(r.count,1);assert.equal(r.gaps.boss,6);
 assert.equal(schedule(d,[['gang',10]],end-1).missing,5);
 d.gang=quote(2);d.gang.pass_costs[0].mass_multiplier=7;
 assert.equal(budget(d).byPit.gang.price,1);
 d.gang.pass_costs[0].cost.items[0].quantity=3;
 assert.equal(budget(d).byPit.gang.price,null);
}
{
 const d=base();
 d.player={vip_status_applied:true,vip_status_end_timer:24*hour,next_passive_income_timer:hour};
 d.bonuses={max_currency:[{id:'normal',vip:10}],passive_income_item:[{id:ticket,initial:1,vip:1}]};
 d.building_passive_income={passive_income_tick:hour,items:[{id:ticket,quantity:3}]};
 const b=budget(d);
 assert.deepEqual([...b.byPit.normal.resets],[50,40]);
 assert.equal(b.unclaimed,3);
 assert.equal(b.passive,70+23);
 assert.equal(b.windows[0].pool,3+22*2);
 d.normal=quote();
 assert.equal(schedule(d,[['normal',155]]).missing,9);
}
{
 const d=base(),b=budget(d,end-1);
 const node=(node_index,battle_type,multiplier)=>({node_index,battle_type,finished:false,unlock_state:'OPENED',
   conditions:{multiplier,min_start_level:0,min_levels_to_win:1}});
 const game={graph:[{index:1,level:0,next:[3]},{index:2,level:0,next:[]},{index:3,level:1,next:[]}],
   config:{nodes:[[node(1,'PIT',5),node(2,'PIT',10)],[node(3,'PIT_2',75)]]}};
 const [best,blocked]=route.routes(game,game,d,6,null,b);
 assert.equal(best.key,'2');
 assert.equal(blocked.entries.missing,71);
 assert.equal(blocked.value,5*555);
 assert.equal(route.personalForecast(blocked,6).total,5*555);
 assert.equal(route.routes(game,game,d,6,{days:[[1,3],[],[],[],[],[],[]]},b)[0].key,'1-3');
}
{
 // The same prefix can be reached with a smaller immediate gap but too
 // few tokens for later nodes. Retain the alternative at the next reset.
 const available={normal:0,boss:2,gang:5},cap={normal:7,boss:6,gang:1};
 const byPit={normal:{price:null},boss:{price:1},gang:{price:1}};
 const windows=[2,2,5,7].map((pool,day)=>({day,pool,refill:day?cap:{}}));
 const steps=[['gang',8],['gang',8],['normal',2],['normal',8],['gang',6],['normal',8]];
 const r=route.scheduleDistrict(steps.map(([pit,qty])=>({pit,qty})),{available,byPit,windows},{},'x');
 assert.equal(r.missing,10);assert.equal(r.count,1);
}
console.log('District entries, reset boundaries, shared tickets, VIP, partial forecast and branch priorities OK');
