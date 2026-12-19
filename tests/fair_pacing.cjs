'use strict';
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const script = fs.readFileSync(require('node:path').join(__dirname, '../baseline/topking/HamsterKingMobile.current.user.js'), 'utf8');
function block(start, end) {
  const i = script.indexOf(start), j = script.indexOf(end, i + 1);
  assert(i >= 0 && j > i, start);
  return script.slice(i, j);
}

let now = 10000000;
const store = new Map(), key = 'hk-fair-pace:game';
const c = vm.createContext({
  Date: {now: () => now}, apiBase: 'game', hkFullyClosed: false,
  gameApiRateLimitUntil: 0, gameApiSlowUntil: 0, GAME_API_429_SLOW_WINDOW_MS: 30000,
  hkNormalizedApiPath: p => p, either: ru => ru, setHealth() {}, recordDiagnostic() {},
  gameRetryDelay: async ms => { now += ms; },
  localStorage: {getItem: k => store.get(k), setItem: (k,v) => store.set(k,v)}
});
vm.runInContext(
  block('function gameApiCooldownRemainingMs(', 'function gameApiFastLaneGap(') +
  block('async function gameApiFairSlot(', 'const hkRequestSources='), c);
const policy = () => c.gameApiFairPolicy(c.gameApiFairRead(key), now);

(async () => {
  // A v357 penalty five minutes ago must not keep imposing six seconds per spin.
  store.set(key, JSON.stringify({slowUntil: now + 1500000, penalty: 1}));
  assert.equal(policy().gapMs, 1000);
  now += 1800000;
  const start = now;
  for (let i = 0; i < 125; i++) {
    await c.gameApiFairSlot();
    assert.equal(now, start + i * 1000);
    now += 140; // game response
  }
  now += 1300;
  const ready = now;
  await c.gameApiFairSlot();
  assert.equal(now, ready); // no extra second after a slow response

  const limit = seconds => c.gameApiRateLimitError('/fair/reroll', {headers: {get: () => String(seconds)}});
  limit(1);
  await assert.rejects(c.gameApiFairSlot(), {httpStatus: 429, retryAfterMs: 30000});
  now += 30000;
  assert.equal(policy().gapMs, 2000);
  now += 30000;
  assert.equal(policy().gapMs, 1000);
  limit(185);
  assert.equal(policy().gapMs, 4000);
  now += 184999;
  await assert.rejects(c.gameApiFairSlot(), {httpStatus: 429, retryAfterMs: 1});
  now++;
  await c.gameApiFairSlot();
  assert.equal(policy().gapMs, 1000);
  console.log('Fair pacing, recovery and Retry-After checks passed');
})().catch(err => {console.error(err); process.exitCode = 1;});
