'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const file=process.argv[2]||require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js');
const src=fs.readFileSync(file,'utf8');
const read=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return src.slice(i,j)};
const code=new vm.Script([
 read('function buildingCanonAllRows(', 'function buildingCanonOwnedIds('),
 read('function buildingCanonReportedActiveCount(', 'function buildingCanonActiveIds('),
 read('function exploreState(', 'function exploreTierLabel('),
 read('function exploreActive(', 'function exploreProgress('),
 read('function exploreRateLimited(', 'function exploreDiagnostic('),
 read('async function exploreBuildPlan(', 'async function explorePreparePlan('),
 read('async function refreshExplore(', 'function '+src.slice(src.indexOf('async function refreshExplore(')).match(/}function (\w+)\(/)?.[1]+'(')
].join('\n'),{filename:'explore-replay.js'});
const row=(n,dist='a',type='normal')=>({id:'way'+n,tier:1,level:2,battle_level:1,max_battle_level:4,
  next_tier_level:4,gamearea_id:dist,building_type:type});
const account=(id='100',buildings=[row(1)],areas=['a'])=>({
 player:{id,level:64},buildings,areas:{areas:areas.map(gamearea_id=>({gamearea_id,city_id:'town'}))}
});
const area=(id,invest=[])=>({id,info:{x:1,y:2,city_id:'town',invest_count:invest.length,invest_building_list:invest}});
const canon=x=>JSON.parse(JSON.stringify(x));
function run(profile=account(),config={}){
 const db=config.db||new Map(), trace=[],diag=[],settings={startTiers:[1,2],targetTier:3,
  exploreTargetTier:false,buildingType:'all',districtId:'all',totalEvents:'any',maxBuildings:500,
  battleLevel:'min',level:'min',nextTierLevel:'max'};
 const time={now:1_798_164_255_000};
 const noop=()=>{};
 const ctx=vm.createContext({
  playerDocument:profile,apiBase:config.realm||'test-realm',playerIdentity:p=>p?.id,
  explorePlayerState:profile,explorePlayerRealm:config.realm||'test-realm',exploreReadError:'',exploreBusy:false,explorePlan:null,exploreMeta:null,
  exploreSettings:()=>settings,exploreConsigliere:()=>({}),exploreAutoTier:()=>1,exploreTierModes:()=>({}),
  EXPLORE_TIERS:[0,1,2,3,4,5,6].map(value=>({value})),GROWTH_STATIC_API:'https://fixture',
  hkFullyClosed:false,hkRunner:{running:false,signal:{aborted:false}},hkStateStore:{snapshot:null},
  hkStorageDb:!!config.idb,hkStorageTransaction:async(mode,f)=>f({get:k=>structuredClone(db.get(k)),put:(v,k)=>db.set(k,structuredClone(v))}),
  localStorage:{getItem:k=>{if(config.disabled)throw Error('disabled');return db.get(k)||null;},
   setItem:(k,v)=>{if(config.disabled)throw Error('quota');db.set(k,v);}},
  mapBuildingAreas:new Map(),buildingStudyCache:new Map(),renderExplore:noop,requireLicense:()=>true,
  language:'ru',either:ru=>ru,log:noop,recordDiagnostic:(event,data)=>diag.push({event,data}),DOMException,
  nativeNetworkFetch:noop,load:()=>config.saved||{},cityLabel:c=>c?.city_id||c?.name||'',Date:{now:()=>time.now},
  gameFetchText:async(_,url,opts)=>{
    config.cacheModes?.push(opts.cache);
    const path=new URL(url).pathname;
    trace.push('CDN '+path);
    if(config.cdnHook)await config.cdnHook(ctx,path);
    if(config.status)return {response:{ok:false,status:config.status},text:''};
    const payload=path==='/cities'?[{id:'town'}]:config.areas||[area('a'),area('b'),area('c')];
    return {response:{ok:true},text:JSON.stringify(payload)};
  },
  apiJson:async(path,method)=>{
    trace.push(path);
    if(config.hook)await config.hook(ctx,path);
    if(path==='/player/me'){assert.equal(method,'POST');return structuredClone(profile);}
    assert.equal(method,'GET');
    if(path==='/cities')return [{id:'town',name:'Town'}];
    const id=path.split('/')[2];
    if(path.endsWith('/buildings'))return config.defs?.[id]??[{building_id:'way1',building_type:'normal',total_events:7}];
    return area(id);
  }
 },{codeGeneration:{strings:false,wasm:false}});
 code.runInContext(ctx,{timeout:1000});
 const reset=()=>trace.splice(0,trace.length);
 const load=(force=false)=>ctx.exploreLoadMeta(force,ctx.explorePlayerState);
 return {ctx,trace,diag,db,settings,time,load,reset,config};
}
test('Cold, fast return, plan calculation, launch check and post-run rebuild',async()=>{
 const {ctx,trace,reset,load}=run();
 assert.ok(await ctx.refreshExplore(false));
 assert.deepEqual(reset(),['/player/me','CDN /city/town/game_area']);
 assert.ok(await ctx.refreshExplore(false));
 assert.deepEqual(reset(),['/player/me']);
 assert.equal((await ctx.exploreBuildPlan()).selected.length,1);
 assert.deepEqual(reset(),[]);
 assert.equal((await ctx.exploreBuildPlan(true)).selected.length,1);
 assert.deepEqual(reset(),['/player/me']);
 await load();
 assert.deepEqual(trace,[]);
 assert.equal((src.match(/exploreMeta=await exploreLoadMeta\(false,exploreState\(\)\)/g)||[]).length,2);
});
for(const idb of [true,false])test((idb?'IndexedDB':'localStorage')+' cold browser reload reuses district data without storing player progress',async()=>{
 const db=new Map();
 await run(account(),{db,idb}).load();
 assert.equal(db.size,1);
 const data=JSON.stringify([...db.values()]);
 assert.doesNotMatch(data,/battle_level|level|timer|Authorization|nickname|token|currencies|player_id/);
 const second=run(account(),{db,idb});
 assert.equal((await second.load()).districts.length,1);
 assert.deepEqual(second.trace,[]);
});
test('Account and server isolation, forced refresh, expiry and clock rollback',async()=>{
 const db=new Map(), first=run(account(),{db});
 await first.load();
 first.reset();await first.load(true);assert.equal(first.trace.length,1);
 first.reset();first.time.now+=86400001;await first.load();assert.equal(first.trace.length,1);
 first.reset();first.time.now-=3600000;await first.load();assert.equal(first.trace.length,1);
 const other=run(account('200'),{db});await other.load();assert.equal(other.trace.length,1);
 const realm=run(account(),{db,realm:'other'});await realm.load();assert.equal(realm.trace.length,1);
 assert.equal(db.size,3);
});
test('No persisted record for a missing ID, storage errors leave a working session cache',async()=>{
 const anon=run(account(''));await anon.load();assert.equal(anon.db.size,0);
 const broken=run(account(),{disabled:true});await broken.load();broken.reset();await broken.load();
 assert.deepEqual(broken.trace,[]);
 assert.ok(broken.diag.some(d=>d.event==='explore-area-memory-only'));
});
test('Live level, events, type, active set and filters win over the stored catalogue',async()=>{
 const profile=account('1',[row(1,'a',''),row(2,'a','')]);
 const {ctx,load,reset,settings,trace}=run(profile,{areas:[area('a',['way1'])]});
 let m=await load();
 assert.equal(m.buildingMeta.way1.buildingType,'investment');assert.equal(m.buildingMeta.way2.buildingType,'normal');
 reset();
 Object.assign(profile.buildings[0],{level:42,battle_level:3,total_events:19,building_type:'normal'});
 profile.buildings.splice(1,1,row(3,'a','investment'));
 m=await load();
 assert.equal(m.buildingMeta.way2,undefined);assert.equal(m.buildingMeta.way1.buildingType,'normal');
 assert.equal(m.buildingMeta.way1.totalEvents,19);assert.equal(m.buildingMeta.way3.buildingType,'investment');
 settings.buildingType='normal';
 const plan=await ctx.exploreBuildPlan();assert.equal(plan.selected.length,1);
 assert.equal(plan.selected[0].level,42);assert.equal(plan.selected[0].battle_level,3);assert.deepEqual(trace,[]);
});
test('New district only, then removed districts do not stay in the filter',async()=>{
 const profile=account();
 const {load,reset}=run(profile);
 await load();reset();
 profile.buildings.push(row(2,'b'));profile.areas.areas.push({gamearea_id:'b',city_id:'town'});
 assert.equal((await load()).districts.length,2);
 assert.deepEqual(reset(),['CDN /city/town/game_area']);
 profile.buildings.shift();
 assert.deepEqual(canon((await load()).districts.map(d=>d.areaId)),['b']);assert.deepEqual(reset(),[]);
});
test('Unmapped ID from a new district is recovered before fetching old districts',async()=>{
 const profile=account();
 const {load,reset}=run(profile,{defs:{b:[{building_id:'way2'}]}});
 await load();reset();
 profile.buildings.push(row(2,''));profile.areas.areas.push({gamearea_id:'b',city_id:'town'});
 assert.equal((await load()).buildingMeta.way2.areaId,'b');
 assert.deepEqual(reset(),['CDN /city/town/game_area','/game_area/b/buildings']);
 assert.equal((await load()).buildingMeta.way2.areaId,'b');
 assert.deepEqual(reset(),[]);
});
test('Already known map assignments never need all district definitions',async()=>{
 const {load,trace}=run(account('1',[row(1,'')],['a','b','c']),{saved:{mapBuildingAreasByPlayer:{'1':{way1:'b'}}}});
 assert.equal((await load()).buildingMeta.way1.areaId,'b');assert.deepEqual(trace,['CDN /city/town/game_area']);
});
test('A requested event sort fills missing definitions once, only current events are used afterwards',async()=>{
 const profile=account(),{ctx,load,settings,reset}=run(profile);
 await load();reset();settings.totalEvents='max';
 let p=await ctx.exploreBuildPlan();assert.equal(p.selected[0].totalEvents,7);
 assert.deepEqual(reset(),['/game_area/a/buildings']);
 profile.buildings[0].total_events=12;
 p=await ctx.exploreBuildPlan(true);assert.equal(p.selected[0].totalEvents,12);
 assert.deepEqual(reset(),['/player/me']);
});
test('Missing catalogue falls back to actual district data, cached until explicitly refreshed',async()=>{
 const profile=account('1',[row(1,'a','')]);
 const {load,reset}=run(profile,{areas:[]});
 assert.equal((await load()).buildingMeta.way1.buildingType,'normal');
 assert.deepEqual(reset(),['CDN /city/town/game_area','/cities','/game_area/a','/game_area/a/buildings']);
 await load();assert.deepEqual(reset(),[]);
});
test('Partial district failure is retried individually, successful districts are retained',async()=>{
 const config={areas:[],hook:(_,path)=>{if(path==='/game_area/b')throw Error('dropped')}};
 const {load,reset}=run(account('1',[row(1),row(2,'b')],['a','b']),config);
 assert.equal((await load()).errors,1);reset();config.hook=null;
 assert.equal((await load()).errors,0);
 assert.deepEqual(reset(),['CDN /city/town/game_area','/cities','/game_area/b']);
});
test('429 halts further work with no retry and keeps completed areas',async()=>{
 const config={areas:[],hook:(_,path)=>{if(path==='/game_area/b')throw Object.assign(Error('limited'),{httpStatus:429})}};
 const {load,reset}=run(account('1',[row(1),row(2,'b'),row(3,'c')],['a','b','c']),config);
 await assert.rejects(load(),e=>e.httpStatus===429);
 assert.deepEqual(reset(),['CDN /city/town/game_area','/cities','/game_area/a','/game_area/b']);
 config.hook=null;await load();assert.ok(!reset().includes('/game_area/a'));
 const limited=run(account(),{status:429});await assert.rejects(limited.load(),e=>e.httpStatus===429);
 assert.deepEqual(limited.trace,['CDN /city/town/game_area']);
});
test('Changed account, realm or aborted task cannot consume stale results',async()=>{
 for(const mode of ['owner','realm','abort']){
  const {load,db,ctx}=run(account(),{cdnHook:c=>{
    if(mode==='realm')c.apiBase='another';
    if(mode==='owner')c.playerDocument=account('new');
    if(mode==='abort')c.hkRunner={running:true,signal:{aborted:true}};
  }});
  await assert.rejects(load(),e=>mode==='abort'?e.name==='AbortError':e.message.includes('Аккаунт'));
  assert.equal(db.size,0);assert.equal(ctx.exploreMeta,null);
 }
});
test('Malformed cache rows are ignored, never treated as official investment data',async()=>{
 const db=new Map(),{load}=run(account(),{db,idb:true});
 await load();const k=[...db.keys()][0];
 db.set(k,[null,{id:'a',at:1e12,official:true}, {...db.get(k)[0],defs:[null]}]);
 const second=run(account(),{db,idb:true});await second.load();assert.equal(second.trace.length,1);
});
test('Manual refresh revalidates the city catalogue, including the fallback if the city ID was omitted',async()=>{
 for(const known of [true,false]){
  const a=account('1',[row(1,'a','')]);
  if(!known)delete a.areas.areas[0].city_id;
  const config={areas:[area('a')],cacheModes:[]};
  const {load,reset,ctx}=run(a,config);
  assert.equal((await load()).buildingMeta.way1.buildingType,'normal');
  reset();config.cacheModes.length=0;
  config.areas=[area('a',['way1'])];
  assert.equal((await load(true)).buildingMeta.way1.buildingType,'investment');
  assert.deepEqual(reset(),known?['CDN /city/town/game_area']:['CDN /cities','CDN /city/town/game_area']);
  assert.deepEqual(config.cacheModes,known?['no-cache']:['no-cache','no-cache']);
  config.cacheModes.length=0;
  await ctx.exploreStaticTypesJson('https://fixture','/game_area/a/buildings');
  assert.deepEqual(config.cacheModes,['force-cache']);
 }
});
test('20 districts and 60 buildings in two cities only fetch new city data once, including numeric city IDs',async()=>{
 const districts=Array.from({length:20},(_,i)=>'d'+i);
 const player=account('42',Array.from({length:60},(_,i)=>row(1000+i,districts[i%20])),districts);
 const records=districts.map((id,i)=>{
   const item=area(id);
   item.info.city_id=player.areas.areas[i].city_id=i%2+1;
   return item;
 });
 const {ctx,reset,time}=run(player,{areas:records});
 assert.ok(await ctx.refreshExplore());
 assert.equal(ctx.exploreMeta.districts.length,20);
 assert.deepEqual(reset(),['/player/me','CDN /city/1/game_area','CDN /city/2/game_area']);
 time.now+=13000;
 assert.ok(await ctx.refreshExplore());
 assert.deepEqual(reset(),['/player/me']);
});
test('A failed forced lookup retries only the missing district on the next visit',async()=>{
 const config={areas:[area('a'),area('b')]};
 const {load,reset}=run(account('1',[row(1),row(2,'b')],['a','b']),config);
 await load();reset();config.areas=[area('a')];
 config.hook=(_,path)=>{if(path==='/game_area/b')throw Error('dropped')};
 assert.equal((await load(true)).errors,1);
 reset();config.hook=null;
 assert.equal((await load()).errors,0);
 assert.deepEqual(reset(),['CDN /city/town/game_area','/cities','/game_area/b']);
});
