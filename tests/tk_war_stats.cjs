'use strict';
// All traffic is intercepted. This fixture never contacts a game, HK or a real account.
const fs=require('node:fs'),path=require('node:path'),pw=require('playwright'),assert=require('node:assert/strict');
const engine=process.env.ENGINE||'chromium',ff=engine==='firefox';
const script=fs.readFileSync(process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const game='https://app.hamsterking.games',api='https://hk-game-api.hwgame.cloud';
const tk='bd46c04f-60ed-4382-84c5-bdfa7af4a9cd';
(async()=>{
 const browser=await pw[engine].launch(ff?{}:{executablePath:'/usr/bin/chromium'});
 try{
  for(const clan of [tk,'outside','']){
   const p=await browser.newPage({locale:'ru-RU',serviceWorkers:'block',viewport:{width:430,height:860}});
   const errors=[],posts=[],gameHits=[],seen=[],headers={'Access-Control-Allow-Origin':game,
     'Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
   p.on('pageerror',err=>errors.push(err.message.slice(0,200)));
   p.on('dialog',d=>d.dismiss());
   p.setDefaultTimeout(11000);
   const profile={type:'success',player:{id:123,nickname:'private-profile',...(clan?{clan_id:clan}:{})},buildings:[],
      pit_generals:{is_finish:true,preset_id:'clan_gen_pr02',level:0},inventory:{items:[]},
      currencies:['cur_pit_pass','cur_pit_2_pass','cur_pit_3_pass'].map(currency_id=>({currency_id,quantity:25,max_value:25}))};
   for(const k of ['pit','pit2','pit_pve'])profile[k]={level:100,min_pit_level:100,is_finish:true};
   let now=Date.now()-40000,block=clan===tk;
   const state={id:'a-b-c',name:'Тестовый моб',health:600,initial_health:600,end_timer:3600000,defender_clan_id:'private-clan'};
   let won=true,omit=false;
   await p.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url()),url=u.pathname;
     if(req.isNavigationRequest())return r.fulfill({contentType:'text/html',body:'<html><body></body></html>'});
     if(req.method()==='OPTIONS')return r.fulfill({headers,status:204});
     const ok=json=>r.fulfill({json,headers});
     if(u.hostname==='hk-api.tk-clan.ru'){
       if(url==='/api/v1/check')return ok({allowed:true,token:'fixture',pit_capacity_sync:true});
       if(url==='/api/v1/tk-war-stats/submit'){
         const body=req.postDataJSON();
         if(req.headers().authorization!=='Bearer fixture')errors.push('missing auth');
         if(/private-|defender_id|battle_result|player_id|nickname|secret|Bearer|token|photo/.test(JSON.stringify(body)))errors.push('extra data');
         posts.push(body.events);
         if(block)return r.fulfill({headers,status:503,json:{error:'test-only'}});
         seen.push(...body.events);
         return ok({ok:true,accepted:body.events.map(e=>e.id)});
       }
       if(url==='/api/v1/battle-history/submit')return ok({ok:true,accepted:req.postDataJSON().events.map(e=>e.id)});
       return ok({ok:true,wait:600});
     }
     if(u.origin!==api)return r.fulfill({status:403,headers,json:{error:'test-only'}});
     if(url==='/player/me')return ok(profile);
     if(url==='/shop/view')return ok({shop_lots:[]});
     if(url==='/battle_presets/view')return ok({pit_generals_presets:[{id:'clan_gen_pr02',meta:{power:75000}}]});
     if(url==='/clan/active_battles'||url.startsWith('/alliance_war/')){
       gameHits.push(url);
       const base={type:'success',timestamp:now+=340,player:profile.player};
       if(url==='/clan/active_battles')return ok({...base,alliance_attack_war:state,clan_defense_wars:[{id:'private-defense'}]});
       if(url==='/alliance_war/declare')return ok({...base,alliance_attack_war:{...state,attack_timer:200}});
       if(url==='/alliance_war/fight'){
         if(won==='error')return r.fulfill({status:409,headers,json:{type:'error'}});
         if(won===true)state.health=Math.max(0,state.health-300);
         return ok({...base,battle_result:{is_win:won,winrate:.9,battle_process:[true],secret:'private-secret'},
           ...(omit?{}:{alliance_attack_war:state})});
       }
       if(url==='/alliance_war/clan_wars_history')return ok({...base,wars:[{...state,attacker_alliance_id:'defender',id:'private-defense'},state]});
       if(url==='/alliance_war/clan_war_history')return ok({...base,war_history:[{timestamp:now-600,player_nickname:'private-other',value:-300},
          {timestamp:now-1400,player_nickname:'private-one',value:-300}]});
       return ok(base);
     }
     return ok({type:'success',lots:[],cities:[],bosses:[],history:[],items:[],hamsters:[]});
   });
   const boot=async()=>{
     await p.goto(game+'/app_2208.html');
     await p.addScriptTag({content:script.replace('function hkBattleHistoryCapture(url,body,context)',
       'window.__journalTest={apiJson,flush:hkWarStats.flush};function hkBattleHistoryCapture(url,body,context)')});
     await p.waitForFunction(()=>window.__journalTest&&!window.fetch.toString().includes('[native code]'));
     await p.evaluate(async api=>(await fetch(api+'/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json(),api);
     await p.waitForTimeout(1400);
   };
   await boot();
   let intended=0;
   const hit=async (url,method='GET',transport='fetch')=>{
     intended++;
     await p.evaluate(async({api,url,method,transport})=>{
       const post=method==='POST'?{defender_id:'private-defender'}:null;
       if(transport==='hk')return void await window.__journalTest.apiJson(url,method,post,false,0,18000,'wars:fight');
       if(transport==='xhr')return new Promise((ok,fail)=>{const x=new XMLHttpRequest();x.open(method,api+url);x.onload=()=>ok();x.onerror=fail;x.send(post?JSON.stringify(post):null)});
       await (await fetch(api+url,{method,body:post?JSON.stringify(post):null})).json();
     },{api,url,method,transport});
     await p.waitForTimeout(60);
   };
   const queue=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('hk.tk-war.v1:')).map(k=>JSON.parse(localStorage[k])));
   const flush=()=>p.evaluate(()=>window.__journalTest.flush());
   await hit('/alliance_war/declare','POST');
   await hit('/clan/active_battles','GET','xhr');
   await hit('/clan/active_battles');
   await hit('/alliance_war/fight','POST');
   await flush();
   if(clan!==tk){
     assert.equal(posts.length,0);assert.deepEqual(await queue(),[]);
   }else{
     assert.ok(posts.length>0);
     const pending=await queue();
     assert.equal(pending.filter(e=>e.kind==='active').length,1);
     assert.equal(pending.filter(e=>e.kind==='attack').length,1);
     block=false;
     await boot();await flush();
     assert.deepEqual((await queue()),[]);
     assert.deepEqual(seen.map(a=>a.id).sort(),pending.map(a=>a.id).sort());
     await hit('/clan/active_battles');
     omit=true;won=false;await hit('/alliance_war/fight','POST','xhr');
     omit=false;won='error';await hit('/alliance_war/fight','POST','fetch');
     won=null;await hit('/alliance_war/fight','POST','xhr');
     won=true;await hit('/alliance_war/fight','POST','hk');
     await hit('/alliance_war/clan_wars_history');
     await hit('/alliance_war/clan_war_history?war_id=a-b-c');
     await flush();await p.waitForTimeout(190);
     const attacks=seen.filter(x=>x.kind==='attack').sort((a,b)=>a.at-b.at);
     assert.deepEqual(attacks.map(x=>x.won),[true,false,null,true]);
     assert.equal(attacks.at(-1).hp,0);
     assert.equal(seen.find(e=>e.kind==='declare').opens_at,seen.find(e=>e.kind==='declare').at+200);
     assert.equal(seen.filter(e=>e.kind==='history').length,1);
     const log=seen.find(e=>e.kind==='log');assert.equal(log.last_hit-log.first_hit,800);
     assert(seen.every(e=>e.war==='a-b-c'));
     assert.equal(seen.length,new Set(seen.map(e=>e.id)).size);
     if(process.env.WAR_FIXTURE)fs.writeFileSync(process.env.WAR_FIXTURE,JSON.stringify({events:seen}));
     const old=posts.length;
     await p.evaluate(()=>document.querySelector('#hk-panel').classList.add('open'));
     await p.locator('#hk-interface-toggle').evaluate(node=>node.click());
     await p.locator('#hk-share-public').uncheck();
     await hit('/clan/active_battles');await hit('/alliance_war/fight','POST');await flush();
     assert.equal(posts.length,old);assert.equal((await queue()).length,0);
   }
   assert.deepEqual(errors,[]);
   assert.equal(gameHits.length,intended);
   console.log('PASS',engine,clan===tk?'TK':clan||'none','game',intended,'accepted',seen.length);
   await p.close();
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
