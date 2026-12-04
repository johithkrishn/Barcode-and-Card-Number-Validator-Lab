const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const root = path.join(__dirname, '..');

test('index.html is self-contained (no external js/css files to fail loading)', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(!/<script[^>]+src=/.test(html), 'no external <script src>');
  assert.ok(!/href="css\//.test(html), 'no external stylesheet');
  assert.ok(html.includes('window.CheckDigit') || html.includes('root.CheckDigit'), 'engine inlined');
  assert.ok(html.includes("selectScheme(state.scheme.id)"), 'app inlined');
});

test('CLI computes, verifies and simulates', () => {
  const run = (...a) => execFileSync('node', [path.join(root, 'cli.js'), ...a], { encoding: 'utf8' });
  assert.match(run('compute', 'luhn', '453914880343646'), /CHECK DIGIT: 7/);
  assert.match(run('verify', 'ean13', '4006381333931'), /VALID/);
  assert.match(run('test', 'luhn', '4539148803436467'), /Jump swap\s+12\s+0\s+12/);
  assert.match(run('report', '10'), /Damm/);
});
