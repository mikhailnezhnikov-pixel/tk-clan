'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const script=fs.readFileSync(process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const src=script.slice(script.indexOf('const hkRoute ='),script.indexOf('const hkEquipment ='));
const area='city_name_moscow_05', slot='regional_war_plan_slot';
const normal='item_pit_pass_ticket',hunt='item_pit_generals_pass_ticket',free='cur_pit_generals_pass';
let clock=Date.parse('2026-12-25T01:00:00Z'),scope='test:a';
const quote=(id,quantity=1)=>({is_prem:false,mass_multiplier:1,cost:{items:[{id,quantity}]}});
const create=()=>({player:{id:36},balance:{normal:10,boss:4,gang:5,[free]:20,[normal]:12,[hunt]:10},
 cap:{normal:50,boss:25,gang:30,[free]:35},normal:{pass_costs:[quote(normal)]},
 pit_generals:{is_finish:true,preset_id:'P',pass_costs:[quote(hunt,2)],refresh_pit_timer:3600000}});
let doc=create();
const cache=new Map();
const context={Date:class extends Date {static now(){return clock}},
 HK_PITS_CANON_DEFINITIONS:['normal','boss','gang'].map(id=>({id,currencyId:id})),
 shopHiddenScope:()=>scope,escapeHtml:String,either:ru=>ru,licenseState:{allowed:true},
 get playerDocument(){return doc},
 pitRaceSnapshot:(id,d)=>d[id],pitCanonActiveState:(id,d)=>null,
 pitCanonResourceQuantity:(d,id)=>d.balance[id]??0,pitCanonCurrencyMax:(d,id)=>d.cap[id]??0,
 localStorage:{getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)}};
const code=src.replace('return {open,render};',
 'rounds={normal:160,boss:130,gang:151};return {routes,districtBudget,scheduleDistrict,personalForecast,districtWeek,huntEstimate,huntOptions,huntAllowed,rounds,entryCard,checkStep};')+'\nhkRoute';
const r=vm.runInNewContext(code,context);
const use=(b,d,steps)=>r.scheduleDistrict(steps.map(([pit,qty],i)=>({id:i+1,pit,qty})),b,d,area);
const end=Date.parse('2026-12-29T12:00:00Z'),budget=d=>r.districtBudget(d,6,end-60e3);
{
 const d=create(),b=budget(d);
 assert.equal(b.end,end);assert.equal(b.byPit.rats.cap,35);
 assert.equal(b.byPit.rats.price,2);assert.equal(b.byPit.normal.price,1);
 assert.equal(b.windows.length,1);assert.equal(b.huntStock,10);
 const x=use(b,d,[['rats',25],['normal',22],['rats',5],['normal',2]]);
 assert.equal(x.count,2);assert.equal(x.missing,7);assert.equal(x.spent,22);
 assert.equal(x.tickets.normal,12);assert.equal(x.tickets.rats,10);
 assert.equal(x.gaps.rats,5);assert.equal(x.gaps.normal,2);
 d.balance[normal]=500;
 assert.equal(use(budget(d),d,[['rats',26]]).missing,1);
 d.balance[hunt]=500;d.balance[normal]=0;
 assert.equal(use(budget(d),d,[['normal',11]]).missing,1);
 for(const wrong of [quote(normal),{...quote(hunt),is_prem:true},{...quote(hunt),cost:{items:[{id:hunt,quantity:1}],currencies:[{}]}}]){
   d.pit_generals.pass_costs=[wrong];
   assert.equal(budget(d).byPit.rats.price,null);
   assert.equal(use(budget(d),d,[['rats',25]]).missing,5);
 }
}
{
 const d=create();d.balance[hunt]=0;
 const pre=r.districtBudget(d,6,end-7200000);
 assert.deepEqual([...pre.byPit.rats.resets],[35]);assert.equal(pre.byPit.normal.resets.length,0);
 const b=use(pre,d,[['rats',20],['rats',35],['rats',1]]);
 assert.equal(b.count,2);assert.equal(b.missing,1);assert.equal(b.restored.rats,35);
 const d2=create();d2.balance[hunt]=0;
 const after=r.districtBudget(d2,6,end-3600000);
 assert.equal(after.byPit.rats.resets.length,0);
 const third=create();third.balance[hunt]=0;
 third.bonuses={passive_income_item:[{id:hunt,initial:4},{id:normal,initial:1}]};
 const pool=r.districtBudget(third,6,end-7210000);
 assert.equal(pool.huntIncome,8);assert.equal(pool.passive,2);
 assert.equal(pool.windows.at(-1).huntPool,8);
}
const nodes=[{id:1,t:'PIT',q:15},{id:2,t:'PIT_GENERALS',q:25},{id:3,t:'PIT_2',q:15},{id:4,t:'PIT_PVE',q:10}];
const createGame=()=>({id:'s',region_id:area,graph:nodes.map(n=>({level:n.id-1,index:n.id,next:n.id<4?[n.id+1]:[]})),
 config:{nodes:nodes.map(n=>[{node_index:n.id,battle_type:n.t,conditions:n.t==='PIT_GENERALS'?{multiplier:n.q}:
 {multiplier:n.q,min_start_level:0,min_levels_to_win:1},finished:false,unlock_state:n.id===1?'OPENED':'LOCKED'}])}});
