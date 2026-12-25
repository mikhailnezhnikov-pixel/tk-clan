'use strict';
// Run with Playwright and Chromium. All data and API responses stay in this fixture.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const html=fs.readFileSync(process.argv[2]||require('node:path').join(__dirname,'../cabinet/index.html'),'utf8');
const panel=html.split('<section class="cab-panel" data-cab-panel="clan-shop" hidden>')[1].split('</article>')[0];
const code=html.split('<script>')[1].split('</script>')[0];
const part=(a,b)=>code.slice(code.indexOf(a),code.indexOf(b,code.indexOf(a)+1));
const fixture=part('  const $=','  const HK_GAME_CITY_KEYS')+part('  function setMessage(','  let announcementsData=')+
  part('  function clanShopOptionList(', '  let clanShopReportText=');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'});
  try{
    const p=await browser.newPage({viewport:{width:1024,height:740}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route('**/*',r=>r.abort());
    await p.setContent(html.match(/<style[^>]*>[\s\S]*?<\/style>/g).join('')+'<body>'+panel+'</article>');
    await p.addStyleTag({path:require('node:path').join(__dirname,'../assets/public.css')});
    await p.addScriptTag({content:fixture});
    assert.deepEqual(errors,[]);
    const stats=await p.evaluate(()=>{
      const participants=Array.from({length:49},(_,i)=>({player_id:String(i+1),player_key:'p'+i,
        nickname:'Игрок '+(i+1),idol_orbs:0,splus_businesses:0}));
      const week=clanShopCurrentWeekStart();
      const server={can_manage:true,topic_configured:true,window:{week_start:week},participants,
        limits:{idol_orbs:14,splus_businesses:30},totals:{idol_orbs:0,splus_businesses:0}};
      window.server=server;
      window.calls=[];
      window.request=async(path,options)=>{
        if(path==='/clan-shop')return structuredClone(server);
        if(path!=='/clan-shop/set')throw Error('unexpected path');
        const body=JSON.parse(options.body);
        calls.push(body);
        await new Promise(resolve=>window.reply=resolve);
        window.reply=null;
        if(window.failNext){window.failNext=false;throw Object.assign(Error(),{code:'clan_shop_business_limit'})}
        Object.assign(participants.find(r=>r.player_key===body.player_key),body);
        return structuredClone(server);
      };
      clanShopData=structuredClone(server);
      clanShopHistoryLoaded=true;
      for(let i=0;i<8;i++){
        const week_start=new Date(Date.parse(week)-i*604800000).toISOString().slice(0,10);
        for(const row of participants){
          clanShopHistory.push({nickname:row.nickname,identity_source:'purchase_history_nickname',
            week_start,idol_orbs:1,splus_businesses:1});
        }
      }
      clanShopHistory.push({week_start:week,player_id:'1',idol_orbs:2,splus_businesses:1});
      const t=performance.now();
      renderClanShop();
      return {ms:performance.now()-t,rows:document.querySelectorAll('#clanshop-body tr').length};
    });
    console.log('Initial render',stats);
    assert.equal(stats.rows,49);
    const input=(key,field)=>p.locator('[data-player-key="'+key+'"][data-clanshop-field="'+field+'"]');
    const count=id=>p.locator('#clanshop-booked-'+id).textContent();
    const respond=async()=>{await p.waitForFunction(()=>!!window.reply);await p.evaluate(()=>reply())};
    const idle=()=>p.waitForFunction(()=>!clanShopEdits.length&&!clanShopWriting);
    const a=input('p0','idol_orbs'), b=input('p0','splus_businesses');
    const choices=el=>el.locator('option').evaluateAll(options=>options.map(o=>o.value));
    const own=p.locator('#clanshop-my-businesses');
    assert.deepEqual(await choices(own),['0','1','2']);
    assert.deepEqual(await choices(b),['0','1','2']);
    assert.deepEqual(await choices(a),['0','1','2','3']);
    assert.match(await a.locator('..').textContent(),/Всего куплено: 9/);
    const elapsed=await a.evaluate(el=>{
      el.value='3';
      const start=performance.now();
      el.dispatchEvent(new Event('change',{bubbles:true}));
      return performance.now()-start;
    });
    console.log('Edit time (ms)',elapsed);
    assert.equal(await count('idols'),'3 / 14');
    assert.equal(await a.isEnabled(),true);
    assert.match(await a.locator('..').textContent(),/Осталось подтвердить: 1/);
    await p.waitForFunction(()=>!!window.reply);
    await b.selectOption('1');
    await b.selectOption('2');
    assert.equal(await count('businesses'),'2 / 30');
    assert.equal(await p.locator('#clanshop-publish').isDisabled(),true);
    await input('p1','idol_orbs').selectOption('1');
    await p.fill('#clanshop-search','Игрок 1');
    assert.equal(await count('idols'),'4 / 14');
    assert.equal(await b.inputValue(),'2');
    await b.evaluate(el=>window.edited=el);
    await respond();
    await respond();
    await respond();
    await idle();
    assert.equal(await b.evaluate(el=>el===window.edited),true);
    assert.deepEqual(await p.evaluate(()=>calls),[
      {player_key:'p0',idol_orbs:3,splus_businesses:0},
      {player_key:'p0',idol_orbs:3,splus_businesses:2},
      {player_key:'p1',idol_orbs:1,splus_businesses:0}
    ]);
    assert.equal(await p.locator('#clanshop-publish').isEnabled(),true);
    await p.evaluate(()=>window.failNext=true);
    await b.selectOption('1');
    await respond();
    await idle();
    assert.equal(await b.inputValue(),'2');
    assert.equal(await count('businesses'),'2 / 30');
    assert.match(await p.locator('#clanshop-save-state').textContent(),/не сохранено/);
    // Neither a stale page nor an injected option can queue a third lot.
    const injectThird=el=>el.evaluate(select=>{
      select.add(new Option('3','3'));
      select.value='3';
      select.dispatchEvent(new Event('change',{bubbles:true}));
    });
    await injectThird(b);
    assert.equal(await b.inputValue(),'2');
    assert.equal(await p.evaluate(()=>clanShopEdits.length),0);
    await p.evaluate(()=>{
      clanShopData.my_player_id='1';
      clanShopData.requests_open=true;
      clanShopData.participants[0].request_splus_businesses=2;
      clanShopData.participants[0].original_request_splus_businesses=3;
      clanShopData.nickname_requests_supported=true;
      clanShopData.nickname_requests=[{player_key:'claim:one',nickname:'Игрок 1',
        request_splus_businesses:2,original_request_splus_businesses:3,unverified:true}];
      renderClanShop();
    });
    assert.equal(await own.inputValue(),'2');
    assert.match(await p.locator('#clanshop-my-request-status').textContent(),/запросили 3/);
    assert.match(await p.locator('#clanshop-requests-body').textContent(),/Было 3, по лимиту 2/);
    await injectThird(own);
    assert.equal(await own.inputValue(),'2');
    assert.deepEqual(await choices(own),['0','1','2']);
    await p.evaluate(()=>{
      clanShopData.my_player_id='';
      clanShopData.my_nickname_request={player_key:'p1',quantity:2,original_quantity:3};
      renderClanShop();
    });
    assert.equal(await own.inputValue(),'2');
    assert.deepEqual(await choices(own),['0','1','2']);
    assert.match(await p.locator('#clanshop-my-request-status').textContent(),/запросили 3/);
    await p.fill('#clanshop-search','');
    await p.evaluate(()=>{
      for(const row of clanShopData.participants.slice(2,7))row.idol_orbs=2;
      renderClanShop();
    });
    await input('p1','idol_orbs').selectOption('2');
    assert.equal(await count('idols'),'14 / 14');
    assert.equal(await input('p1','idol_orbs').inputValue(),'1');
    assert.equal(await p.evaluate(()=>clanShopEdits.length),0);
    for(const width of [1024,390]){
      await p.setViewportSize({width,height:800});
      const delta=await p.evaluate(()=>{
        const wrap=document.querySelector('#clanshop-final-list .clanshop-table-wrap');
        wrap.scrollIntoView();
        wrap.scrollTop=1800;
        wrap.scrollLeft=wrap.scrollWidth;
        const header=document.querySelector('#clanshop-booked-businesses').getBoundingClientRect();
        return header.top-wrap.getBoundingClientRect().top;
      });
      assert(delta>0&&delta<40);
      assert(await p.locator('#clanshop-final-list .clanshop-table-wrap').evaluate(el=>el.clientWidth>=el.scrollWidth-1));
      if(process.env.SHOP_SHOTS)await p.locator('#clanshop-final-list .clanshop-table-wrap').screenshot({path:process.env.SHOP_SHOTS+width+'.png'});
    }
    assert.deepEqual(errors,[]);
    console.log('Shop counters, pending edits, limits, recovery, history and sticky headers OK');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
