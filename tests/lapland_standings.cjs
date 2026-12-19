const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('async function sampleLapland('),script.indexOf('function scheduleTkCut('));
(async()=>{
 const areas=Array.from({length:5},(_,i)=>'city_name_lapland_0'+(i+1));
 const tests=['city_name_lapland_clan_lb','city_name_lapland_player_lb','regions',
  ...areas.flatMap(a=>[a+'_clan_lb',a+'_player_lb',...[1,2,3,4].map(n=>a+'_personal_tournament_0'+n+'_lb')])];
 for (const kind of tests) {
  let calls=0,sent=0;
  const f=vm.runInNewContext(code+'\nsampleLapland',{apiJson:async(path,method,payload)=>{
   calls++;
   if(kind==='regions'){
    assert.equal(method,'GET');assert.ok(path.startsWith('/city/regions?city_id='));
    return {regions:areas.map(id=>({id,ownership:{clan_name:'TK'},ownership_clan_passive_income_currency:[{currency_id:'cur_alliance',quantity:123}]}))};
   }
   assert.equal(path,'/leaderboard');assert.equal(method,'POST');
   assert.equal(payload.leaderboard_type,kind);
   return {id:kind+'_test',status:'ACTUAL',top:[{id:7,name:'TK',score:23,rank:1,privateField:'secret'}],your_lb_slot:'secret'};
  }});
  for(const same of [true,false])await f({lapland:kind,lease:'test'},()=>same,doc=>{
   assert.equal(doc.kind,kind);assert.ok(!JSON.stringify(doc).includes('secret'));
   assert.equal(kind==='regions'?doc.rows[4].gold:doc.rows[0].score,kind==='regions'?123:23);sent++;
  });
  assert.equal(calls,2);assert.equal(sent,1);
 }
 console.log('Lapland: 32 board keys, regional metadata, account switch and public field selection OK');
})().catch(err=>{console.error(err);process.exitCode=1});
