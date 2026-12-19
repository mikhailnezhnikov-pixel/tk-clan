'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('const hkRoute ='),script.indexOf('const hkEquipment ='));
const route=vm.runInNewContext(code.replace('return {open,render};',
  'return {startRounds,districtLevels,rateAt,runRound};')+'\nhkRoute',{
  escapeHtml:String,either:ru=>ru,shopHiddenScope:()=>'a',licenseState:{allowed:true},
  pitRaceSnapshot:(k,d)=>d[k],pitCanonActiveState:(k,d)=>d[k]?.is_finish===false?d[k]:null
});
const levels=[112,117,119];
assert.equal(route.districtLevels(levels,151).triple,'112–117–119');
assert.equal(route.districtLevels(levels,117).triple,'112–117–119');
assert.equal(route.districtLevels(levels,106).triple,'112–117–119');
assert.equal(route.districtLevels(levels,106).start,106);
assert.equal(route.districtLevels(levels,106,120).triple,'—–—–—');
assert.equal(route.districtLevels(levels,null).triple,'112–117–119');
assert.deepEqual({...route.startRounds({pit_start_level:149,pit_2_start_level:152,pit_pve_start_level:150},{})},
  {normal:150,boss:153,gang:151});
const area='city_name_moscow_02';
for(const [pit,path] of [['normal','pit'],['boss','boss_pit'],['gang','pit_pve']]){
  assert.equal(route.rateAt(pit,151).rate*75,239550);
  assert.equal(route.rateAt(pit,150).rate*75,237000);
  const state={is_finish:false,region_id:area,war_plan_slot:'regional_war_plan_slot',war_plan_node_index:9,mass_multiplier:75,level:150};
  const doc={[pit]:state};
  route.noteStart('/player/'+path+'/start',doc);
  state.level=154;
  assert.equal(route.runRound('a',pit,area,9,75,doc),151);
  assert.equal(route.runRound('b',pit,area,9,75,doc),null);
  assert.equal(route.runRound('a',pit,area,10,75,doc),null);
  state.is_finish=true;
  assert.equal(route.runRound('a',pit,area,9,75,doc),null);
}
console.log('District starts 150/151, active battles and conditional budgets OK');
