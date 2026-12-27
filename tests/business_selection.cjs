'use strict';
// Run with node tests/business_selection.cjs or ENGINE=firefox node tests/business_selection.cjs.
// All HTTP requests, including profile refreshes, stay inside the fixture.
const path = require('node:path');
const assert = require('node:assert/strict');
const engine = process.env.ENGINE || 'chromium';
const { [engine]: browserType } = require('playwright');
const source = path.join(__dirname, '../baseline/topking/HamsterKingMobile.current.user.js');
const game = 'https://app.hamsterking.games';
const api = 'https://hk-game-api.hwgame.cloud';
const headers = {'Access-Control-Allow-Origin': game, 'Access-Control-Allow-Headers': 'authorization,content-type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'};
const item = n => 'item_bsn_r1t2_demo_' + String(n).padStart(2, '0');
const paint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
const read = page => page.evaluate(async url => {
  await (await fetch(url + '/player/me', {headers: {Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json();
}, api);

async function run(browser, width) {
  const page = await browser.newPage({locale:'ru-RU', viewport:{width, height:880}, hasTouch:width<600, serviceWorkers:'block'});
  const profile = {
    type:'success', player:{id:123,nickname:'Fixture'}, inventory:{items:[]}, currencies:[],
    items:Array.from({length:48}, (_,i) => ({item_id:item(i), quantity:10})),
    business_building:[{id:'house',num_slots:12,active_business:Array.from({length:11}, (_,slot) => ({
      slot, business_id: slot === 0 ? 'item_bsn_r1t3_protected' : item(slot), status:'ACTIVE'
    }))}]
  };
  const errors = [];
  let reads = 0;
  page.on('pageerror', e => errors.push(e.message));
  page.setDefaultTimeout(9000);
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    const ok = json => route.fulfill({headers,json});
    if (url.origin === game && req.isNavigationRequest())
      return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width, initial-scale=1"><body></body>'});
    if (req.method() === 'OPTIONS') return route.fulfill({headers,status:204});
    if (url.pathname === '/player/me') { reads++; return ok(profile); }
    if (url.pathname === '/api/v1/check') return ok({allowed:true,token:'fixture'});
    if (url.origin === api && req.method() === 'POST' && url.pathname.startsWith('/player/business/')) errors.push(url.pathname);
    if (req.resourceType() === 'image') return route.abort();
    return ok({ok:true,type:'success',items:[],wait:600});
  });
  await page.goto(game + '/app.html');
  await page.addScriptTag({path:source});
  await page.waitForFunction(() => !window.fetch.toString().includes('[native code]'));
  await read(page);
  await page.locator('#hk-panel').evaluate(panel => panel.classList.add('open'));
  const ready = page.waitForResponse(r => new URL(r.url()).pathname === '/player/me' && r.request().method() === 'POST');
  await page.locator('[data-group=business]').first().click();
  await ready;
  await page.locator('#hk-select-remove').click();
  const stock = page.locator('#hk-business-lists select[data-stock]');
  assert.equal(await page.locator('#hk-business-lists input:checked').count(), 10);
  const target = stock.nth(32), following = stock.nth(33);
  const scroll = () => page.locator('#hk-panel').evaluate(panel => panel.scrollTop);
  await target.evaluate(el => {
    el.scrollIntoView({block:'center',behavior:'instant'});
    el.focus({preventScroll:true});
    window.originalSelect = el;
  });
  await paint(page);
  const start = await scroll(), count = reads;
  assert(start > 1000);
  await target.selectOption('6');
  await paint(page);
  assert.equal(await target.inputValue(),'6');
  assert.equal(await following.locator('option').count(), 5);
  assert.equal(await scroll(),start);
  assert(await target.evaluate(el => el === window.originalSelect && el === document.activeElement));
  assert.equal(reads,count);
  await page.keyboard.press('Tab');
  await paint(page);
  assert(await following.evaluate(el => el === document.activeElement));
  assert.equal(await scroll(),start);
  await following.selectOption('4');
  assert.equal(await stock.nth(34).locator('option').count(),1);
  assert.equal(await page.locator('#hk-business-run').count(),1);
  await page.locator('#hk-business-lists input:checked').first().uncheck();
  assert.equal(await following.inputValue(),'3');
  profile.items[32].quantity = 2;
  await read(page);
  await page.waitForFunction(() => window.originalSelect.value === '2');
  assert(await target.evaluate(el => el === window.originalSelect));
  assert.deepEqual(errors,[]);
  console.log('PASS',engine,width,'select all, six copies, Tab, stock limits and refresh');
  await page.close();
}

(async () => {
  const browser = await browserType.launch(engine === 'chromium' ? {executablePath:'/usr/bin/chromium', args:['--no-sandbox']} : {});
  try { for (const width of [1200,390]) await run(browser,width); }
  finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
