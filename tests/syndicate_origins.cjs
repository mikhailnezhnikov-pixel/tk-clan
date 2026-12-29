'use strict';
// Run with Node and Playwright. Every network response is synthetic.
const assert = require('node:assert/strict');
const path = require('node:path');
const engine = process.env.ENGINE || 'chromium';
const source = path.join(__dirname, '../baseline/topking/HamsterKingMobile.current.user.js');
const game = 'https://app.hamsterking.games';
const primary = 'https://hk-game-api.hwgame.cloud';
const regional = 'https://hk-ru-game-api.hwgame.cloud';
const cors = {
  'Access-Control-Allow-Origin': game,
  'Access-Control-Allow-Headers': 'authorization,content-type',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
};
const bonus = k => ({id:'business_tier3_unit_' + k, tier:1, percent:50, quantity:100});
const card = {id:'sample-card', item_id:'item_bsn_tier3_ss', config:{
  is_in_inventory:true, is_blocked:false, reconfigure_count:0,
  bonuses:[bonus('perhour_curbuild'),bonus('perhour_curnut')]
}};
const profile = {
  type:'success', player:{id:'17',nickname:'Fixture'}, inventory:{items:[]},
  currencies:[], items:[], generated_items:[card,{...card,id:'equipped',config:{...card.config,is_in_inventory:false}}]
};

async function check(browser, origin, allowed, width) {
  const page = await browser.newPage({locale:'ru-RU',serviceWorkers:'block',viewport:{width,height:890}});
  page.setDefaultTimeout(9500);
  const errors = [], actions = [], reads = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const req = route.request(), url = new URL(req.url());
    const ok = json => route.fulfill({headers:cors, json});
    if (req.isNavigationRequest() && url.origin === game)
      return route.fulfill({contentType:'text/html',body:'<!DOCTYPE html><body></body>'});
    if (req.method() === 'OPTIONS') return route.fulfill({headers:cors,status:204});
    if (url.pathname === '/player/me') {
      reads.push(url.origin);
      return ok(profile);
    }
    if (url.pathname === '/api/v1/check') return ok({allowed:true,token:'fixture'});
    if (url.pathname === '/api/v1/business-rerolls/stats') return route.abort();
    if (url.pathname.startsWith('/player/business/') || url.pathname === '/business/values/generated')
      actions.push(url.pathname);
    return ok({ok:true,type:'success',wait:600});
  });
  await page.goto(game + '/app_2208.html');
  await page.evaluate(() => localStorage.setItem('hk_mobile_v1', JSON.stringify({
    navGroup:'business',navModule:'syndicates',syndicateSubtab:'rerolls'
  })));
  await page.addScriptTag({path:source});
  await page.waitForFunction(() => !window.fetch.toString().includes('[native code]'));
  await page.evaluate(async url => {
    await (await fetch(url + '/player/me',{headers:{Authorization:'Bearer fixture.eyJleHAiOjQxMDI0NDQ4MDB9.test'}})).json();
  }, origin);
  await page.waitForFunction(() => typeof window.__HK_MOBILE_RUNTIME__?.open === 'function');
  await page.evaluate(() => window.__HK_MOBILE_RUNTIME__.open());
  const tab = id => page.locator('[data-syn-tab="' + id + '"]').click();
  const roll = page.locator('#hk-syn-roll');
  const field = roll.locator('[data-syn-field="card"]');
  await roll.locator(allowed ? '.syn-head' : '.syn-note.warn').waitFor();
  if (allowed) {
    assert.equal(await field.inputValue(), card.id);
    assert.equal(await field.locator('option').count(), 2);
    assert.equal(await roll.locator('[data-syn="slot"]').count(), 2);
    await roll.locator('[data-syn="slot"][data-v="1"]').click();
  } else {
    assert.match(await roll.innerText(), /не распознал сервер игры/);
    assert.equal(await roll.locator('button,select,input').count(), 0);
  }
  // Even a failed statistics refresh cannot erase the bundled catalog or the chosen slot.
  await tab('catalog');
  const book = page.locator('#hk-roll-stats');
  await book.locator('.od-line').first().waitFor();
  await book.locator('[data-od-view="ranks"]').click();
  await book.locator('[data-rank-tier]').first().waitFor();
  await tab('rerolls');
  if (allowed) {
    assert.equal(await field.inputValue(), card.id);
    assert.equal(await roll.locator('[data-syn="slot"][data-v="1"]').getAttribute('aria-pressed'),'true');
  } else assert.equal(await roll.locator('button,select,input').count(), 0);
  assert.deepEqual(reads,[origin]);
  assert.deepEqual(actions,[]);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS', engine, origin, allowed ? 'cards and tabs' : 'read-only catalog');
}

(async () => {
  const browser = await require('playwright')[engine].launch(engine === 'chromium'
    ? {executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium'} : {});
  try {
    await check(browser,regional,true,1053);
    await check(browser,primary,true,390);
    await check(browser,'https://cdn-ru-prod-static-api.hwgame.cloud',false,390);
    await check(browser,regional + '.invalid',false,390);
    await check(browser,regional + ':8443',false,390);
  } finally { await browser.close(); }
})().catch(err => {console.error(err); process.exitCode = 1;});
