'use strict';
const fs=require('node:fs'),path=require('node:path'),pw=require('playwright'),assert=require('node:assert/strict');
const root=process.env.SITE||path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const engine=process.env.ENGINE||'chromium';
function graph(id,layers,expanded){
 const nodes=[],shortest=[],routes=[];
 for(let i=0;i<layers;i++){
   for(let j=0;j<2;j++){
     const n={id:2*i+j+1,kind:j,mode:['PIT','PIT_2'][j],entries:j?50:25,start_round:20,rounds:2};
     if(!expanded){n.depth=i;n.next=i+1===layers?[]:[2*i+3,2*i+4]}
     nodes.push(n);
   }
   shortest.push(2*i+1);
 }
 const count=2**layers;
 if(expanded){
  for(let i=0;i<count;i++)routes.push(shortest.map((v,k)=>v+((i>>k)&1)));
  routes.sort((a,b)=>a.reduce((s,n)=>s+(n%2?25:50),0)-b.reduce((s,n)=>s+(n%2?25:50),0));
 }else routes.push(shortest);
 return {nodes,operation:id+'_op',captured_at:1798167728,ends_at:1798545600,routes,
   ...(!expanded?{compact:true,depth:layers,route_count:count}:{})};
}
const row=(id,city,name,g)=>({id,city,name,graph:g,ranking_at:1798167728,income:null,top:[],gap:200,ours:0,ends_at:1798545600,fresh:true});
const source=row('a','Тест','Источник',graph('a',21,false));
const medium=row('city_name_moscow_05','Москва','Мануфактура «Красная нить»',graph('b',10,true));
const big=row('city_name_new_york_04','Нью-Йорк','Стальной узел',graph('c',21,false));
const pending=row('city_name_seoul_03','Сеул','Ворота ночного рынка',null);
const hunts=row('city_name_seoul_03','Сеул','Ворота ночного рынка',graph('d',10,true));
hunts.graph.nodes.forEach(n=>{if(n.id>18){n.kind=3;n.mode='PIT_GENERALS';n.start_round=1}});
const sample={schema_version:1,can_plan:true,team_players:[{key:'test',nickname:'Пример',district:'a',points:52500,
  finished:source.graph.routes[0],exact:true}],preset:[{key:'test',name:'Пример'}],districts:[source,medium,big,hunts,{...pending,id:"unavailable",name:"Без схемы"}]};
(async()=>{
 const browser=await pw[engine].launch(engine==='chromium'?{executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']}:{});try{
 for(const width of [375,1280]){
  const page=await browser.newPage({locale:'ru-RU',serviceWorkers:'block',viewport:{width,height:870}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e.message).slice(0,125)));
  page.setDefaultTimeout(7500);
  await page.route('**/*',r=>r.abort());
  const view=read('cabinet/index.html');
  const start=view.indexOf('<section class="cab-panel" data-cab-panel="districts"'),end=view.indexOf('<section class="cab-panel" data-cab-panel="site-stats"',start);
  assert.ok(start>0&&end>start);
  const html=view.slice(start,end).replace('data-cab-panel="districts" hidden','data-cab-panel="districts"').replace(/data-dc-panel="strategy" hidden/,'data-dc-panel="strategy"');
  await page.setContent('<style>body{margin:0}*{box-sizing:border-box}</style>'+html);
  await page.addStyleTag({content:read('cabinet/districts.css')});
  await page.addScriptTag({content:read('assets/district-freshness.js')});
  await page.addScriptTag({content:read('cabinet/district-strategy.js')});
  await page.evaluate(data=>{
    document.querySelectorAll('#dc-strategy-list, [data-dc-panel=strategy], [data-cab-panel=districts]').forEach(x=>{x.hidden=false});
    window.calls=0;
    hkDistrictStrategy.select(true,async()=>{window.calls++;return data});
  },sample);
  await page.waitForFunction(()=>document.querySelectorAll('#dc-strategy-list article').length===5);
  for(const [target,total,gain] of [[medium,1024,25000],[big,2097152,52500],[hunts,1024,22500]]){
   const card=page.locator('#dc-strategy-list article').filter({hasText:target.name});
   assert.equal((await card.locator('.dc-route-count').textContent()).replace(/\s/g,''),'Веток'+total);
   await card.locator('[data-district-branch]').click();
   const select=card.locator('.dc-strategy-branch-control select');
   const points=async()=>(await card.locator('.dc-strategy-team li strong').first().textContent()).replace(/\s/g,'');
   const buttons=card.locator('.dc-route-pages button'),index=card.locator('.dc-route-pages input');
   assert.equal(await select.locator('option').count(),41);
   assert.equal(await points(),'Пример·≈'+gain);
   if(target===hunts) {
     assert.match(await card.locator('.dc-route-entries').textContent(),/Охота на крыс ×25/);
     assert.match(await select.locator('option').nth(1).textContent(),/Крысы 25/);
     assert.equal(await card.locator('.dc-strategy-steps li').last().textContent(),'Узел 19 · Охота на крыс ×25');
   }
   assert.equal(await buttons.first().isDisabled(),true);
   await buttons.last().click();
   assert.equal(await index.inputValue(),'2');
   assert.equal(await select.inputValue(),'auto');
   await select.selectOption('45');
   assert.equal(await index.inputValue(),'2');
   const selectedScore=await points();
   await buttons.first().click();
   assert.equal(await select.inputValue(),'45');
   assert.equal(await points(),selectedScore);
   await index.fill(String(Math.ceil(total/40)));await index.press('Enter');
   assert.equal(await buttons.last().isDisabled(),true);
   await select.selectOption(String(total-1));
   assert.equal(await points(),'Пример·≈0');
   assert.equal(await card.locator('.dc-strategy-steps li').count(),target.graph.nodes.length/2);
   assert.ok(await card.locator('.dc-strategy-branch-control').evaluate(x=>x.scrollWidth<=x.clientWidth+3));
   await select.selectOption('auto');
   assert.equal(await points(),'Пример·≈'+gain);
   assert.equal(await index.inputValue(),'1');
  }
  await page.locator('[data-district-branch="unavailable"]').click();
  assert.match(await page.locator('.dc-strategy-branch').innerText(),/Ожидаем ветки/);
  assert.deepEqual(errors,[]);
  assert.equal(await page.evaluate(()=>window.calls),1);
  console.log('PASS',engine,width,'1024 and 2097152 branches, first/last page, keep selection, exact team forecast, separate Rat Hunt, auto, unknown, single request');
  await page.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
