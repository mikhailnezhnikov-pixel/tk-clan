'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('const hkRoute ='),script.indexOf('const hkEquipment ='));
const lap=vm.runInNewContext(code.replace('return {open,render};',
 'return {routes,personalForecast,personalCard,setRates:r=>{rounds={normal:10,boss:15,rats:1};rates=r}};')+'\nhkRoute.lapland',{
   escapeHtml:String,either:ru=>ru,
   HK_PITS_CANON_DEFINITIONS:['normal','boss'].map(id=>({id,currencyId:id})),
   pitCanonActiveState:()=>null,pitCanonResourceQuantity:(doc,k)=>doc[k],pitCanonCurrencyMax:()=>100
 });
const step=(node_index,battle_type,multiplier,best_score,finished=false)=>({
 node_index,battle_type,best_score,finished,conditions:{multiplier},unlock_state:finished?'FINISHED':'OPENED'
});
const plan={graph:[{index:1,level:0,next:[2,3]},{index:2,level:1,next:[]},{index:3,level:1,next:[]}],
 config:{nodes:[[step(1,'PIT',5,8000,true)],[step(2,'PIT_2',20,4000),step(3,'PIT',10,0)]]}};
const paths=()=>lap.routes(plan,plan,{normal:10,boss:15,cur_pit_generals_pass:10},1);
lap.setRates({normal:150,boss:250});
const [best,replay]=paths();
assert.equal(best.key,'1-3'); // 1500 additional beats 5000 - 4000
assert.equal(best.value,1500);
assert.equal(lap.personalForecast(best,1).total,13500);
assert.equal(lap.personalForecast(best,1).today,1500);
const p=lap.personalForecast(replay,1);
assert.deepEqual([p.earned,p.gross,p.gain,p.total,p.today],[12000,5000,1000,13000,0]);
lap.setRates({normal:150,boss:125});
assert.equal(lap.personalForecast(paths()[1],1).gain,0);
lap.setRates({normal:150});
assert.equal(lap.personalForecast(paths().find(x=>x.key==='1-2'),1).total,null);
plan.config.nodes[1][0].conditions.min_start_level=15;
lap.setRates({normal:150,boss:250});
assert.equal(lap.personalForecast(paths().find(x=>x.key==='1-2'),1).total,null);
plan.config.nodes[1][0].finished=true;
assert.equal(lap.personalForecast(paths()[0],1).total,12000);
plan.config.nodes[1][0].best_score=null;
assert.equal(lap.personalForecast(paths()[0],1).total,null);
console.log('Personal forecast, replay, branch ranking, day limits, missing levels and completed paths OK');
