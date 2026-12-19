const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
const code=script.slice(script.indexOf('let tkCutTimer='),script.indexOf('// TK weekly results.'));
async function test(mode){
 const sent=[],area='city_name_moscow_02';
 const c={hkFullyClosed:false,licenseState:{allowed:true,pitCapacitySync:true,token:true,playerId:'me'},apiHeaders:{Authorization:true},
  playerDocument:{player:{id:'me'}},playerIdentity:r=>r.id,document:{hidden:false},hkRunner:{running:false},
  tkWeeklyBusy:false,tkBranchBusy:false,clanActivityAutoBusy:false,clanSkillScanning:false,recordDiagnostic:()=>{},setTimeout:()=>1,
  clanSkillsServerJson:async(_,x)=>{if(x.action==='claim')return {area,lease:'test',plan:true};sent.push(x)},
  apiJson:async path=>{
   assert.equal(path,'/leaderboard');
   if(mode==='changed')c.playerDocument.player.id='other';
   if(mode==='closed')c.hkFullyClosed=true;
   c.document.hidden=true;
   return {id:area+'_clan_lb_test',top:[],status:'ACTUAL'}
  }};
 await vm.runInNewContext(code+'\npollTkCut()',c);
 assert.equal(sent.length,mode==='background'?1:0);
}
Promise.all(['background','closed','changed'].map(test)).then(()=>console.log('District sample scope OK'));
