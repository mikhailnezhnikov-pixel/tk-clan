const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('function laplandPrizes('),script.indexOf('function scheduleTkCut('));
(async()=>{
 const extract=vm.runInNewContext(code+'\nlaplandPrizes');
 const publicItem={id:'item_bsn_tier3_ss'};
 const ranks=Array.from({length:10},(_,i)=>({min_rank:i+1,max_rank:i+1,reward_view:{items:[publicItem]}}));
 const parsed=extract({rewards:ranks});
 assert.equal(parsed.length,10);
 for(const tier of parsed)assert.deepEqual(JSON.parse(JSON.stringify(tier.personal)),[publicItem]);
 assert.equal(extract({rewards:[{min_rank:1,reward_view:[{items:[publicItem]}]}]})[0].personal[0].id,publicItem.id);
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
   return {id:kind+'_test',status:'ACTUAL',
    rewards:[{min_rank:'1',max_rank:'3',clan_reward_view:{clan_currencies:[{id:'cur_alliance',count:200}]},
      reward_view:{items:[{id:'item_pit_token',count:2},{item_id:'item_bsn_tier3_ss_plus_fix2_pitnrg_t5',count:'1'}]},partial_reward_view:{currencies:[{id:'cur_prem',count:10}]}}],
    score_rewards:[{min_score:20,max_score:0,reward_view:{currencies:[{id:'cur_cap',count:50,chance:0.5}]}}],
    bonus_score_rewards:[{min_score:100,is_available:'secret',reward_view:{items:[{id:'item_pit_token',count:1}]}}],
    top:[{id:7,name:'TK',score:23,rank:1,privateField:'secret'}],your_lb_slot:'secret'};
  }});
  for(const same of [true,false])await f({lapland:kind,lease:'test'},()=>same,doc=>{
   if(kind!=='regions'){
    assert.deepEqual(JSON.parse(JSON.stringify(doc.prizeStats)),{tiers:[1,1,1],entries:6,optionalCount:true});
    assert.equal(doc.prizes[0].clan[0].count,200);
    assert.equal(doc.prizes[0].personal[0].id,'item_pit_token');
    assert.equal(doc.prizes[0].personal[1].id,'item_bsn_tier3_ss_plus_fix2_pitnrg_t5');
    assert.equal(doc.prizes[0].personal[1].count,1);
    assert.equal(doc.prizes[0].shared[0].count,10);
    assert.equal(doc.prizes[1].personal[0].chance,0.5);
    assert.equal(doc.prizes[2].basis,'bonus');
   }
   assert.equal(doc.kind,kind);assert.ok(!JSON.stringify(doc).includes('secret'));
   assert.equal(kind==='regions'?doc.rows[4].gold:doc.rows[0].score,kind==='regions'?123:23);sent++;
  });
  assert.equal(calls,2);assert.equal(sent,1);
 }
 console.log('Lapland: 32 board keys, regional metadata, account switch and public field selection OK');
})().catch(err=>{console.error(err);process.exitCode=1});
