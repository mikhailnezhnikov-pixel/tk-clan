'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(require('node:path').join(__dirname,'../baseline/topking/HamsterKingMobile.current.user.js'),'utf8');
function part(a,b){
  const i=script.indexOf(a),j=script.indexOf(b,i+1);
  assert(i>=0&&j>i,a);return script.slice(i,j)
}
const m=vm.runInNewContext(
  part('const hkAdvisor_SCALE_KNOTS=', 'function hkAdvisor_validPitPreview')+
  part('function hkPitPawEquivalent','function hkPitPawInputs')+
  part('  const lapBasePoints=', '  function rateAt(')+
  '\n({lapBasePoints,lapStarts,lapChance,lapEnemies,lapTriple,hkPitPawEquivalent})',
  {validAward:Number.isSafeInteger,validRound:v=>Number.isSafeInteger(v)&&v>0});
const v='3.3.0.423-prod.r.c';
for(const [p,e,shown] of [[732225,1507978,25],[732225,1900000,10],[732225,1700000,17],[732225,2100000,4],
  [1497225,2908147,23],[1497225,2372602,30],[1497225,1928981,38],[1497225,1562181,47],[1497225,3553573,6]]){
  assert(Math.abs(Math.floor(m.lapChance(p,e,v))-shown)<=1)
}
for(const type of ['normal','boss'])for(const power of [732225,1497225,19000000]){
  const levels=m.lapStarts(type,power,160,{cap:5},v);
  assert(levels[0]<=levels[1]&&levels[1]<=levels[2])
  for(const [i,level] of levels.entries()){
    const cost=l=>m.hkPitPawEquivalent(m.lapChance(power,m.lapEnemies[type][l-1],v),5)
    assert(cost(level)<=[.5,5,50][i])
    assert(level===160||cost(level+1)>[.5,5,50][i])
  }
  assert(m.lapStarts(type,power,20,{cap:5},v).every(l=>l<=20))
}
assert.equal(m.lapBasePoints[26]*75,23625)
assert.equal(m.lapBasePoints[40]*75,41625)
assert.equal(m.lapBasePoints[40]*50,27750)
const upgrade=part('  const lapNut=', '  const def = node =>');
const helpers=part('function growthCartelFirst(', 'function growthBestGeneral(');
async function test(general,percent=100,mode='ok'){
  const key=general?'player_hamster_generals':'playerHamsters',wallet={item_event_nyear_cur_lapnut:100,item_event_nyear_cur_laptoken:20}
  function row(id,level,delta,nuts,tokens){
    const costs={items:[{id:'item_event_nyear_cur_lapnut',quantity:nuts}]}
    if(general)costs.items.push({id:'item_event_nyear_cur_laptoken',quantity:tokens})
    return {hamster_id:id,faction_id:id==='other'?'blue':'lap',level,nextLevelUp:{costs,diff:1},
      levelUpOptions:[{level_multiple:10,targetLevel:level+10,diff:delta,costs}]}
  }
  const rows=[row('other',10,50000,1,1),row('A',20,90,90,18),row('B',54,80,40,4)]
  if(mode==='tokensOnly')rows[2].nextLevelUp.costs.items.shift()
  if(mode==='small')for(const r of rows)r.levelUpOptions=[]
  if(mode==='foreign')for(const r of rows)r.nextLevelUp.costs.items.push({id:'cur_prem',quantity:1})
  const previews=new Map(rows.map(r=>[r.hamster_id,r.levelUpOptions]))
  if(mode==='partial')for(const r of rows)delete r.levelUpOptions
  const notes=[],quotes=[]
  if(mode==='power'||mode==='changed')rows[2].power=1200
  if(mode==='multiple')Object.assign(wallet,{item_event_nyear_cur_lapnut:130,item_event_nyear_cur_laptoken:22})
  const state={[key]:rows,playerFactions:[{id:'lap',power:7000}]},writes=[],errors=[],messages=[],reads=[];
  const ctx={lapland:true,busy:false,growthBusy:false,requireLicense:()=>true,moduleMutationBusy:()=>false,render(){},panel:()=>null,
    growthArray:(k,s)=>s[k]||[],growthCartel:r=>r.faction_id,growthResource:k=>wallet[k],growthCheckpoint:async()=>{},
    session:()=>({key:'fixture',verify(){}}),account:'fixture',now:()=>1,eventStart:0,eventEnd:2,growthState:state,
    GROWTH_ACTION_SAFETY:10,need:b=>assert(b),growthDisplayName:String,window:{confirm:()=>true},growthLoadLive:async()=>state,
    growthRefreshEntity:async id=>{
      reads.push(id)
      const r=rows.find(r=>r.hamster_id===id)
      if(mode==='partial')r.levelUpOptions=previews.get(id)
      return r
    },growthCostSnapshot:()=>new Map(Object.entries(wallet)),growthApplyCostFallback(){},
    growthResponseHasResource:(d,id)=>d.reported&&!(id.endsWith('laptoken')&&mode==='missingTokens')&&
      !(id.endsWith('lapnut')&&mode==='missingNuts'),
    hkRunner:{state:{},running:true,note(text,type){assert.equal(this.state.lapPreview,null);notes.push([text.replace(/\s/g," "),type])},start(){},finish(msg){messages.push(msg)},fail(msg){errors.push(msg)},setStep(){if(this.state.lapPreview)quotes.push(this.state.lapPreview)}},
    growthFindNamed:(d,k)=>d[k][0],growthMergeMutation:()=>state,apiJson:async(url,verb,body,safe,retry,ms,reason,verify)=>{
      if(mode==='drain')wallet.item_event_nyear_cur_lapnut=0
      await verify();assert.equal(url,'/player/hamster/lvlUp');assert.equal(retry,0)
      writes.push([body.hamster_id,body.level_multiple])
      const r=rows.find(x=>x.hamster_id===body.hamster_id)
      r.level+=mode==='wrong'?1:10;r.levelUpOptions=[];r.nextLevelUp=null
      if(r.power)r.power+=70
      if(general)wallet.item_event_nyear_cur_laptoken-=mode==='changedTokens'?5:r.hamster_id==='B'?4:18
      wallet.item_event_nyear_cur_lapnut-=mode==='tokensOnly'?0:mode==='changed'?45:r.hamster_id==='B'?40:90
      return {[key]:[r],reported:mode!=='partial',...(mode==='faction'?{playerFactions:[{id:'lap',power:7111}]}:{})}
    }}
  const run=vm.runInNewContext(helpers+upgrade+'\nlapUpgrade',ctx)
  await run(general,percent)
  assert.equal(!!errors.length,['drain','wrong','changed','changedTokens'].includes(mode),errors.join())
  if(mode==='partial'){
    assert.deepEqual(reads,['A','B'])
    assert.equal(quotes[0].heading,'Расчёт +10')
    assert.equal(quotes[0].rows[0].label,'A · ур. 20 → 30')
    assert.match(quotes[0].actual,/Потрачено орехов 0/)
    assert.equal(quotes[0].rows[0].gain,'+90 силы')
    assert.equal(quotes[0].rows[0].cost,general?'Орехи 90 · Жетоны 18':'Орехи 90')
    assert.match(quotes[0].rows[0].rate.replace(/\s/g,' '),general?/5 силы \/ жетон/:/1 000 силы \/ 1 000 орехов/)
    assert.equal(quotes.at(-1).heading,'Выбрано для прокачки')
    assert.match(quotes.at(-1).rows.at(-1).label,/^B ·/)
  }
  if(mode==='multiple')assert.equal(quotes.length,1)
  if(mode==='small')assert.equal(quotes[0].rows[0].cost,'Цена +10 не подтверждена')
  if(mode==='small')assert.match(messages[0],/не вернула вариант/)
  if(mode==='foreign')assert.match(messages[0],/не подтверждены/)
  if(percent===39)assert.match(messages[0],/не хватает/)
  assert.deepEqual(writes,percent<40||['small','foreign','drain'].includes(mode)?[]:mode==='multiple'?[['B',10],['A',10]]:[['B',10]])
  assert.equal(notes.length,mode==='wrong'?0:writes.length)
  if(notes.length){
    const [text,type]=notes[0]
    assert.equal(type,'ok')
    assert.match(text,/B · ур. 54 → 64/)
    if(general){
      if(mode==='power')assert.match(text,/Сила 1 200 → 1 270 \(\+70\) · Орехи −40 · Жетоны −4 · 17,5 силы \/ жетон/)
      if(mode==='changedTokens')assert.match(text,/Жетоны −5 · ≈ 16 силы \/ жетон/)
      if(mode==='changed')assert.match(text,/Орехи −45 · Жетоны −4/)
      if(mode==='missingNuts')assert.match(text,/Орехи −40 по цене игры · Жетоны −4 ·/)
      if(mode==='missingTokens')assert.match(text,/Орехи −40 · Жетоны −4 по цене игры/)
      if(mode==='partial')assert.match(text,/Орехи −40 по цене игры · Жетоны −4 по цене игры/)
      if(mode==='tokensOnly')assert.match(text,/Орехи 0 · Жетоны −4/)
      if(mode==='multiple')assert.match(messages[0].replace(/\s/g,' '),/Сила ≈ \+170 · Потрачено орехов 130 · Жетонов 22 · ≈ 7,727 силы \/ жетон/)
      return
    }
    if(mode==='power')assert.match(text,/Сила 1 200 → 1 270 \(\+70\) · Орехи −40 · 1 750 силы/)
    if(mode==='changed')assert.match(text,/Орехи −45/)
    if(mode==='partial')assert.match(text,/Сила ≈ \+80 · Орехи −40 по цене игры · ≈ 2 000 силы/)
    if(mode==='faction')assert.match(text,/Сила картеля 7 000 → 7 111/)
    if(mode==='multiple')assert.match(messages[0].replace(/\s/g,' '),/Сила ≈ \+170 · Потрачено орехов 130 · ≈ 1 308 силы/)
  }
}
;(async()=>{
  for(const g of [false,true]){
    for(const mode of ['ok','small','drain','wrong','foreign','partial','power','changed','multiple','faction'])await test(g,100,mode)
    await test(g,39)
  }
  for(const mode of ['missingNuts','missingTokens','tokensOnly','changedTokens'])await test(true,100,mode)
  console.log('Lapland thresholds, score table, x10 efficiency, balances and receipt guards OK')
})().catch(err=>{console.error(err);process.exitCode=1})
