const assert = require('node:assert/strict');
global.window = {};
require('../assets/district-freshness.js');
const delay = window.tkDistrictRefreshDelay;
for (const date of ['2026-12-15', '2026-12-22']) {
  const cutoff = Date.parse(date + 'T21:00:00+09:00');
  assert.equal(delay(cutoff - 3600000), 45 * 60000);
  assert.equal(delay(cutoff - 900001), 1);
  for (let minute = 15; minute > 0; minute--) {
    assert.equal(delay(cutoff - minute * 60000), 60000);
    assert.equal(delay(cutoff - minute * 60000 + 43123), 16877);
  }
  assert.equal(delay(cutoff), 3600000);
  assert.equal(delay(cutoff + 12345), 3587655);
  assert.equal(delay(cutoff + 86400000 - 850000), 850000);
  assert.equal(delay(cutoff - 86400000 - 1050000), 1050000);
}
const gap = window.tkCloseDistrictGap;
const top = (a,b) => [{rank:2,points:b},{rank:3,points:1},{rank:1,points:a}];
assert.equal(gap(top(5000001,2000002)),2999999);
assert.equal(gap(top(5000001,2000001)),null);
assert.equal(gap(top(5000001,2000000)),null);
assert.equal(gap(top(100,100)),0);
assert.equal(gap(top(0,0)),0);
assert.equal(gap(top(900,null)),null);
assert.equal(gap([{rank:1,points:50000}]),null);
assert.equal(gap([]),null);

const districts = [
  {city:'А',name:'А',ranking:[]}, {city:'Б',name:'Б',top:top(8100000,1)},
  {city:'В',name:'В',ranking:top(5,5)}, {city:'Г',name:'Г',ranking:top(3000001,1)},
  {city:'Д',name:'Д',ranking:top(7,5)}
];
assert.deepEqual(districts.sort(window.tkCompareDistrictGaps).map(d=>d.city), ['В','Д','Г','Б','А']);
