/* CHECKPOINT — UI wiring for the check digit lab. */
(function () {
  'use strict';
  const C = window.CheckDigit;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (r) => (r == null ? '—' : (Math.floor(r * 1000) / 10).toFixed(r === 1 ? 0 : 1) + '%');
  const grade = (r) => (r == null ? 'na' : r === 1 ? 'ok' : r >= 0.9 ? 'warn' : 'bad');
  const GRADE_LABEL = { ok: 'FLAWLESS', warn: 'HELD', bad: 'BREACHED', na: 'NO TARGETS' };

  const state = { scheme: C.SCHEMES[0], sim: null, missFilter: 'all', sandbox: null };

  function scrollToId(id) {
    const el = $(id);
    const bar = document.querySelector('.topbar').offsetHeight;
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - bar - 12, behavior: 'smooth' });
  }

  /* ---------- nav-bar algorithm switcher ---------- */
  $('navAlgo').innerHTML = C.SCHEMES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  $('navAlgo').addEventListener('change', (e) => selectScheme(e.target.value));

  /* ---------- algorithm picker ---------- */
  function renderPicker() {
    const row = $('agentRow');
    row.innerHTML = C.SCHEMES.map((s) => `
      <button class="agent ${s.id === state.scheme.id ? 'active' : ''}" data-id="${s.id}">
        <span class="cls">${esc(s.cls)}</span>
        <span class="code">${esc(s.code)}</span>
        <span class="nm">${esc(s.name)}</span>
        <span class="use">${esc(s.usedIn)}</span>
      </button>`).join('');
    let blurb = document.querySelector('.agent-blurb');
    if (!blurb) {
      blurb = document.createElement('div');
      blurb.className = 'agent-blurb';
      row.after(blurb);
    }
    blurb.innerHTML = `<b>${esc(state.scheme.full.toUpperCase())}</b>${esc(state.scheme.blurb)}`;
    $('navAlgo').value = state.scheme.id;
    $('pickerMeta').textContent = `${C.SCHEMES.indexOf(state.scheme) + 1} / ${C.SCHEMES.length} LOADED`;
    row.querySelectorAll('.agent').forEach((b) => b.addEventListener('click', () => selectScheme(b.dataset.id)));
  }

  function selectScheme(id) {
    state.scheme = C.getScheme(id);
    renderPicker();
    const s = state.scheme;
    $('payloadInput').value = s.sample.slice(0, -1);
    $('verifyInput').value = s.sample;
    $('simInput').value = s.sample;
    const len = s.length ? `${s.length - 1} digits` : 'any length';
    $('payloadLabel').textContent = `Digits before the check digit (${len})`;
    updateCompute();
    updateVerify();
    runSimulation();
  }

  /* ---------- 01 compute ---------- */
  function updateCompute() {
    const s = state.scheme;
    const p = C.clean($('payloadInput').value);
    const problems = C.payloadProblems(s, p);
    $('payloadError').textContent = problems.join(' · ');
    if (problems.length) {
      $('checkOut').textContent = '–';
      $('fullOut').textContent = '–';
      $('stepsList').innerHTML = '';
      $('workTable').innerHTML = '';
      $('sendToSim').disabled = true;
      return;
    }
    const ex = s.explain(p);
    $('checkOut').textContent = ex.check;
    $('fullOut').innerHTML = `${esc(p)}<span class="ck">${esc(ex.check)}</span>`;
    $('sendToSim').disabled = false;
    $('stepsList').innerHTML = ex.steps.map((t) => `<li>${esc(t)}</li>`).join('');
    $('workTable').innerHTML =
      `<thead><tr>${ex.columns.map((c) => `<th>${esc(c.toUpperCase())}</th>`).join('')}</tr></thead>` +
      `<tbody>${ex.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
  }
  $('payloadInput').addEventListener('input', updateCompute);
  $('payloadRandom').addEventListener('click', () => {
    $('payloadInput').value = C.generate(state.scheme).slice(0, -1);
    updateCompute();
  });
  $('sendToSim').addEventListener('click', () => {
    const p = C.clean($('payloadInput').value);
    $('simInput').value = p + state.scheme.compute(p);
    runSimulation();
    scrollToId('panel-simulate');
  });

  /* ---------- 01 verify ---------- */
  function banner(kind, big, text) {
    return `<div class="banner ${kind}"><div class="big">${esc(big)}</div><p>${text}</p></div>`;
  }
  function updateVerify() {
    const r = C.inspect(state.scheme, $('verifyInput').value);
    const out = $('verifyVerdict');
    if (r.problems.length) out.innerHTML = banner('neutral', 'CHECK INPUT', esc(r.problems.join(' · ')));
    else if (r.valid) out.innerHTML = banner('ok', 'VALID', `Recomputed check digit <b>${esc(r.expected)}</b> matches the last digit. Looks typed correctly.`);
    else out.innerHTML = banner('bad', 'INVALID', `Last digit is <b>${esc(r.given)}</b> but the other digits give <b>${esc(r.expected)}</b>. There's a mistake somewhere.`);
  }
  $('verifyInput').addEventListener('input', updateVerify);

  /* ---------- 02 simulate ---------- */
  function highlight(value, pos, cls) {
    const set = new Set(pos);
    return `<span class="${cls}">${value.split('').map((c, i) => (set.has(i) ? `<mark>${esc(c)}</mark>` : esc(c))).join('')}</span>`;
  }

  function runSimulation() {
    const s = state.scheme;
    let r = C.inspect(s, $('simInput').value);
    if (r.problems.length) {
      $('simError').textContent = r.problems.join(' · ');
      $('simResults').hidden = true;
      return;
    }
    $('simError').textContent = '';
    if (!r.valid) {
      // Mistakes must be fired at a valid number, so repair the last digit and carry on.
      const fixed = r.value.slice(0, -1) + r.expected;
      $('simError').textContent = `${r.value} was not valid, so its check digit was corrected to ${r.expected} → testing ${fixed}`;
      $('simInput').value = fixed;
      r = C.inspect(s, fixed);
    }
    state.sim = C.simulate(s, r.value);
    state.missFilter = 'all';
    state.sandbox = { orig: r.value, cur: r.value.split('') };
    renderSimulation();
    renderSandbox();
    $('simResults').hidden = false;
  }

  function renderSimulation() {
    const sim = state.sim;
    $('scoreRate').textContent = pct(sim.rate);
    $('scoreTotal').textContent = sim.total.toLocaleString();
    $('scoreCaught').textContent = sim.caught.toLocaleString();
    $('scoreMissed').textContent = sim.missed.toLocaleString();
    const g = grade(sim.rate);
    const v = $('scoreVerdict');
    v.style.color = g === 'ok' ? '#36d6c4' : g === 'warn' ? '#f0b04f' : '#ff4655';
    v.innerHTML = `${g === 'ok' ? 'FLAWLESS' : g === 'warn' ? 'DEFENSE HELD' : 'BREACHED'}<small>${esc(state.scheme.name.toUpperCase())} · ${esc(sim.number)}</small>`;

    $('typeGrid').innerHTML = sim.types.map((t) => {
      const gr = grade(t.rate);
      return `
      <button class="type-card cut-sm" data-type="${t.id}">
        <div class="tc-top"><div><h4>${esc(t.name)}</h4><span class="ex">${esc(t.example)}</span></div>
          <span class="pill ${gr}">${GRADE_LABEL[gr]}</span></div>
        <div class="rate">${pct(t.rate)}</div>
        <div class="bar"><i style="width:${t.rate == null ? 0 : t.rate * 100}%"></i></div>
        <div class="meta"><span>${t.caught} / ${t.total} caught</span><span>${t.missed} slipped</span></div>
        <p class="info">${t.total ? esc(t.info) : 'This number has no spot where this mistake is possible.'}</p>
      </button>`;
    }).join('');
    $('typeGrid').querySelectorAll('.type-card').forEach((b) => b.addEventListener('click', () => {
      state.missFilter = b.dataset.type;
      renderMisses();
      $('missList').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
    renderMisses();
  }

  function renderMisses() {
    const sim = state.sim;
    const chips = [{ id: 'all', name: 'All', missed: sim.missed }, ...sim.types];
    $('missFilter').innerHTML = chips.map((t) =>
      `<button class="chip ${state.missFilter === t.id ? 'active' : ''}" data-f="${t.id}">${esc(t.name)}<b>${t.missed}</b></button>`).join('');
    $('missFilter').querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => { state.missFilter = c.dataset.f; renderMisses(); }));

    const items = [];
    sim.types.forEach((t) => {
      if (state.missFilter === 'all' || state.missFilter === t.id) t.missedList.forEach((m) => items.push({ ...m, type: t.name }));
    });
    const LIMIT = 150;
    if (!items.length) {
      $('missList').innerHTML = `<div class="empty">NOTHING SLIPPED THROUGH — EVERY MISTAKE WAS CAUGHT</div>`;
      return;
    }
    $('missList').innerHTML = items.slice(0, LIMIT).map((m) => `
      <div class="miss">
        <div class="nums">${highlight(sim.number, m.pos, 'from')} → ${highlight(m.value, m.pos, 'to')}</div>
        <div class="t">${esc(m.type)}</div>
        <div class="lbl">${esc(m.label)} — still passes the check</div>
      </div>`).join('') +
      (items.length > LIMIT ? `<div class="miss"><div class="lbl">…and ${items.length - LIMIT} more</div></div>` : '');
  }

  $('simRun').addEventListener('click', runSimulation);
  $('simInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') runSimulation(); });
  let simTimer;
  $('simInput').addEventListener('input', () => {
    clearTimeout(simTimer);
    simTimer = setTimeout(() => {
      // Auto-run once the number is complete and already valid; otherwise wait for RUN / Enter.
      const r = C.inspect(state.scheme, $('simInput').value);
      if (!r.problems.length && r.valid && !(state.sim && state.sim.number === r.value)) runSimulation();
    }, 350);
  });
  $('simRandom').addEventListener('click', () => { $('simInput').value = C.generate(state.scheme); runSimulation(); });

  /* ---------- sandbox ---------- */
  function renderSandbox() {
    const sb = state.sandbox;
    const n = sb.cur.length;
    let html = '';
    sb.cur.forEach((c, i) => {
      const cls = ['tile', c !== sb.orig[i] ? 'changed' : '', i === n - 1 ? 'check' : ''].join(' ');
      html += `<div class="${cls}"><button data-i="${i}" data-d="1" aria-label="Increase digit ${i + 1}">▲</button>
        <div class="d">${esc(c)}</div><button data-i="${i}" data-d="-1" aria-label="Decrease digit ${i + 1}">▼</button></div>`;
      if (i < n - 1) html += `<button class="swap" data-s="${i}" title="Swap ${i + 1} and ${i + 2}">⇄</button>`;
    });
    $('sandbox').innerHTML = html;

    const value = sb.cur.join('');
    const edits = sb.cur.filter((c, i) => c !== sb.orig[i]).length;
    const valid = C.isValid(state.scheme, value);
    const out = $('sandboxVerdict');
    if (!edits) out.innerHTML = banner('neutral', 'ORIGINAL', 'Make a typo above and watch what the check digit does.');
    else if (valid) out.innerHTML = banner('warn', 'SLIPPED THROUGH', `${edits} digit${edits > 1 ? 's' : ''} changed, but the number still passes the check. This mistake would go unnoticed.`);
    else out.innerHTML = banner('ok', 'CAUGHT', `${edits} digit${edits > 1 ? 's' : ''} changed and the check digit no longer matches. Mistake detected.`);
  }
  $('sandbox').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !state.sandbox) return;
    const sb = state.sandbox;
    if (b.dataset.s != null) {
      const i = +b.dataset.s;
      [sb.cur[i], sb.cur[i + 1]] = [sb.cur[i + 1], sb.cur[i]];
    } else {
      const i = +b.dataset.i;
      const alpha = i === sb.cur.length - 1 ? state.scheme.checkAlphabet : C.DIGITS;
      const k = alpha.indexOf(sb.cur[i]);
      sb.cur[i] = alpha[(k + +b.dataset.d + alpha.length) % alpha.length];
    }
    renderSandbox();
  });
  $('sandboxReset').addEventListener('click', () => {
    if (!state.sandbox) return;
    state.sandbox.cur = state.sandbox.orig.split('');
    renderSandbox();
  });

  /* ---------- 03 range report ---------- */
  function runRange() {
    const btn = $('rangeRun');
    btn.disabled = true;
    btn.textContent = 'FIRING…';
    $('rangeResults').innerHTML = '';
    setTimeout(() => {
      const count = +$('rangeCount').value;
      const report = C.rangeReport(count);
      const head = `<tr><th class="alg">ALGORITHM</th>${C.ERROR_TYPES.map((t) => `<th>${esc(t.name)}</th>`).join('')}</tr>`;
      const rows = report.map((r) => {
        const s = C.getScheme(r.scheme);
        return `<tr><td class="alg">${esc(s.name)}<small>${esc(s.usedIn)}</small></td>${C.ERROR_TYPES.map((t) => {
          const x = r.rates[t.id];
          return `<td class="r-${grade(x.rate)}">${pct(x.rate)}<small class="n">${x.caught.toLocaleString()} / ${x.total.toLocaleString()}</small></td>`;
        }).join('')}</tr>`;
      }).join('');

      const takes = report.map((r) => {
        const s = C.getScheme(r.scheme);
        const weak = C.ERROR_TYPES.filter((t) => t.id !== 'double' && r.rates[t.id].rate != null && r.rates[t.id].rate < 1);
        let body;
        if (!weak.length) body = `Caught every single typo, swap, twin and phonetic error tested. Only random double typos get through (${pct(1 - r.rates.double.rate)}).`;
        else {
          body = `Blind spots: ${weak.map((t) => `${esc(t.name.toLowerCase())} (${pct(1 - r.rates[t.id].rate)} missed)`).join(', ')}.`;
          if (r.topPairs.length) body += ` Swaps that fooled it: ${r.topPairs.map((p) => `<code>${esc(p.pair)}</code>`).join(' ')}`;
        }
        return `<div class="take ${weak.length ? 'weak' : ''}"><h4>${esc(s.name)}</h4><p>${body}</p></div>`;
      }).join('');

      $('rangeResults').innerHTML = `
        <div class="card cut" style="margin-top:18px">
          <div class="card-tag">DETECTION RATE BY MISTAKE TYPE · ${count} NUMBERS EACH</div>
          <div class="range-table-wrap"><table class="matrix"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
        </div>
        <div class="takeaways">${takes}</div>`;
      btn.disabled = false;
      btn.textContent = 'RUN RANGE';
    }, 30);
  }
  $('rangeRun').addEventListener('click', runRange);

  /* ---------- boot ---------- */
  selectScheme(state.scheme.id);
  runRange();
})();
