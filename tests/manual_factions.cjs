'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
function part(start,end){
 const i=script.indexOf(start),j=script.indexOf(end,i);
 assert(i>=0&&j>i,start);
 return script.slice(i,j);
}
const code=part('const EXPLORE_E3_FACTIONS=', 'let exploreE3Tiers=')+
 part('const EXPLORE_E3_NAMES=', 'async function exploreE3Detail(')+
 part('function exploreE3Building(', 'function exploreE3Owned(')+
 part('async function exploreE3Mutation(', 'async function exploreE3LoadTiers(')+
 part('async function exploreE3ManualBattles(', 'function hkConstructionDiagnosticClean(')+
 part('async function exploreE3ProcessOne(', 'async function runExploreE3Single(');
function preview(enemy='blue'){
 return {enemy_faction_id:enemy,player_subfactions:[{faction_id:'brown',power:9999,winrate:100}],player_factions:[
  {faction_id:'blue',power:4000,winrate:71},
  {faction_id:'green',power:300,winrate:85},
  {faction_id:'red',power:350,winrate:'85'},
  {faction_id:'violet',power:0,winrate:100},
  {faction_id:'lap_helper',power:5000,winrate:99}]};
}
async function run(mode,tier=4){
 let row={id:'house',tier,enemy:{faction_id:'blue'},events:[],battle_level:0,max_battle_level:2};
 let owner='a',reads=0,auto=0,delays=0;
 const picks=[],logs=[];
 const state=mode==='fallback'?{player:{player_factions:{orange:{power:450},khaki:{overall_power:20}}}}:{};
 const context={DOMException,URL,either:a=>a,locale:()=>'ru-RU',log:s=>logs.push(s),localizationDocument:{},
  exploreTierLabel:String,exploreE3Stage(){},exploreE3Detail:async()=>row,exploreE3EventsFinished:()=>true,exploreE3Delay:async()=>{delays++},
  exploreE3Reconcile:async()=>({building:row}),exploreState:()=>state,exploreRateLimited:e=>e.httpStatus===429,
  exploreConsigliere(){},exploreAutoTier:()=>mode==='auto'?tier:-1,shopHiddenScope:()=>owner,
  hkRunner:{waitIfPaused:async()=>{},setStep(){}},
  async apiJson(path,method,body,auth,retry,ms,reason,check){
   assert.equal(method,'POST');assert.equal(retry,0);
   if(path==='/player/building_battle_preview'){
    assert.equal(body.building_id,row.id);reads++;
    if(mode==='change')owner='b';
    if(['429','timeout','fallback'].includes(mode))throw Object.assign(new Error(mode),{httpStatus:mode==='fallback'?404:Number(mode)});
    const p=preview(row.enemy.faction_id);
    if(mode==='empty')p.player_factions=[];
    if(mode==='zero')p.player_factions.forEach(r=>r.winrate=0);
    if(mode==='wrong')p.building_id='other';
    if(mode==='wrongEnemy')p.enemy_faction_id='khaki';
    return p;
   }
   if(path==='/player/battle/fast'){auto++;row={...row,battle_level:2};return {}}
   assert(path.startsWith('/player/battle?'));
   if(mode==='abort')context.hkRunner.signal={aborted:true};
   await check();
   picks.push(new URL(path,'https://test.invalid').searchParams.get('faction_id'));
   if(mode==='error')throw new Error('unconfirmed');
   if(mode==='lost')return {};
   if(mode==='ambiguous'){row=null;return {}}
   row={...row,battle_level:row.battle_level+1,enemy:{faction_id:mode==='fallback'?'blue':'green'}};
   const p=preview('green');p.player_factions[0].winrate=98;
   if(mode==='stale')p.enemy_faction_id='blue';
   return mode==='refresh'?{}:{building_battle_preview:p};
  }
 };
 vm.runInNewContext(code,context);
 let result;
 try{result=await context.exploreE3ProcessOne(row,{targetTier:tier,exploreTargetTier:true,exploreTargetBattles:mode!=='off'})}
 catch(e){if(!['abort','429','change'].includes(mode))throw e;result={status:e.httpStatus||e.name}}
 return {result,picks,reads,auto,logs,delays};
}
(async()=>{
 for(const t of [4,5]){
  const r=await run('normal',t);
  assert.equal(r.result.status,'completed');assert.deepEqual(r.picks,['red','blue']);assert.equal(r.reads,1);
  assert.equal(r.logs.length,2);assert.match(r.logs[0],/Мировой Грыз-Картель.*85%/);assert.equal(r.delays,2);
 }
 for(const m of ['refresh','stale']){const r=await run(m);assert.equal(r.reads,2);assert.deepEqual(r.picks,['red','red'])}
 for(const m of ['zero','empty','wrong','wrongEnemy','timeout','off','auto','abort','change','429']){
  const r=await run(m);assert.deepEqual(r.picks,[],m);
  assert.equal(r.result.status,['abort','change'].includes(m)?'AbortError':m==='429'?429:['off','auto'].includes(m)?'completed':'skipped',m);
  assert.equal(r.reads,['off','auto'].includes(m)?0:1,m);assert.equal(r.auto,Number(m==='auto'));
 }
 const fb=await run('fallback');assert.deepEqual(fb.picks,['orange','orange']);assert.equal(fb.reads,1);
 for(const m of ['error','ambiguous','lost']){
  const r=await run(m);assert.equal(r.result.status,'skipped');assert.equal(r.picks.length,m==='lost'?5:1,m);
 }
 console.log('PASS manual building factions');
})().catch(e=>{console.error(e);process.exitCode=1});