const week=()=>r.districtWeek(Math.floor(clock/1000));
function pick(game){
 r.huntOptions(r.rounds,scope,doc,week(),area,'P',game.config.nodes.flat());
 return r.routes(game,game,doc,6,null,budget(doc))[0];
}
{
 const g=createGame();
 for(const k of ['normal','boss','gang',free])doc.balance[k]=100;
 const row=pick(g);assert.equal(row.count,4);
 const p=r.personalForecast(row,6);
 assert.equal(p.known,3);assert.equal(p.gross,null);
 assert.equal(row.value,p.subtotal);assert.ok(row.value>row.path[0].projected);
 assert.ok(r.entryCard(row).includes('Крысы'));assert.equal(row.entries.need.rats,25);
 const n=g.config.nodes[1][0];n.conditions.filter_id=['Q'];
 assert.equal(pick(g).path[1].presetBlocked,true);
 assert.match(r.checkStep({doc,area},{next:pick(g).path[1]}),/сложность/);
 n.conditions.filter_id=['P'];assert.equal(pick(g).path[1].presetBlocked,false);
 Object.assign(g.config.nodes[0][0],{finished:true,best_score:1});
 Object.assign(n,{finished:true,best_score:2500});
 g.config.nodes[2][0].unlock_state='OPENED';
 const done=pick(g);
 assert.equal(r.rounds.hunt.rate,100);assert.equal(done.entries.need.rats,0);
 assert.equal(done.earned,2501);
}
{
 const endpoint='/pit_generals/finish';
 const pit=doc.pit_generals;
 Object.assign(pit,{is_finish:false,region_id:area,mass_multiplier:25,war_plan_node_index:2,war_plan_slot:'event_regional_war_plan_slot'});
 assert.equal(r.huntBefore(endpoint),null);
 pit.war_plan_slot=slot;
 const g=createGame();g.config.nodes[0][0].finished=true;g.config.nodes[1][0].unlock_state='OPENED';
 const active=pick(g);assert.equal(active.entries.need.rats,0);assert.equal(active.next.id,2);
 const prev=r.huntBefore(endpoint);assert.equal(prev.area,area);
 const ctx={player:'36',lapland:prev};
 const award=(quantity,id=slot)=>({type:'success',pit_generals_reward:{war_plan_points:[{id,quantity}]}});
 const rate=()=>r.huntEstimate(scope,week(),area,'P',[]).rate;
 for(const bad of [award(777,'event_regional_war_plan_slot'),award('20'),award(-1),{...award(100),display_only_extra:true}]){
  r.huntSample(endpoint,bad,ctx);assert.equal(rate(),null);
 }
 r.huntSample(endpoint,award(1100),{...ctx,player:'37'});assert.equal(rate(),null);
 r.huntSample(endpoint,award(7500),ctx);
 r.huntSample(endpoint,award(250),ctx);
 assert.equal(rate(),300);
 assert.equal(r.huntEstimate(scope,week(),area,'Q',[]).rate,null);
 scope='test:b';assert.equal(rate(),null);scope='test:a';assert.equal(rate(),300);
 Object.assign(pit,{is_finish:true});
 const row=pick(createGame());
 assert.equal(row.path[1].projected,7500);
 assert.equal(r.personalForecast(row,6).gross,row.value);
 clock=end;assert.equal(rate(),null);
 r.huntSample(endpoint,award(500),{...ctx});assert.equal(rate(),null);
 assert.ok([...cache.keys()].every(k=>k.startsWith('hk-district-hunt:')));
}
{
 // Public game build 434, full 10-round totals in war_plan_reward_view.reward.lb_scores.
 const totals=[160,210,260,310,360,410,460,510,560,610,660];
 for(const [i,total] of totals.entries()){
   const preset='clan_gen_pr'+String(i).padStart(2,'0');
   const rate=r.huntEstimate(scope,week(),area,preset,[]);
   assert.equal(rate.rate,total);assert(rate.estimated);
 }
 const preset='clan_gen_pr10',pit=doc.pit_generals;
 const estimate=rows=>r.huntEstimate(scope,week(),area,preset,rows||[]);
 const record={battle_type:'PIT_GENERALS',finished:true,best_score:12250,conditions:{multiplier:25,filter_id:['clan_gen_pr02',preset]}};
 assert.equal(estimate([record]).rate,660);
 record.conditions.filter_id=[preset];assert.equal(estimate([record]).rate,490);
 Object.assign(pit,{is_finish:false,preset_id:preset,region_id:area,mass_multiplier:25,war_plan_node_index:2,war_plan_slot:slot});
 const endpoint='/pit_generals/finish',ctx={player:'36',lapland:r.huntBefore(endpoint)};
 const award=(quantity,id=slot)=>({type:'success',pit_generals_reward:{war_plan_points:[{id,quantity}]}});
 r.huntSample(endpoint,award(12,'event_regional_war_plan_slot'),ctx);
 assert.equal(estimate().rate,660);
 r.huntSample(endpoint,award(11175),ctx);
 assert.equal(estimate([record]).rate,447);
 assert.equal(r.huntEstimate(scope,week(),area,'clan_gen_pr02',[]).rate,260);
 const game=createGame();
 Object.assign(pit,{is_finish:true});
 game.config.nodes[1][0].best_score=10000;
 r.huntOptions(r.rounds,scope,doc,week(),area,preset,game.config.nodes.flat());
 const row=r.routes(game,game,doc,6,null,budget(doc))[0];
 const p=r.personalForecast(row,6);
 assert.equal(row.path[1].projected,11175);
 assert.equal(p.gross-p.gain,10000);
 assert.equal(p.earned+p.gain,p.total);
 assert.equal(p.earned,10000);
 scope='test:new';assert.equal(estimate().rate,660);
 scope='test:a';assert.equal(estimate().rate,447);
 clock+=604800000;assert.equal(estimate().rate,660);
}
console.log('PASS all 11 hunt forecasts, first actual reward, independent preset, personal gain, reset and event isolation');
console.log('PASS dedicated hunt passes, independent refill, quotes, tickets, active node, presets, earned scores, expiry, account and Lapland isolation');

