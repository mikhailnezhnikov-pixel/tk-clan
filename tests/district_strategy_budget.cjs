'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=process.env.SITE||path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'cabinet/district-strategy.js'),'utf8');
const code=src.slice(src.indexOf('  const indexedGraphs'),src.indexOf('  function ranking('));
const tools=vm.runInNewContext('const routeSelections=new Map();\n'+code+'\n({branchesFor,branchAt,bestReachable,comparableBudgets,budgetKey,reachable,scenario,selectionKey,routeSelections})');
let seed=388;
const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)};
function graph(){
 const nodes=[],routes=[],layers=9;
 const cost=ids=>ids.reduce((sum,id)=>sum+(nodes[id-1].entries??10001),0);
 for(let i=0;i<layers;i++){
  for(const id of [i*2+1,i*2+2]){
   const kind=rnd(15)?rnd(4):null;
   nodes.push({id,depth:i,kind,entries:kind===null?null:25+rnd(3)*25,start_round:rnd(5)+1,rounds:rnd(3)+1,next:i===layers-1?[]:[i*2+3,i*2+4]});
  }
 }
 for(let i=0;i<2**layers;i++)routes.push(Array.from({length:layers},(_,k)=>k*2+1+((i>>k)&1)));
 routes.sort((a,b)=>{if(cost(a)!==cost(b))return cost(a)-cost(b);for(let i=0;i<a.length;i++)if(a[i]!==b[i])return a[i]-b[i];return 0});
 return {nodes,routes};
}
for(let trial=0;trial<24;trial++){
 const game=graph(),expanded=tools.branchesFor({graph:game}),naive=Array.from(expanded);
 const compact=tools.branchesFor({graph:{nodes:game.nodes,routes:[game.routes[0]],compact:true}});
 assert.equal(compact.total,512n);
 const keys=new Set();
 for(let i=0n;i<512n;i++)keys.add(tools.branchAt(compact,i).map(x=>x.id).join('-'));
 assert.equal(keys.size,512);
 assert.ok(game.routes.every(ids=>keys.has(ids.join('-'))));
 for(const exact of [true,false]){
  for(const finished of [[],[1,3],[2,4,6],[1,2],game.routes[0]]){
   const budgets=routes=>Array.from(tools.comparableBudgets({finished,exact},routes),tools.budgetKey).sort();
   assert.deepEqual(budgets(compact),budgets(naive));assert.deepEqual(budgets(expanded),budgets(naive));
  }
 }
 for(let i=0;i<25;i++){
  const budget={entries:[rnd(220),rnd(220),rnd(220),rnd(170)],start:[5,5,4,5],rounds:[3,3,3,3]};
  let expected={used:0,nodes:[]};
  for(const route of naive){
   const p=tools.reachable(route,budget);
   if(p.used>expected.used||p.used===expected.used&&p.nodes.length>expected.nodes.length)expected=p;
  }
  for(const book of [compact,expanded]){
   const actual=tools.bestReachable(book,budget);
   assert.equal(actual.used,expected.used);
   assert.deepEqual([...actual.nodes],[...expected.nodes]);
  }
 }
}
console.log('PASS 24 graphs, 12288 paths, 600 individual budgets, source route compatibility and target projections');

const wins=[{id:1,kind:0,entries:15,start_round:1,rounds:1},{id:2,kind:3,mode:'PIT_GENERALS',entries:25,start_round:1,rounds:1}];
const target=tools.branchesFor({graph:{nodes:wins,routes:[[1,2]]}});
const ordinary={entries:[50,50,50],start:[1,1,1],rounds:[1,1,1]};
assert.equal(tools.bestReachable(target,ordinary).used,15);
const all=tools.comparableBudgets({finished:[],exact:false},target)[0];
assert.deepEqual([...all.entries],[15,0,0,25]);
assert.equal(all.total,40);
assert.equal(tools.bestReachable(target,all).used,40);
assert.equal(tools.reachable(wins,{...all,entries:[15,80,40,24]}).used,15);
assert.equal(tools.reachable([wins[0],{...wins[1],kind:null,entries:null}],all).used,15);
console.log('PASS Rat Hunt counted separately, missing prices and insufficient passes stop the projection');
const sample={id:'sample',graph:{nodes:[...wins,{id:3,kind:1,entries:15,start_round:1,rounds:1}],routes:[[1,2],[1,3]],operation:'weekly',captured_at:101}};
const books=new Map([['source',target],[sample.id,tools.branchesFor(sample)]]);
const one={district:'source',points:4000,finished:[1,2],exact:true};
const auto=tools.scenario(sample,[one],books);
const again=tools.scenario(sample,[one],books);
assert.equal(auto.high,4000);
assert.strictEqual(auto.contributions[0],again.contributions[0]);
tools.routeSelections.set(tools.selectionKey(sample),1n);
assert.equal(tools.scenario(sample,[one],books).high,1500);
assert.equal(tools.scenario(sample,[{...one,points:8000}],books).high,3000);
const updated={...sample,graph:{...sample.graph,captured_at:102}};
books.set(sample.id,tools.branchesFor(updated));
assert.equal(tools.scenario(updated,[one],books).high,4000);
books.set('source',undefined);
assert.equal(tools.scenario(updated,[one],books).high,null);
console.log('PASS source, player, path and game-snapshot cache boundaries');
