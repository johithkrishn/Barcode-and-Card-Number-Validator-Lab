const test = require('node:test');
const assert = require('node:assert');
const C = require('../js/checkdigit.js');

test('known real-world numbers validate', () => {
  assert.ok(C.isValid('luhn', '79927398713'));
  assert.ok(C.isValid('luhn', '4111 1111 1111 1111'));
  assert.ok(C.isValid('ean13', '4006381333931'));
  assert.ok(C.isValid('upca', '036000291452'));
  assert.ok(C.isValid('isbn10', '0306406152'));
  assert.ok(C.isValid('isbn10', '080442957X'));
  assert.ok(C.isValid('isbn13', '978-0-306-40615-7'));
  assert.ok(C.isValid('verhoeff', '2363'));
  assert.ok(C.isValid('damm', '5724'));
  assert.ok(!C.isValid('luhn', '79927398710'));
});

test('every sample is valid', () => {
  for (const s of C.SCHEMES) assert.ok(C.isValid(s, s.sample), s.id);
});

test('generated numbers are valid and correct length', () => {
  const rng = C.mulberry32(1);
  for (const s of C.SCHEMES) for (let i = 0; i < 50; i++) {
    const n = C.generate(s, rng);
    assert.ok(C.isValid(s, n), `${s.id} ${n}`);
    assert.strictEqual(n.length, s.length || s.defaultLength);
  }
});

test('textbook detection properties hold', () => {
  const rep = Object.fromEntries(C.rangeReport(30).map((r) => [r.scheme, r.rates]));
  for (const id of Object.keys(rep)) assert.strictEqual(rep[id].single.rate, 1, `${id} single`);
  for (const id of ['isbn10', 'verhoeff', 'damm']) assert.strictEqual(rep[id].adjacent.rate, 1, `${id} adjacent`);
  assert.strictEqual(rep.isbn10.jump.rate, 1);
  assert.strictEqual(rep.ean13.jump.rate, 0, 'EAN never catches jump swaps');
  assert.ok(rep.luhn.adjacent.rate < 1 && rep.luhn.adjacent.rate > 0.9);
});

test('Luhn misses exactly the 09/90 swap', () => {
  const r = C.simulate('luhn', '4539148803436467');
  const miss = r.types.find((t) => t.id === 'adjacent').missedList;
  for (const m of miss) {
    const pair = [m.value[m.pos[0]], m.value[m.pos[1]]].sort().join('');
    assert.strictEqual(pair, '09');
  }
});

test('inspect reports problems and expected digit', () => {
  assert.deepStrictEqual(C.inspect('ean13', '400638133393').problems.length, 1);
  const r = C.inspect('ean13', '4006381333932');
  assert.strictEqual(r.valid, false);
  assert.strictEqual(r.expected, '1');
});
