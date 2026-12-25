'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=process.env.SITE||path.join(__dirname,'..');
const src=fs.readFileSync(path.join(root,'cabinet/district-strategy.js'),'utf8');
const code=src.slice(src.indexOf('  const indexedGraphs'),src.indexOf('  function scenario('));
const tools=vm.runInNewContext(code+'\n({branchesFor,branchAt,bestReachable,comparableBudgets,budgetKey,reachable})');
let seed=388;
const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)};
function graph(){
 const nodes=[],routes=[],layers=9;
 const cost=ids=>ids.reduce((sum,id)=>sum+(nodes[id-1].entries??10001),0);
 for(let i=0;i<layers;i++){
  for(const id of [i*2+1,i*2+2]){
   const kind=rnd(15)?rnd(3):null;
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
  const budget={entries:[rnd(220),rnd(220),rnd(220)],start:[5,5,4],rounds:[3,3,3]};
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
