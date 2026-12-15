const fs=require('node:fs'),assert=require('node:assert/strict');
const script=fs.readFileSync(require("node:path").join(__dirname,"../baseline/topking/HamsterKingMobile.current.user.js"),"utf8");
const code=script.slice(script.indexOf("const tkWeeklyClan="),script.indexOf("async function syncClanActivityAutomatic("))
const run=new Function('apiJson','clanSkillsServerJson','licenseState','hkRunner','recordDiagnostic',`
 const tkBranchBusy=false,hkFullyClosed=false,apiHeaders={Authorization:true},playerIdentity=v=>v.id,playerDocument={player:{id:"me"}},document={hidden:false},gameRetryDelay=async()=>{},clanSkillScanning=false,clanActivityAutoBusy=false,log=()=>{},either=x=>x,setTimeout=()=>1;
 ${code}
 return syncTkWeekly()
`);
(async()=>{
const team="bd46c04f-60ed-4382-84c5-bdfa7af4a9cd",cycle="2026-12-08T12:00:00.000Z",areas=["city_name_moscow_04","city_name_moscow_02"];
for(const mode of ["other","not-linked","busy","leased","missing","changed","stale","ok"]){
 const license={allowed:true,pitCapacitySync:mode!=="not-linked",token:true,playerId:"me"};
 const posted=[],calls=[],events=[];
 const game=async(path,method,body)=>{
  calls.push(path);
  if(path==="/clan/info")return {clan:{clan_id:mode==="other"?"other":team,number_of_members:48}};
  if(path==="/clan/members?clan_id="+team){
   if(mode==="changed")license.playerId="different";
   return {clan_members:Array.from({length:48},(_,i)=>({nickname:"Name "+i,hamsters_power:mode==="missing"&&i===5?undefined:600000000+i,role:"MEMBER",username:"private",exp_points:99}))}
  }
  if(path.startsWith("/region/war_plan?"))return {region_war_plan:{leaderboard_type:path.split("=")[1]+"_clan_lb"}};
  if(path==="/leaderboard"){assert.equal(method,"POST");return {status:"ACTUAL",id:body.leaderboard_type+"_"+(mode==="stale"?"old":cycle)}}
  if(path.startsWith("/leaderboard/clan_members?"))return {members_scores:Array.from({length:48},(_,i)=>({nickname:"Name "+i,score:1000*i,rank:i||null}))};
  throw Error("unexpected")
 };
 await run(game,async(path,x)=>{assert.equal(path,"/weekly");posted.push(x);return mode==="leased"?{wait:200}:{lease:"test",areas,cycle,count:48,wait:1800}},license,{running:mode==="busy"},(name,data)=>events.push(data))
 assert.equal(posted.length,({other:1,"not-linked":0,busy:0,leased:1,missing:1,changed:1,stale:2,ok:3})[mode],mode+JSON.stringify(events));
 if(mode==="leased")assert.equal(calls.length,0);
 if(mode==="ok"){
  assert.equal(calls.length,8);assert.equal(posted[1].players[1].power,600000001);assert(!JSON.stringify(posted).includes("private"));assert.equal(posted[2].areas[1].rows.length,48)
 }
}
console.log("8 JS scenarios passed")
})()
