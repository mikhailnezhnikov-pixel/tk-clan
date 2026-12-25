'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('const hkRoute ='),script.indexOf('const hkEquipment ='));
const types=['normal','boss','gang'],modes=['PIT','PIT_2','PIT_PVE'];
function solver(program){
 return vm.runInNewContext(program.replace('return {open,render};',
 'rounds={normal:160,boss:130,gang:151};return {routes,districtFind,personalForecast};')+'\nhkRoute',{
  escapeHtml:String,either:ru=>ru,
  HK_PITS_CANON_DEFINITIONS:types.map(id=>({id,currencyId:id})),
  pitCanonActiveState:(id,d)=>d[id]?.is_finish===false?d[id]:null,pitRaceSnapshot:(id,d)=>d[id]
 });
}
const r=solver(code);
const brute=solver(code.replace('size>40?districtPrefixBudget','false?districtPrefixBudget').replace('if(size>256)return districtCatalogue','if(false)return districtCatalogue'));
let seed=388;
function rnd(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)}
function triple(f){return Object.fromEntries(types.map(k=>[k,f(k)]))}
function game(depth,uniform=false){
 const graph=[],layers=[];
 for(let i=0;i<depth;i++){
   layers[i]=[];
   for(const id of [i*2+1,i*2+2]){
     graph.push({index:id,level:i,next:i===depth-1?[]:[2*i+3,2*i+4]});
     layers[i].push({node_index:id,battle_type:uniform?'PIT':modes[rnd(3)],finished:false,best_score:uniform?0:rnd(4)?0:rnd(120000),unlock_state:i?'LOCKED':'OPENED',
           conditions:{multiplier:uniform?25:[25,35,50,75][rnd(4)],min_start_level:uniform?0:rnd(14)?45:163,min_levels_to_win:1}});
   }
 }
 return {id:'test',region_id:'city_name_moscow_05',graph,config:{nodes:layers},leaderboard_type:'city_name_moscow_05_clan_lb'};
}
function plain(x){return JSON.parse(JSON.stringify(x))}
function summary(p){
 return plain([p.key,p.matches,p.ready,p.count,p.days,p.value,p.future,p.earned,p.entries?.gaps,p.entries?.missing,p.entries?.spent,p.entries?.tickets]);
}
let checks=0;
for(let sample=0;sample<32;sample++){
 const available=triple(()=>rnd(130)),byPit=triple(()=>({price:[null,1,1,2,3][rnd(5)]}));
 const count=1+rnd(7),windows=[],first=0,limit=triple(()=>5+rnd(90));
 let pool=rnd(79);
 for(let i=0;i<count;i++){
  const refill=i===0?{}:triple(k=>rnd(3)?limit[k]:rnd(2)?0:rnd(45));
  windows.push({day:first+i,refill,pool:pool+=rnd(7)});
 }
 const b={available,byPit,windows},m=game(9+(sample%3?0:1),sample===0),d={};
 if(sample%3===0){m.config.nodes[0][0].finished=true;m.config.nodes[1].forEach(n=>n.unlock_state='OPENED')}
 if(sample%4===0)m.config.active_node_index=m.config.nodes[0][0].finished?3:1;
 if(sample%13===0)m.config.nodes[5][1].battle_type='OTHER';
 if(sample%7===0)m.config.nodes[3][0].unlock_state='BLOCKED_BY_CHOICE';
 if(sample%11===0){
   const f=m.config.nodes[0][0].finished?1:0,n=m.config.nodes[f][1];
   d[types[modes.indexOf(n.battle_type)]]={is_finish:false,war_plan_slot:'regional_war_plan_slot',war_plan_node_index:n.node_index,region_id:m.region_id,mass_multiplier:n.conditions.multiplier};
 }
 const assigned=sample%5===1?{days:[[2,3],[6],[],[],[],[],[]]}:null;
 const expect=brute.routes(m,m,d,first,assigned,b);
 const actual=r.routes(m,m,d,first,assigned,b);
 const cat=actual.catalogue;
 assert.equal(cat?.total??actual.length,expect.length);
 assert.deepEqual(summary(actual[0]),summary(expect[0]),'best of case '+sample);
 const byKey=new Map(expect.map(p=>[p.key,p]));
 for(const p of expect.slice(0,5))assert.deepEqual(summary(r.districtFind(actual,p.key)),summary(p));
 if(cat){
  assert.equal(cat.lookup('1-4'),undefined);assert.equal(cat.lookup('no'),undefined);
  const keys=new Set();
  for(let i=0;i<cat.total;i++){
   const k=cat.at(i).map(n=>n.id).join('-');
   assert.ok(byKey.has(k));keys.add(k);
   if(i%53===0){const cur=cat.lookup(k);assert.equal(cur.position,i);assert.deepEqual(summary(cur),summary(byKey.get(k)))}
  }
  assert.equal(keys.size,expect.length);
 }
 checks+=expect.length;
}
const large=game(21,true),budget={available:triple(()=>50),byPit:triple(()=>({price:null})),windows:[{day:5,pool:0,refill:{}}]};
const rows=r.routes(large,large,{},5,null,budget);
assert.equal(rows.catalogue.total,2**21);
assert.equal(rows[0].entries.missing,21*25-50);
assert.equal(rows[0].count,2);
assert.equal(rows.catalogue.lookup(rows.catalogue.at(2**21-1).map(n=>n.id).join('-')).position,2**21-1);
console.log('PASS 32 comparisons against exhaustive scheduling on '+checks+' paths. Manual paths, plan priority, active/blocked nodes and 2,097,152 equivalent alternatives');
