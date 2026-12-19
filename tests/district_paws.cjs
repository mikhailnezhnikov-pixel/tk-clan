'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const slice=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+1);assert(i>=0&&j>i,a);return script.slice(i,j)};
const fn=k=>slice('function '+k+'(','function ');
const version='3.3.0.423-prod.r.c',apiBase='fixture';
const names=['blue','brown','green','khaki','orange','red','turquoise','violet'];
const state={scope:apiBase+'|42',version,factions:new Map(),generals:new Map(),complete:true};
const playerDocument={version,player:{id:42,vip_status_applied:true},
  playerFactions:names.map(id=>({id,power:45000000})),
  normal:{min_pit_level:169},boss:{min_pit_level:169},gang:{min_pit_level:169}};
const ctx={playerDocument,apiBase,escapeHtml:String,either:ru=>ru,Map,hkPitAdvisorState:state,
  hkPitAdvisorDefinitions:null,hkStateStore:{snapshot:playerDocument},playerIdentity:r=>r.id,
  pitRaceSnapshot:(key,d)=>d[key],pitCanonRespawnCost:r=>r.respawn_costs[0].cost.items[0].quantity,hkPitAdvisorHydrate:()=>{},hkPitAdvisorEnsureRules:()=>{}};
const route=vm.runInNewContext(slice('const hkAdvisor_HPIT_ENEMIES=','function hkAdvisor_validPitPreview')+
  ['pitAtLeastWins','hkPitExpectedPaws','hkAdvisor_pitFaction','hkPitCombatSkills','hkAdvisor_reconstructPitPowers'].map(fn).join('\n')+
  slice('const hkRoute =','const hkEquipment =').replace('return {open,render};',
    'return {districtProfiles,districtOdds,districtModel,districtAdvice,districtCard,models:()=>levelCache.models};')+'\nhkRoute',ctx);
const rec=()=>route.districtAdvice('fixture|42',{});
const base=rec();
playerDocument.playerFactions.push({id:'pit_helper',power:80000000},{id:'crypto',power:15000000},
 {id:'idol',power:10000000},{id:'lap_helper',power:700000000},{id:'pvp_helper',power:800000000});
const boosted=rec();
console.log('Sample only, before / with helpers',base,boosted);
assert.equal(route.models().gang.profile.powers[0],150000000);
assert.equal(route.models().boss.profile.powers[0],465000000);
assert.equal(route.models().normal.profile.powers[0],150000000);
assert.ok(boosted.gang[0]>=150);
for(const k of ['normal','boss','gang']){
  const {costs,levels}=route.models()[k];
  [0.5,5,50].forEach((budget,i)=>{
    const l=levels[i];
    assert(l>base[k][i]);
    assert(costs[l]<=budget);
    assert(!costs.slice(l+1).some(c=>c<=budget));
  });
}
const p=route.districtModel('normal',{powers:[144500000]},160,{cap:5,skills:null},version);
assert(Math.abs(p.costs[151]-1/31)<1e-10);
const nonVip=route.districtModel('normal',{powers:[144500000]},160,{cap:3,skills:null},version);
assert(Math.abs(nonVip.costs[151]-1/7)<1e-10);
const saved=route.districtModel('normal',{powers:[144500000]},160,{cap:3,skills:{save:.1,replenish:0}},version);
assert(saved.costs[151]<nonVip.costs[151]);
const equal={powers:Array(8).fill(144500000),tie:8*144500000};
assert(Math.abs(route.districtOdds('gang',equal,144500000,version)-.5)<1e-8);
const body={pit_pve:{level:150,is_finish:false,war_plan_slot:'regional_war_plan_slot'},
  pit_pve_preview:{rounds:[...equal.powers,equal.tie].map(power=>({power}))}};
route.rememberDistrictPreview(state,body);
rec();
assert.equal(route.models().gang.profile.powers.length,8);
assert.equal(route.models().gang.profile.powers[0],144500000);
assert.equal(route.models().gang.profile.tie,equal.tie);
playerDocument.gang.mass_multiplier=75;
playerDocument.gang.respawn_costs=[{is_prem:false,cost:{items:[{id:'item_pit_health_ticket',quantity:150}]}}];
rec();
assert.ok(Math.abs(route.models().gang.costs[151]-2/31)<1e-10);
playerDocument.gang.respawn_costs[0].cost.items[0].quantity=75;
const card=route.districtCard('fixture|42',{id:4,pit:'gang',qty:75,round:151,start:0});
assert.match(card,/×75 ≈ 2,42/);
assert.match(card,/0,03 🐾 за вход/);
route.rememberDistrictPreview(state,{...body,pit_pve:{...body.pit_pve,war_plan_slot:'event_regional_war_plan_slot'},
  pit_pve_preview:{rounds:Array(9).fill({power:1000})}});
rec();
assert.equal(route.models().gang.profile.powers[0],144500000);
route.rememberDistrictPreview(state,{pit2:{level:150,is_finish:false},pit2_preview:{power:1156000000}});
rec();
assert.equal(route.models().boss.profile.powers[0],1156000000);
assert.ok(Math.abs(route.models().boss.costs[151]-1/31)<1e-9);
route.rememberDistrictPreview(state,{playerFactions:playerDocument.playerFactions});
rec();
assert.equal(route.models().boss.profile.powers[0],465000000);
route.rememberDistrictPreview(state,body);
rec();
assert.equal(route.models().gang.profile.powers[0],144500000);
playerDocument.player.id=43;
assert.equal(rec().gang[0],boosted.gang[0]);
assert.equal(route.models().gang.profile.powers[0],150000000);
playerDocument.player.vip_status_applied=false;
assert.ok(rec().normal[0]<=boosted.normal[0]);
assert.equal(route.models().normal.health.cap,3);
const stats=['health','attack','defence','accuracy','crit_chance'].map(id=>({id,value:4000000}));
const rows=names.map(id=>({id,power:45000000,stats}));
const rules={factions:names.map(id=>({id,modificators:[{factionId:id,modificator:1.5}]})),generalModifiers:{}};
const calculated=route.districtProfiles([...rows,{id:'idol',power:10000000}],{},state,rules);
assert.equal(calculated.normal.powers.length,8);
assert.ok(calculated.normal.powers.every(p=>p===65000000));
console.log('Personal district powers, VIP, support, 4:4, paw thresholds and isolation OK');
