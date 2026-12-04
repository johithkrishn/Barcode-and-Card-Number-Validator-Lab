#!/usr/bin/env node
/*
 * Check Digit Lab — command line version (no browser needed).
 *
 *   node cli.js list                       show the algorithms
 *   node cli.js compute <algo> <digits>    calculate the check digit
 *   node cli.js verify  <algo> <number>    is this full number valid?
 *   node cli.js test    <algo> <number>    simulate typing mistakes + report
 *   node cli.js report  [count]            compare every algorithm
 *   node cli.js demo                       run everything with sample numbers
 */
'use strict';
const C = require('./js/checkdigit.js');

const pct = (r) => (r == null ? '  n/a ' : (r * 100).toFixed(1).padStart(5) + '%');
const line = (ch = '─', n = 72) => console.log(ch.repeat(n));
const fail = (msg) => { console.error('Error: ' + msg); process.exitCode = 1; };

function scheme(id) {
  const s = C.getScheme(String(id || '').toLowerCase());
  if (!s) fail(`unknown algorithm "${id}". Use one of: ${C.SCHEMES.map((x) => x.id).join(', ')}`);
  return s;
}

function list() {
  console.log('\nALGORITHMS');
  line();
  for (const s of C.SCHEMES) {
    console.log(`${s.id.padEnd(9)} ${s.full.padEnd(20)} ${(s.length ? s.length + ' digits' : 'any length').padEnd(11)} ${s.usedIn}`);
    console.log(`${''.padEnd(9)} sample: ${s.sample}`);
  }
  console.log('');
}

function compute(id, digits) {
  const s = scheme(id); if (!s) return;
  const p = C.clean(digits);
  const problems = C.payloadProblems(s, p);
  if (problems.length) return fail(problems.join('; '));
  const ex = s.explain(p);
  console.log(`\n${s.full.toUpperCase()} — calculate check digit for ${p}`);
  line();
  console.log(ex.columns.map((c) => String(c).padEnd(16)).join(''));
  ex.rows.forEach((r) => console.log(r.map((c) => String(c).padEnd(16)).join('')));
  line();
  ex.steps.forEach((t) => console.log('  ' + t));
  console.log(`\n  CHECK DIGIT: ${ex.check}`);
  console.log(`  FULL NUMBER: ${p}${ex.check}\n`);
}

function verify(id, number) {
  const s = scheme(id); if (!s) return;
  const r = C.inspect(s, number);
  if (r.problems.length) return fail(r.problems.join('; '));
  if (r.valid) console.log(`\nVALID   ${r.value}  (check digit ${r.expected} matches)\n`);
  else {
    console.log(`\nINVALID ${r.value}  (last digit is ${r.given}, but it should be ${r.expected})\n`);
    process.exitCode = 2;
  }
}

function test(id, number, opts = {}) {
  const s = scheme(id); if (!s) return;
  const r = C.inspect(s, number);
  if (r.problems.length) return fail(r.problems.join('; '));
  if (!r.valid) return fail(`${r.value} is not valid (check digit should be ${r.expected}). Use a valid number, e.g. ${r.value.slice(0, -1)}${r.expected}`);
  const sim = C.simulate(s, r.value);
  console.log(`\n${s.full.toUpperCase()} — typing-mistake simulation on ${sim.number}`);
  line();
  console.log('MISTAKE TYPE'.padEnd(22) + 'TESTED'.padStart(8) + 'CAUGHT'.padStart(8) + 'MISSED'.padStart(8) + '   RATE   RESULT');
  line();
  for (const t of sim.types) {
    const verdict = t.rate == null ? 'not possible here' : t.rate === 1 ? 'all caught' : `${t.missed} slipped through`;
    console.log(t.name.padEnd(22) + String(t.total).padStart(8) + String(t.caught).padStart(8) + String(t.missed).padStart(8) + '  ' + pct(t.rate) + '  ' + verdict);
  }
  line();
  console.log('TOTAL'.padEnd(22) + String(sim.total).padStart(8) + String(sim.caught).padStart(8) + String(sim.missed).padStart(8) + '  ' + pct(sim.rate));

  const limit = opts.limit == null ? 8 : opts.limit;
  const missed = sim.types.filter((t) => t.id !== 'double' && t.missed);
  if (missed.length) {
    console.log('\nMISTAKES THAT WENT UNNOTICED (still pass the check):');
    for (const t of missed) {
      console.log(`  ${t.name}:`);
      t.missedList.slice(0, limit).forEach((m) => console.log(`    ${sim.number} -> ${m.value}   (${m.label})`));
      if (t.missedList.length > limit) console.log(`    …and ${t.missedList.length - limit} more`);
    }
  } else {
    console.log('\nEvery single typo, swap, twin and phonetic mistake was caught.');
  }
  const dbl = sim.types.find((t) => t.id === 'double');
  console.log(`Two random typos: ${dbl.missed} of ${dbl.total} slipped through (about 1 in 10 is expected for any one-digit check).\n`);
}

