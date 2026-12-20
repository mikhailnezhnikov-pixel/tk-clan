'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const block=(a,b)=>{const i=script.indexOf(a),j=script.indexOf(b,i+1);assert(i>=0&&j>i,a);return script.slice(i,j)};
const memory=new Map(),apiBase='https://game.example',area='city_name_lapland_02',slot='event_regional_war_plan_slot';
let time=1797690000000,player=1,delays=[];
const localStorage={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
const source=block('function hkLaplandFinishContext(','const hkEquipment =')
 .replace('return {open,render};','return {routes,loadSamples,fromSlot,forecast,stats:()=>stats,pointsPanel,levels:r=>{rounds=r;computeRates()},byPoints:()=>byPoints};');
function newPage(){
 const state={is_finish:false,war_plan_slot:slot,war_plan_node_index:3,region_id:area,mass_multiplier:10};
 const ctx={apiBase,localStorage,Date:{now:()=>time},URL,location:{href:'https://app.example/app'},
   escapeHtml:String,either:ru=>ru,licenseState:{allowed:true},shopHiddenScope:()=>String(player),
   playerDocument:{player:{id:player},pit_generals:state},pitCanonActiveState:()=>state,
   HK_PITS_CANON_DEFINITIONS:[],pitCanonResourceQuantity:()=>100,pitCanonCurrencyMax:()=>100};
 const result=vm.runInNewContext(source+'\n({lap:hkRoute.lapland,prepare:hkLaplandFinishContext})',ctx);
 result.lap.loadSamples(String(player));
 return {...result,state};
}
const {lap,prepare,state}=newPage();
const record=(battle_type,score,qty,node_index)=>({battle_type,finished:true,best_score:score,node_index,conditions:{multiplier:qty}});
const previous={id:slot,region_id:area,config:{nodes:[[record('PIT',1000,25,1),record('PIT_2',3000,10,2)]]}};
{
  player=3;
  const {lap}=newPage();
  lap.levels({normal:75,boss:50,rats:1});
  lap.fromSlot(previous);
  assert.equal(lap.stats().normal.rate,1305);
  assert.equal(lap.stats().boss.rate,765);
  assert.equal(lap.stats().rats.rate,null);
  lap.fromSlot({...previous,config:{nodes:[[record('PIT_GENERALS',2500,25,4)]]}});
  assert.equal(lap.stats().rats.rate,100);
  assert.equal(lap.stats().rats.source,'по рекордам');
  lap.observeFinish('/pit_generals/finish',{pit_generals_reward:{war_plan_points:[{id:slot,quantity:1250}]}},
    {player:'3',lapland:{scope:'3',pit:'rats',area,node:5,qty:10,round:1}});
  assert.equal(lap.stats().rats.rate,125);
  assert.equal(lap.stats().rats.source,'по наградам');
  player=1;
}
lap.fromSlot({...previous,id:'regional_war_plan_slot'});
assert(!lap.stats().normal.qty);
lap.fromSlot(previous);lap.fromSlot(previous);
assert.equal(lap.stats().normal.n,1);
assert.equal(lap.stats().boss.points,3000);
assert(!lap.byPoints());
const path='/pit_generals/finish',url=apiBase+path;
const context=()=>({player:String(player),lapland:prepare(url)});
const reward=quantity=>({pit_generals_reward:{war_plan_points:[{id:slot,quantity}]}});
assert(!prepare('https://other.example'+path));
assert(!prepare(apiBase+'/pit_generals/battle'));
state.war_plan_slot='regional_war_plan_slot';
assert(!prepare(url));state.war_plan_slot=slot;
const first=context();
lap.observeFinish(path,reward(500),first);
lap.observeFinish(path,reward(500),first);
assert.equal(lap.stats().rats.n,1);
assert.equal(lap.byPoints(),true);
state.mass_multiplier=40;
lap.observeFinish(path,reward(1000),context());
lap.observeFinish(path,reward(-3000),context());
lap.observeFinish(path,{type:'error',...reward(300)},context());
const mix=[{pit:'normal',qty:25},{pit:'boss',qty:10},{pit:'rats',qty:50}];
assert.equal(lap.forecast(mix).points,5500);
assert.equal(newPage().lap.forecast(mix).points,5500);
const before=context();
player=2;
lap.observeFinish(path,reward(7000),before);
assert.equal(newPage().lap.forecast(mix).points,null);
player=1;
assert.equal(newPage().lap.forecast(mix).points,5500);
const boss='/player/boss_pit/finish';
const ctx={player:'1',lapland:prepare(apiBase+boss)};
lap.observeFinish(boss,{pit2_reward:{war_plan_points:[{id:'regional_war_plan_slot',quantity:1},{id:slot,quantity:4000}]}},ctx);
lap.fromSlot(previous);
assert.equal(lap.stats().boss.record,false);
assert.equal(lap.stats().boss.points,4000);
assert.equal(lap.stats().boss.qty,40);
lap.observeFinish('/player/pit/finish',{pit_reward:{war_plan_points:[{id:slot,quantity:0}]}},
 {player:'1',lapland:prepare(apiBase+'/player/pit/finish')});
assert.equal(lap.forecast(mix).points,2500);
assert.equal(lap.byPoints(),true);
assert(lap.pointsPanel().includes('по наградам'));
console.log('Lapland scores OK');

const pacing=block('async function gameApiFairSlot(','const hkRequestSources=');
let cooldown=0;
const rate=vm.runInNewContext(pacing+'\n({turn:gameApiFairSlot,penalty:gameApiFairPenalty})',{
 apiBase,hkFullyClosed:false,localStorage,Date:{now:()=>time},gameApiCooldownRemainingMs:()=>cooldown,
 recordDiagnostic(){},gameRetryDelay:async ms=>{delays.push(ms);time+=ms}
});
(async()=>{
 const times=[];
 for(let i=0;i<45;i++){await rate.turn();times.push(time)}
 assert(times.slice(1).every((v,i)=>v-times[i]===1000));
 assert.equal(times[9]-times[0],9000);
 cooldown=30000;
 await assert.rejects(rate.turn(),e=>e.httpStatus===429);
 rate.penalty();
 cooldown=0;
 const prior=time;
 await rate.turn();
 assert(time-prior>=30000);
 console.log('45 simulated fair rerolls, 1000 ms spacing and 429 backoff OK');
})().catch(err=>{console.error(err);process.exitCode=1});
