import assert from 'node:assert/strict';
import { sanitizeLogsLocally } from '../src/utils/sanitizer.js';
import { INCIDENT_PRESETS } from '../src/data/presets.js';

// 1. Test empty input
const emptyRes = sanitizeLogsLocally('   ');
assert.equal(emptyRes.totalRedacted, 0);
assert.equal(emptyRes.sanitizedText, '');

// 2. Test all 3 presets redact their embedded secrets & private IPs
for (const preset of INCIDENT_PRESETS) {
  const res = sanitizeLogsLocally(preset.content);
  assert.ok(res.totalRedacted > 0, `Expected redactions in preset ${preset.id}`);
}

// 3. Verify specific secret removal on AWS/DB preset
const awsRes = sanitizeLogsLocally(INCIDENT_PRESETS[0].content);
assert.ok(!awsRes.sanitizedText.includes('AKIAIOSFODNN7EXAMPLE'), 'AWS access key leaked');
assert.ok(!awsRes.sanitizedText.includes('P@ssw0rdProd99!'), 'DB password leaked');
assert.ok(!awsRes.sanitizedText.includes('10.42.8.19'), 'Private IP leaked');
assert.ok(!awsRes.sanitizedText.includes('signature123'), 'Bearer token leaked');

// 4. Verify Cisco OSPF secret & IPs redacted
const ciscoRes = sanitizeLogsLocally(INCIDENT_PRESETS[2].content);
assert.ok(!ciscoRes.sanitizedText.includes('NetOpsKey2026!'), 'OSPF key leaked');
assert.ok(!ciscoRes.sanitizedText.includes('172.16.4.1'), 'Private router IP leaked');

console.log('Sanitizer self-check passed across all presets and edge cases.');
