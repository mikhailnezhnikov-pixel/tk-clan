'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('const hkRoute ='),script.indexOf('const hkEquipment ='));
const route=vm.runInNewContext(code.replace('return {open,render};','return {routes,checkStep};')+'\nhkRoute',{
  escapeHtml:String,either:ru=>ru,
  HK_PITS_CANON_DEFINITIONS:['normal','boss','gang'].map(id=>({id,currencyId:id})),
  pitCanonActiveState:(id,doc)=>doc.active||null,pitRaceSnapshot:()=>({is_finish:true}),
  pitCanonResourceQuantity:(d,type)=>d[type],pitCanonCurrencyMax:()=>35
});
function step(node_index,battle_type,multiplier,unlock_state='OPENED'){
  return {node_index,battle_type,conditions:{multiplier,min_start_level:0,min_levels_to_win:1},finished:false,unlock_state};
}
const game={graph:[{index:1,level:0,next:[]},{index:2,level:0,next:[3]},{index:3,level:1,next:[]}],
  config:{nodes:[[step(1,'PIT',5),step(2,'PIT_2',10)],[step(3,'PIT_PVE',25,'LOCKED')]]}};
const doc={normal:10,boss:10,gang:5};
const assigned={days:[[2],[3],[],[],[],[],[]]};
const [first]=route.routes(game,game,doc,0,assigned);
assert.equal(first.key,'2-3');
assert.equal(first.matches,true);
assert.deepEqual([...first.days],[0,1]);
assert.equal(route.checkStep({doc},first),'');
assert.ok(route.checkStep({doc:{...doc,boss:9}},first));
assert.ok(route.checkStep({doc:{...doc,active:{region_id:'wrong',is_finish:false}}},first));
game.config.nodes[0][1].finished=true;
const [second]=route.routes(game,game,doc,0,assigned);
assert.equal(second.next.id,3);
assert.ok(route.checkStep({doc:{...doc,gang:30}},second));
game.config.nodes[1][0].unlock_state='OPENED';
assert.equal(route.checkStep({doc:{...doc,gang:30}},route.routes(game,game,doc,1,assigned)[0]),'');
game.graph[1].next=[2];
assert.throws(()=>route.routes(game,game,doc,0,assigned));