function report(count = 50) {
  const n = Math.max(1, Math.min(500, parseInt(count, 10) || 50));
  const rep = C.rangeReport(n);
  console.log(`\nDETECTION RATE BY MISTAKE TYPE — ${n} random valid numbers per algorithm`);
  line('─', 90);
  console.log('ALGORITHM'.padEnd(11) + C.ERROR_TYPES.map((t) => t.name.slice(0, 12).padStart(13)).join(''));
  line('─', 90);
  for (const r of rep) {
    console.log(C.getScheme(r.scheme).name.padEnd(11) + C.ERROR_TYPES.map((t) => pct(r.rates[t.id].rate).padStart(13)).join(''));
  }
  line('─', 90);
  console.log('\nBLIND SPOTS');
  for (const r of rep) {
    const weak = C.ERROR_TYPES.filter((t) => t.id !== 'double' && r.rates[t.id].rate != null && r.rates[t.id].rate < 1);
    const name = C.getScheme(r.scheme).name.padEnd(10);
    if (!weak.length) console.log(`  ${name} none in single typos / swaps / twins / phonetic`);
    else {
      console.log(`  ${name} ${weak.map((t) => `${t.name.toLowerCase()} (${pct(1 - r.rates[t.id].rate).trim()} missed)`).join(', ')}`);
      if (r.topPairs.length) console.log(`  ${''.padEnd(10)} swaps that fooled it: ${r.topPairs.map((p) => p.pair).join(', ')}`);
    }
  }
  console.log('');
}

function demo() {
  compute('luhn', '453914880343646');
  verify('luhn', '4539148803436467');
  verify('luhn', '4539148803436468');
  test('luhn', '4539148803436467', { limit: 4 });
  test('ean13', '4006381333931', { limit: 4 });
  test('isbn10', '0306406152', { limit: 4 });
  report(30);
  process.exitCode = 0;
}

function help() {
  console.log(`
Check Digit Lab — command line

  node cli.js list                       show the algorithms
  node cli.js compute <algo> <digits>    calculate the check digit
  node cli.js verify  <algo> <number>    check whether a full number is valid
  node cli.js test    <algo> <number>    simulate typing mistakes and report
  node cli.js report  [count]            compare every algorithm (default 50)
  node cli.js demo                       run everything with sample numbers

  algorithms: ${C.SCHEMES.map((s) => s.id).join(', ')}
  example:    node cli.js test luhn 4539148803436467
`);
}

const [cmd, a, b] = process.argv.slice(2);
const commands = { list, compute: () => compute(a, b), verify: () => verify(a, b), test: () => test(a, b), simulate: () => test(a, b), report: () => report(a), demo, help };
if (!cmd || !commands[cmd]) help();
else if (['compute', 'verify', 'test', 'simulate'].includes(cmd) && (!a || !b)) { help(); process.exitCode = 1; }
else commands[cmd]();
