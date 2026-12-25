'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(process.argv[2]||path.join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('let tkCutTimer='),script.indexOf('// TK weekly results.'));
const cities={
  city_name_moscow_05:'aa3d99b6-054c-4add-a825-437eea6514be',
  city_name_new_york_04:'bcb09d51-bad7-4ddf-a564-e6003ff9745f',
  city_name_seoul_03:'26e3327d-e318-4994-b2e5-d6d532817e7c'
};
const clone=x=>JSON.parse(JSON.stringify(x));
async function run(area,scenario,mode='info'){
 const city=cities[area],kind=area+'_clan_lb',id=kind+'_2026-12-22T12:00:00.000Z';
 const sent=[],reads=[],claims=[];
 const context={hkFullyClosed:false,licenseState:{allowed:true,pitCapacitySync:true,token:true,playerId:'me'},
   apiHeaders:{Authorization:true},playerDocument:{player:{id:'me'}},playerIdentity:p=>p.id,
   document:{hidden:false},hkRunner:{running:scenario==='playing'},tkWeeklyBusy:false,tkBranchBusy:false,
   clanActivityAutoBusy:false,clanSkillScanning:false,recordDiagnostic:()=>{},setTimeout:()=>1,gameRetryDelay:async()=>{},
   clanSkillsServerJson:async(url,doc)=>{
     if(doc.action!=='claim'){sent.push(clone(doc));return}
     claims.push({url,doc:clone(doc)});
     if(scenario==='wait')return {wait:600};
     if(mode==='plan')return {area,lease:'test',plan:true};
     return {region_info:scenario==='unknown'?'city_name_minsk_03':area,lease:scenario==='missingLease'?null:'test'};
   },
   apiJson:async(url,method)=>{
     reads.push([url,method]);
     if(scenario==='accountChange')context.playerDocument.player.id='other';
     if(scenario==='background')context.document.hidden=true;
     if(scenario==='429')throw Error('429');
     if(mode==='plan'){
       if(url==='/leaderboard')return {id,status:'ACTUAL',top:[{id:'clan',name:'Clan',score:4,rank:1,players:'omit'}]};
       const type=scenario==='bare'?kind:scenario==='old'?kind+'_2026-12-15T12:00:00.000Z':id;
       return {region_war_plan:{region_id:scenario==='wrongId'?'city_name_minsk_03':area,leaderboard_type:type,
         graph:[{index:1,level:0,next:[],other:'omit'}],config:{nodes:[[{node_index:1,battle_type:'PIT',finished:true,
           conditions:{multiplier:50,min_start_level:1,min_levels_to_win:1,other:'omit'}}]]}}};
     }
     const row={id:area,city_id:city,ownership_clan_passive_income_currency:[{currency_id:'cur_alliance',quantity:123},{currency_id:'unrelated',quantity:991}],
       ownership:{clan_id:900,clan_name:' Test ',unrelated:'omit'},other:'omit'};
     if(scenario==='empty')return {regions:[]};
     if(scenario==='duplicate')return {regions:[row,row]};
     if(scenario==='disabled')row.meta={disabled:true};
     if(scenario==='differentCity')row.city_id='other';
     if(scenario==='zero'){row.ownership=null;row.ownership_clan_passive_income_currency[0].quantity=0}
     if(scenario==='missingOwner'||scenario==='missingBoth')delete row.ownership;
     if(scenario==='missingBoth'||scenario==='missingGold')delete row.ownership_clan_passive_income_currency;
     return {regions:[{id:'other',ownership:null},row],private_data:'omit'};
   }};
 await vm.runInNewContext(code+'\npollTkCut()',context);
 if(scenario==='playing'){assert.deepEqual(claims,[]);assert.deepEqual(reads,[]);assert.deepEqual(sent,[]);return}
 assert.equal(claims.length,1);assert.equal(claims[0].url,'/district-sample');assert.equal(claims[0].doc.districtInfo,true);
 if(mode==='plan'){
   assert.deepEqual(reads,[['/leaderboard','POST'],['/region/war_plan?region_id='+area,'GET']]);
   assert.equal(sent.length,1);assert.equal(sent[0].op,id);
   assert.equal('plan' in sent[0],['bare','dated'].includes(scenario));assert.ok(!JSON.stringify(sent).includes('omit'));return;
 }
 if(['wait','missingLease','unknown'].includes(scenario))assert.deepEqual(reads,[]);
 else assert.deepEqual(reads,[['/city/regions?city_id='+city,'GET']]);
 if(!['ok','missingGold','missingOwner','zero'].includes(scenario)){assert.deepEqual(sent,[],scenario);return}
 const owner_status=scenario==='zero'?'unowned':scenario==='missingOwner'?'unknown':'owned';
 const gold=scenario==='zero'?0:scenario==='missingGold'?null:123;
 assert.deepEqual(sent,[{action:'region-info',area,lease:'test',facts:{gold,owner_status,owner:owner_status==='owned'?{clan_id:'900',name:'Test'}:null}}]);
}
(async()=>{
 for(const area of Object.keys(cities)){
   for(const scenario of ['ok','zero','missingGold','missingOwner','missingBoth','differentCity','duplicate','empty','disabled','429','unknown','missingLease','accountChange','background','playing','wait'])await run(area,scenario);
   for(const scenario of ['bare','dated','old','wrongId'])await run(area,scenario,'plan');
   console.log('PASS',area,'20 district sampling scenarios');
 }
})().catch(err=>{console.error(err);process.exitCode=1});
