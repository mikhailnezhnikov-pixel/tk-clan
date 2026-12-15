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
