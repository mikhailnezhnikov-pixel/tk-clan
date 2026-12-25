'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const script=fs.readFileSync(process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
let code=script.slice(script.indexOf('const hkRoute ='),script.indexOf('const hkEquipment ='));
const types=['normal','boss','gang'];
const r=vm.runInNewContext(code.replace('return {open,render};',
 'rounds={normal:160,boss:130,gang:151};return {districtPrefixBudget,scheduleDistrict};')+'\nhkRoute',{
  escapeHtml:String,either:ru=>ru,
  HK_PITS_CANON_DEFINITIONS:types.map(id=>({id,currencyId:id})),
  pitCanonActiveState:()=>null,pitRaceSnapshot:()=>null
 });
let seed=388;
function rnd(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)}
function triple(f){return Object.fromEntries(types.map(k=>[k,f(k)]))}
let checked=0;
for(let sample=0;sample<1600;sample++){
 const available=triple(()=>rnd(42)),byPit=triple(()=>({price:[null,1,1,2,3][rnd(5)]}));
 const count=1+rnd(7),windows=[],first=rnd(2),limit=triple(()=>5+rnd(30));
 let pool=rnd(23);
 for(let i=0;i<count;i++){
  const refill=i===0?{}:triple(k=>rnd(3)?limit[k]:rnd(2)?0:rnd(35));
  windows.push({day:first+i,refill,pool:pool+=rnd(7)});
 }
 const b={available,byPit,windows},initial=r.districtPrefixBudget(b,first);
 let state=initial.root;
 const steps=[];
 for(let i=0,len=1+rnd(13);i<len;i++){
   const pit=types[rnd(3)],qty=rnd(35);
   steps.push({id:i+1,pit,qty});
   state=initial.advance(state,pit,qty);
   const full=r.scheduleDistrict(steps,b,{},'test');
   const ref=[full.missing,full.spent,full.count,full.days[0]===first&&!full.used[0]];
   const fast=[state.missing,state.spent,state.count,state.ready];
   if(String(ref)!==String(fast))console.log(JSON.stringify({b,steps,ref,fast}));
   assert.deepEqual(fast,ref);
   checked++;
 }
}
console.log('PASS '+checked+' schedule prefixes, asynchronous resets, overflow, mixed ticket prices and balance');
