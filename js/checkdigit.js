/*
 * Check-digit engine: computes, validates and stress-tests check digits.
 * Works in the browser (window.CheckDigit) and in Node (require).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CheckDigit = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIGITS = '0123456789';
  const clean = (s) => String(s == null ? '' : s).replace(/[\s-]/g, '').toUpperCase();
  const isDigits = (s) => /^[0-9]+$/.test(s);

  /* ---------- lookup tables ---------- */
  const VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
  ];
  const VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
  ];
  const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];
  const DAMM = [
    [0, 3, 1, 7, 5, 9, 8, 6, 4, 2], [7, 0, 9, 2, 1, 5, 4, 8, 6, 3],
    [4, 2, 0, 6, 8, 7, 1, 3, 5, 9], [1, 7, 5, 0, 9, 8, 3, 4, 2, 6],
    [6, 1, 2, 3, 0, 4, 5, 9, 7, 8], [3, 6, 7, 4, 2, 0, 9, 5, 8, 1],
    [5, 8, 6, 9, 7, 2, 0, 1, 3, 4], [8, 9, 4, 5, 3, 6, 2, 0, 1, 7],
    [9, 4, 3, 8, 6, 1, 7, 2, 0, 5], [2, 5, 8, 1, 4, 3, 6, 7, 9, 0],
  ];

  /* ---------- algorithms: each explain() returns the working + the digit ---------- */
  function luhnExplain(p) {
    const n = p.length;
    let sum = 0;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const d = +p[i];
      const dbl = (n - 1 - i) % 2 === 0;
      let v = dbl ? d * 2 : d;
      const note = dbl ? (v > 9 ? `${v} → ${v - 9}` : String(v)) : String(v);
      if (v > 9) v -= 9;
      sum += v;
      rows.push([i + 1, d, dbl ? '×2' : '×1', note]);
    }
    const check = String((10 - (sum % 10)) % 10);
    return {
      columns: ['Pos', 'Digit', 'Rule', 'Value'],
      rows,
      steps: [`Double every 2nd digit starting from the right; if it goes above 9, subtract 9`,
        `Sum of values = ${sum}`, `${sum} mod 10 = ${sum % 10}`,
        `Check digit = (10 − ${sum % 10}) mod 10 = ${check}`],
      check,
    };
  }

  function gtinExplain(p) {
    const n = p.length;
    let sum = 0;
    const rows = [];
    for (let i = 0; i < n; i++) {
      const d = +p[i];
      const w = (n - 1 - i) % 2 === 0 ? 3 : 1;
      sum += d * w;
      rows.push([i + 1, d, '×' + w, d * w]);
    }
    const check = String((10 - (sum % 10)) % 10);
    return {
      columns: ['Pos', 'Digit', 'Weight', 'Product'],
      rows,
      steps: [`Weights alternate 3, 1, 3, 1… starting from the right`,
        `Weighted sum = ${sum}`, `${sum} mod 10 = ${sum % 10}`,
        `Check digit = (10 − ${sum % 10}) mod 10 = ${check}`],
      check,
    };
  }

  function isbn10Explain(p) {
    let sum = 0;
    const rows = [];
    for (let i = 0; i < p.length; i++) {
      const d = +p[i];
      const w = 10 - i;
      sum += d * w;
      rows.push([i + 1, d, '×' + w, d * w]);
    }
    const c = (11 - (sum % 11)) % 11;
    const check = c === 10 ? 'X' : String(c);
    return {
      columns: ['Pos', 'Digit', 'Weight', 'Product'],
      rows,
      steps: [`Weights go 10, 9, 8 … 2 from the left`,
        `Weighted sum = ${sum}`, `${sum} mod 11 = ${sum % 11}`,
        `Check = (11 − ${sum % 11}) mod 11 = ${c}${c === 10 ? ' → written as X' : ''}`],
      check,
    };
  }

  function verhoeffExplain(p) {
    let c = 0;
    const rows = [];
    const rev = p.split('').reverse();
    rev.forEach((ch, k) => {
      const d = +ch;
      const perm = VERHOEFF_P[(k + 1) % 8][d];
      const next = VERHOEFF_D[c][perm];
      rows.push([k + 1, d, `p${(k + 1) % 8}(${d}) = ${perm}`, `d(${c}, ${perm}) = ${next}`]);
      c = next;
    });
    const check = String(VERHOEFF_INV[c]);
    return {
      columns: ['Step', 'Digit', 'Permute', 'Combine'],
      rows,
      steps: [`Digits are read right-to-left; each is scrambled by a position-based permutation`,
        `…then combined using the dihedral group D5 table (not plain addition)`,
        `Final state = ${c}`, `Check digit = inverse(${c}) = ${check}`],
      check,
    };
  }

  function dammExplain(p) {
    let t = 0;
    const rows = [];
    for (let i = 0; i < p.length; i++) {
      const d = +p[i];
      const next = DAMM[t][d];
      rows.push([i + 1, d, `row ${t}, col ${d}`, next]);
      t = next;
    }
    const check = String(t);
    return {
      columns: ['Pos', 'Digit', 'Table lookup', 'Interim'],
      rows,
      steps: [`Start with interim = 0; for each digit look up table[interim][digit]`,
        `The table is a special "totally anti-symmetric" quasigroup`,
        `Final interim = ${t}`, `Check digit = ${check} (appending it brings the interim back to 0)`],
      check,
    };
  }

  const compute = (fn) => (p) => fn(p).check;

  /* ---------- schemes ---------- */
  const SCHEMES = [
    {
      id: 'luhn', code: 'LN', name: 'Luhn', full: 'Luhn mod 10', cls: 'MOD 10',
      usedIn: 'Bank cards · IMEI · SIM', length: null, defaultLength: 16, prefix: '4',
      checkAlphabet: DIGITS, explain: luhnExplain, compute: compute(luhnExplain),
      sample: '4539148803436467',
      blurb: 'Doubles every second digit. Catches every single typo and nearly every neighbour swap (not 09 ↔ 90) — but no jump swaps.',
    },
    {
      id: 'ean13', code: 'EA', name: 'EAN-13', full: 'EAN-13 barcode', cls: 'MOD 10 · 3-1',
      usedIn: 'Shop barcodes worldwide', length: 13, prefix: '890',
      checkAlphabet: DIGITS, explain: gtinExplain, compute: compute(gtinExplain),
      sample: '4006381333931',
      blurb: 'Weights 1-3-1-3. Catches every single typo, but misses swaps of digits that differ by 5.',
    },
    {
      id: 'upca', code: 'UP', name: 'UPC-A', full: 'UPC-A barcode', cls: 'MOD 10 · 3-1',
      usedIn: 'US / Canada products', length: 12, prefix: '0',
      checkAlphabet: DIGITS, explain: gtinExplain, compute: compute(gtinExplain),
      sample: '036000291452',
      blurb: 'Same maths as EAN-13 with 12 digits. Same blind spot: swaps like 16 ↔ 61.',
    },
    {
      id: 'isbn10', code: 'IB', name: 'ISBN-10', full: 'ISBN-10 (mod 11)', cls: 'MOD 11',
      usedIn: 'Books printed before 2007', length: 10, prefix: '0',
      checkAlphabet: DIGITS + 'X', explain: isbn10Explain, compute: compute(isbn10Explain),
      sample: '0306406152',
      blurb: 'Uses a prime (11) so it catches ALL single typos and ALL swaps. Cost: needs an extra symbol, X.',
    },
    {
      id: 'isbn13', code: 'I3', name: 'ISBN-13', full: 'ISBN-13 (EAN)', cls: 'MOD 10 · 3-1',
      usedIn: 'Books since 2007', length: 13, prefix: '978',
      checkAlphabet: DIGITS, explain: gtinExplain, compute: compute(gtinExplain),
      sample: '9780306406157',
      blurb: 'A book number in barcode form. Weaker than the old ISBN-10 at catching swaps.',
    },
    {
      id: 'verhoeff', code: 'VH', name: 'Verhoeff', full: 'Verhoeff (D5 group)', cls: 'GROUP D5',
      usedIn: 'Aadhaar-style IDs', length: 12, prefix: (rng) => String(2 + Math.floor(rng() * 8)),
      checkAlphabet: DIGITS, explain: verhoeffExplain, compute: compute(verhoeffExplain),
      sample: '234123412346',
      blurb: 'Uses symmetry-group maths instead of adding. Catches every single typo and every adjacent swap.',
    },
    {
      id: 'damm', code: 'DM', name: 'Damm', full: 'Damm quasigroup', cls: 'QUASIGROUP',
      usedIn: 'Modern ID & order numbers', length: null, defaultLength: 10, prefix: '',
      checkAlphabet: DIGITS, explain: dammExplain, compute: compute(dammExplain),
      sample: '5724193866',
      blurb: 'One small lookup table. Catches every single typo and every adjacent swap, no extra symbol needed.',
    },
  ];
  const byId = Object.fromEntries(SCHEMES.map((s) => [s.id, s]));
  const getScheme = (s) => (typeof s === 'string' ? byId[s] : s);

  /* ---------- validation ---------- */
  function isValid(schemeIn, full) {
    const scheme = getScheme(schemeIn);
    const s = clean(full);
    if (s.length < 2) return false;
    const payload = s.slice(0, -1);
    const ch = s.slice(-1);
    if (!isDigits(payload) || !scheme.checkAlphabet.includes(ch)) return false;
    return scheme.compute(payload) === ch;
  }

  /** Detailed check for the UI: reasons, expected digit, etc. */
  function inspect(schemeIn, raw) {
    const scheme = getScheme(schemeIn);
    const s = clean(raw);
    const problems = [];
    if (!s) return { value: s, valid: false, problems: ['Enter a number'], expected: null };
    const payload = s.slice(0, -1);
    const ch = s.slice(-1);
    if (!isDigits(payload) || !scheme.checkAlphabet.includes(ch)) {
      problems.push(scheme.id === 'isbn10' ? 'Only digits allowed (X only as the last character)' : 'Only digits allowed');
    }
    if (scheme.length && s.length !== scheme.length) {
      problems.push(`${scheme.name} numbers have ${scheme.length} digits — this has ${s.length}`);
    }
    if (s.length < 2) problems.push('Need at least 2 digits');
    if (problems.length) return { value: s, valid: false, problems, expected: null };
    const expected = scheme.compute(payload);
    return { value: s, valid: expected === ch, problems: [], expected, given: ch };
  }

  function payloadProblems(schemeIn, raw) {
    const scheme = getScheme(schemeIn);
    const p = clean(raw);
    if (!p) return ['Enter the digits before the check digit'];
    if (!isDigits(p)) return ['Only digits allowed'];
    if (scheme.length && p.length !== scheme.length - 1) {
      return [`${scheme.name} needs ${scheme.length - 1} digits before the check digit — this has ${p.length}`];
    }
    return [];
  }

  /* ---------- random helpers ---------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function generate(schemeIn, rng = Math.random) {
    const scheme = getScheme(schemeIn);
    const len = scheme.length || scheme.defaultLength;
    let p = typeof scheme.prefix === 'function' ? scheme.prefix(rng) : scheme.prefix;
    while (p.length < len - 1) p += Math.floor(rng() * 10);
    return p + scheme.compute(p);
  }

  /* ---------- typing-mistake simulator ---------- */
  const ERROR_TYPES = [
    { id: 'single', name: 'Single-digit typo', example: '4 → 7', info: 'One digit typed wrong. The most common mistake (~80% of real errors).' },
    { id: 'adjacent', name: 'Adjacent swap', example: '47 → 74', info: 'Two neighbouring digits swapped. About 10% of real errors.' },
    { id: 'jump', name: 'Jump swap', example: '4x7 → 7x4', info: 'Digits two places apart swapped over a middle digit.' },
    { id: 'twin', name: 'Twin error', example: '44 → 77', info: 'A doubled digit typed as a different doubled digit.' },
    { id: 'phonetic', name: 'Phonetic error', example: '13 ↔ 30', info: '"Thirteen" heard as "thirty" (and the reverse).' },
    { id: 'double', name: 'Two random typos', example: '2 digits wrong', info: 'Two different digits mistyped at once (random sample).' },
  ];

  const alphabetAt = (scheme, s, i) => (i === s.length - 1 ? scheme.checkAlphabet : DIGITS);
  const setAt = (s, i, c) => s.slice(0, i) + c + s.slice(i + 1);
  const swap = (s, i, j) => { const a = s.split(''); [a[i], a[j]] = [a[j], a[i]]; return a.join(''); };

  function mutations(schemeIn, number, opts = {}) {
    const scheme = getScheme(schemeIn);
    const s = clean(number);
    const n = s.length;
    const out = { single: [], adjacent: [], jump: [], twin: [], phonetic: [], double: [] };

    for (let i = 0; i < n; i++) {
      for (const c of alphabetAt(scheme, s, i)) {
        if (c !== s[i]) out.single.push({ value: setAt(s, i, c), pos: [i], label: `#${i + 1}: ${s[i]} → ${c}` });
      }
    }
    for (let i = 0; i < n - 1; i++) {
      if (s[i] !== s[i + 1]) out.adjacent.push({ value: swap(s, i, i + 1), pos: [i, i + 1], label: `#${i + 1}-${i + 2}: ${s[i]}${s[i + 1]} → ${s[i + 1]}${s[i]}` });
    }
    for (let i = 0; i < n - 2; i++) {
      if (s[i] !== s[i + 2]) out.jump.push({ value: swap(s, i, i + 2), pos: [i, i + 2], label: `#${i + 1}↔#${i + 3}: ${s[i]}${s[i + 1]}${s[i + 2]} → ${s[i + 2]}${s[i + 1]}${s[i]}` });
    }
    for (let i = 0; i < n - 1; i++) {
      if (s[i] === s[i + 1] && DIGITS.includes(s[i])) {
        for (const b of DIGITS) {
          if (b !== s[i]) out.twin.push({ value: setAt(setAt(s, i, b), i + 1, b), pos: [i, i + 1], label: `#${i + 1}-${i + 2}: ${s[i]}${s[i]} → ${b}${b}` });
        }
      }
    }
    for (let i = 0; i < n - 1; i++) {
      const a = s[i], b = s[i + 1];
      if (a === '1' && b >= '2' && b <= '9') out.phonetic.push({ value: setAt(setAt(s, i, b), i + 1, '0'), pos: [i, i + 1], label: `#${i + 1}-${i + 2}: 1${b} → ${b}0` });
      if (a >= '2' && a <= '9' && b === '0') out.phonetic.push({ value: setAt(setAt(s, i, '1'), i + 1, a), pos: [i, i + 1], label: `#${i + 1}-${i + 2}: ${a}0 → 1${a}` });
    }
    const samples = opts.doubleSamples == null ? 300 : opts.doubleSamples;
    if (n >= 2 && samples > 0) {
      const rng = mulberry32(hashStr(s) ^ (opts.seed || 0));
      for (let k = 0; k < samples; k++) {
        const i = Math.floor(rng() * n);
        let j = Math.floor(rng() * (n - 1));
        if (j >= i) j++;
        const ai = alphabetAt(scheme, s, i).replace(s[i], '');
        const aj = alphabetAt(scheme, s, j).replace(s[j], '');
        const ci = ai[Math.floor(rng() * ai.length)];
        const cj = aj[Math.floor(rng() * aj.length)];
        const [lo, hi] = i < j ? [i, j] : [j, i];
        out.double.push({ value: setAt(setAt(s, i, ci), j, cj), pos: [lo, hi], label: `#${i + 1}: ${s[i]}→${ci}, #${j + 1}: ${s[j]}→${cj}` });
      }
    }
    return out;
  }

  /** Run every simulated mistake against the validator and score it. */
  function simulate(schemeIn, number, opts = {}) {
    const scheme = getScheme(schemeIn);
    const s = clean(number);
    const muts = mutations(scheme, s, opts);
    const types = ERROR_TYPES.map((t) => {
      const list = muts[t.id];
      const missed = list.filter((m) => isValid(scheme, m.value));
      const total = list.length;
      const caught = total - missed.length;
      return { ...t, total, caught, missed: missed.length, rate: total ? caught / total : null, missedList: missed };
    });
    const total = types.reduce((a, t) => a + t.total, 0);
    const caught = types.reduce((a, t) => a + t.caught, 0);
    return { scheme: scheme.id, number: s, valid: isValid(scheme, s), types, total, caught, missed: total - caught, rate: total ? caught / total : null };
  }

  /** Test many random valid numbers for every scheme and compare. */
  function rangeReport(count = 50, seed = 7) {
    return SCHEMES.map((scheme) => {
      const rng = mulberry32(seed + hashStr(scheme.id));
      const agg = Object.fromEntries(ERROR_TYPES.map((t) => [t.id, { total: 0, caught: 0 }]));
      const pairs = {};
      for (let k = 0; k < count; k++) {
        const num = generate(scheme, rng);
        const r = simulate(scheme, num, { doubleSamples: 100, seed: k });
        r.types.forEach((t) => { agg[t.id].total += t.total; agg[t.id].caught += t.caught; });
        r.types.find((t) => t.id === 'adjacent').missedList.forEach((m) => {
          const [i, j] = m.pos;
          const key = [num[i], num[j]].sort().join('') ;
          pairs[key] = (pairs[key] || 0) + 1;
        });
      }
      const rates = Object.fromEntries(Object.entries(agg).map(([k, v]) => [k, { ...v, rate: v.total ? v.caught / v.total : null }]));
      const topPairs = Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 4)
        .map(([k, c]) => ({ pair: `${k[0]}${k[1]} ↔ ${k[1]}${k[0]}`, count: c }));
      return { scheme: scheme.id, rates, topPairs };
    });
  }

  return {
    DIGITS, SCHEMES, ERROR_TYPES, clean, getScheme, isValid, inspect, payloadProblems,
    generate, mutations, simulate, rangeReport, mulberry32,
  };
});
