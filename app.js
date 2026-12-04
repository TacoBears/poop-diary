/* Poop Diary — all data stays in this browser's localStorage. */
(() => {
  'use strict';

  const STORE_KEY = 'poopDiary.v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const COLORS = {
    'light brown': '#b07a45', 'brown': '#7a4b2a', 'dark brown': '#4a2c17', 'black': '#1d1612',
    'green': '#5d6b2b', 'yellow': '#c9a63a', 'clay': '#cdbb9c', 'red': '#8e2a22',
  };
  const SIZES = { pebbles: '🫘 Pebbles', small: '🥜 Small', medium: '🍌 Medium', large: '🌭 Large', log: '🪵 Log', monster: '🦖 Monster' };
  const BRISTOL = { 1: 'Rabbit pellets', 2: 'Lumpy sausage', 3: 'Cracked sausage', 4: 'Smooth snake', 5: 'Soft blobs', 6: 'Mushy', 7: 'Liquid' };
  const SMELL = ['🌸 Roses', '😐 Meh', '😬 Ripe', '🤢 Clear the room', '☢️ Biohazard'];
  const EFFORT = ['🧈 Slid right out', '🙂 Easy', '😤 Some work', '🥵 Hard labor', '🏋️ Gave birth'];
  const FILL = ['🤏 Barely anything', '🥄 Quarter bowl', '🥣 Half bowl', '🌊 Filled the water', '🌋 Overflowing'];
  const PLACES = { home: '🏠 Home', work: '🏢 Work', away: '🎢 Out & about' };
  const EXTRAS = { gas: '💨 Gas', clean: '✨ Clean wipe', more: '🚂 More in the chute', tears: '😭 Brought tears', stress: '😰 Stress poop', volcano: '🌋 Volcano butt', booze: '🍺 Booze poop', double: '✌️ Double poop day' };
  const PICKS = ['size', 'bristol', 'color', 'smell', 'effort', 'fill', 'place'];
  const dropOf = e => (e.before != null && e.after != null) ? e.before - e.after : (e.drop ?? null);

  // ---------- storage ----------
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
    catch { return []; }
  }
  function save(list) {
    list.sort((a, b) => b.when.localeCompare(a.when));
    localStorage.setItem(STORE_KEY, JSON.stringify(list));
  }
  let entries = load();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const num = v => (v === '' || v == null || isNaN(+v)) ? null : +v;
  const fmt2 = n => String(Math.round(n * 100) / 100);
  const fmt1 = n => (Math.round(n * 10) / 10).toFixed(1);

  function nowLocal() {
    const d = new Date();
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  }
  const parseWhen = w => new Date(w.length === 10 ? w + 'T12:00' : w);

  // ---------- toast & confetti ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 2600);
  }
  function confetti(emojis = ['💩', '🎉', '🧻', '✨']) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (let i = 0; i < 24; i++) {
      const el = document.createElement('div');
      el.className = 'confetti';
      el.textContent = emojis[i % emojis.length];
      el.style.left = Math.random() * 100 + 'vw';
      el.style.animationDuration = 1.6 + Math.random() * 1.6 + 's';
      el.style.animationDelay = Math.random() * 0.4 + 's';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 4000);
    }
  }

  // ---------- tabs ----------
  function showView(name) {
    $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + name));
    $$('.tabbar button').forEach(b => b.classList.toggle('active', b.dataset.view === name));
    if (name === 'history') renderHistory();
    if (name === 'stats') renderStats();
    window.scrollTo(0, 0);
  }
  $$('.tabbar button').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));

  // ---------- form widgets ----------
  const form = $('#entry-form');
  const picks = {}; // chip / swatch / rating values
  let kind = 'poop';

  function setKind(k) {
    kind = k;
    document.body.classList.toggle('kind-day', k === 'day');
    $$('.kind-btn').forEach(b => b.classList.toggle('active', b.dataset.kind === k));
    $('.before-label').textContent = k === 'day' ? 'Body weight' : 'Before';
    $('#save-btn').textContent = k === 'day' ? 'Save to the diary 📓' : 'Flush it to the log 🚽';
    updateDelta();
  }
  $$('.kind-btn').forEach(b => b.addEventListener('click', () => setKind(b.dataset.kind)));

  // build rating buttons
  $$('.rating').forEach(r => {
    const icons = r.dataset.icons.split(',');
    icons.forEach((ic, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.value = String(i + 1); b.textContent = ic;
      b.title = r.dataset.labels.split(',')[i];
      r.appendChild(b);
    });
  });

  function setPick(name, value) {
    picks[name] = value ?? null;
    const group = $(`[data-name="${name}"]`);
    if (name === 'extras') {
      picks.extras = value || [];
      $$('button', group).forEach(b => b.classList.toggle('selected', picks.extras.includes(b.dataset.value)));
      return;
    }
    $$('button', group).forEach(b => b.classList.toggle('selected', b.dataset.value === String(value)));
    if (name === 'color') $('.color-name').textContent = value || '';
    const lbl = $(`.rating-label[data-for="${name}"]`);
    if (lbl) lbl.textContent = value ? '· ' + group.dataset.labels.split(',')[value - 1] : '';
  }
  $$('.chips, .swatches, .rating').forEach(group => {
    group.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const name = group.dataset.name;
      if (name === 'extras') {
        const v = b.dataset.value, cur = picks.extras || [];
        return setPick('extras', cur.includes(v) ? cur.filter(x => x !== v) : cur.concat(v));
      }
      setPick(name, picks[name] === b.dataset.value ? null : b.dataset.value); // tap again to clear
    });
  });

  function updateDelta() {
    const el = $('#delta-preview');
    const before = num(form.before.value), after = num(form.after.value), drop = num(form.drop.value);
    el.className = 'delta poop-only';
    $('.no-scale').hidden = before != null && after != null;
    if (kind !== 'poop' || ((before == null || after == null) && drop == null)) { el.textContent = ''; return; }
    const d = (before != null && after != null) ? before - after : drop;
    if (d > 0) { el.classList.add('good'); el.textContent = `📉 You dropped ${fmt1(d)} lbs (${fmt1(d * 16)} oz)! ${dropQuip(d)}`; }
    else if (d < 0) { el.classList.add('bad'); el.textContent = `🤔 You somehow gained ${fmt1(-d)} lbs. Did you drink the toilet water?`; }
    else el.textContent = '😐 Zero change. A phantom poop?';
  }
  function dropQuip(d) {
    if (d >= 2) return 'Absolute unit. 🏆';
    if (d >= 1) return 'Impressive work. 💪';
    if (d >= 0.5) return 'Solid effort.';
    return 'Every ounce counts.';
  }
  form.before.addEventListener('input', updateDelta);
  form.after.addEventListener('input', updateDelta);
  form.drop.addEventListener('input', updateDelta);
  const syncShot = () => $('.shot-row').classList.toggle('on', form.shot.checked);
  form.shot.addEventListener('change', syncShot);

  function resetForm() {
    form.reset();
    form.id.value = '';
    form.when.value = nowLocal();
    PICKS.forEach(n => setPick(n, null));
    setPick('extras', []);
    syncShot();
    setKind('poop');
    $('#cancel-edit').hidden = true;
  }

  function editEntry(id) {
    const e = entries.find(x => x.id === id); if (!e) return;
    resetForm();
    form.id.value = e.id;
    form.when.value = e.when.length === 10 ? e.when + 'T12:00' : e.when;
    setKind(e.kind || 'poop');
    PICKS.forEach(n => setPick(n, e[n] != null ? String(e[n]) : null));
    setPick('extras', e.extras || []);
    form.minutes.value = e.minutes ?? '';
    form.pieces.value = e.pieces ?? '';
    form.drop.value = e.after == null ? (e.drop ?? '') : '';
    form.shot.checked = !!e.shot;
    form.dose.value = e.dose ?? '';
    syncShot();
    form.before.value = e.before ?? '';
    form.after.value = e.after ?? '';
    form.notes.value = e.notes || '';
    $('#cancel-edit').hidden = false;
    $('#save-btn').textContent = 'Save changes';
    updateDelta();
    showView('log');
  }
  $('#cancel-edit').addEventListener('click', resetForm);

  form.addEventListener('submit', ev => {
    ev.preventDefault();
    const id = form.id.value || uid();
    const existing = entries.find(x => x.id === id);
    const e = {
      id,
      kind,
      when: form.when.value || nowLocal(),
      notes: form.notes.value.trim(),
      before: num(form.before.value),
      shot: form.shot.checked || undefined,
      dose: form.shot.checked ? num(form.dose.value) : undefined,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    if (kind === 'poop') {
      Object.assign(e, {
        size: picks.size || null,
        bristol: num(picks.bristol),
        color: picks.color || null,
        smell: num(picks.smell),
        effort: num(picks.effort),
        fill: num(picks.fill),
        place: picks.place || null,
        extras: (picks.extras || []).length ? picks.extras.slice() : undefined,
        pieces: num(form.pieces.value),
        minutes: num(form.minutes.value),
        after: num(form.after.value),
      });
      if (e.after == null && num(form.drop.value) != null) e.drop = num(form.drop.value);
    }
    if (existing?.raw) e.raw = existing.raw;
    entries = entries.filter(x => x.id !== id).concat(e);
    save(entries);
    renderStreak();

    if (!existing && kind === 'poop') {
      const d = dropOf(e);
      confetti();
      toast(d && d > 0 ? `Logged! ${fmt1(d)} lbs lighter 🎉` : 'Logged! Nice work 💩');
    } else toast(existing ? 'Entry updated ✏️' : 'Saved to the diary 📓');
    resetForm();
  });

  // ---------- history ----------
  function entryTags(e) {
    const t = [];
    if (e.size) t.push(SIZES[e.size] || e.size);
    if (e.bristol) t.push(`Type ${e.bristol} · ${BRISTOL[e.bristol]}`);
    if (e.color) t.push(`<span class="dot" style="background:${COLORS[e.color] || '#999'}"></span>${esc(e.color)}`);
    if (e.smell) t.push(SMELL[e.smell - 1]);
    if (e.effort) t.push(EFFORT[e.effort - 1]);
    if (e.fill) t.push(FILL[e.fill - 1]);
    if (e.pieces) t.push(`🧩 ${e.pieces} piece${e.pieces > 1 ? 's' : ''}`);
    if (e.minutes) t.push(`⏱️ ${e.minutes} min`);
    if (e.place) t.push(PLACES[e.place] || esc(e.place));
    (e.extras || []).forEach(x => t.push(EXTRAS[x] || esc(x)));
    if (e.before != null && e.after != null) {
      const d = e.before - e.after;
      t.push(`⚖️ ${fmt1(e.before)} → ${fmt1(e.after)} (${d >= 0 ? '−' : '+'}${fmt1(Math.abs(d))})`);
    } else {
      if (e.before != null) t.push(`⚖️ ${fmt1(e.before)} lbs`);
      if (e.drop != null) t.push(`📉 dropped ${fmt2(e.drop)} lbs`);
    }
    if (e.shot) t.push(`💉 Shot${e.dose ? ' ' + e.dose + ' mg' : ''}`);
    return t;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function renderHistory() {
    const q = $('#search').value.trim().toLowerCase();
    const list = $('#history-list');
    const shown = entries.filter(e => !q || JSON.stringify(e).toLowerCase().includes(q));
    if (!shown.length) {
      list.innerHTML = `<div class="empty"><div class="big">🚽</div>${q ? 'Nothing matches that search.' : 'No entries yet. Go make some history!'}</div>`;
      return;
    }
    let html = '', lastDay = '';
    for (const e of shown) {
      const d = parseWhen(e.when);
      const day = d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' });
      if (day !== lastDay) { html += `<div class="day-head">${day}</div>`; lastDay = day; }
      const time = e.when.length === 10 ? '' : d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      html += `<div class="card entry">
        <div class="entry-top"><span class="entry-time">${e.kind === 'day' ? '📓' : '💩'} ${time}</span></div>
        <div class="entry-tags">${entryTags(e).map(t => `<span class="tag">${t}</span>`).join('')}</div>
        ${e.notes ? `<p class="entry-notes">${esc(e.notes)}</p>` : ''}
        <div class="entry-actions">
          <button data-act="edit" data-id="${e.id}">✏️ Edit</button>
          <button data-act="del" data-id="${e.id}">🗑️ Delete</button>
        </div></div>`;
    }
    list.innerHTML = html;
  }
  $('#search').addEventListener('input', renderHistory);
  $('#history-list').addEventListener('click', ev => {
    const b = ev.target.closest('button[data-act]'); if (!b) return;
    if (b.dataset.act === 'edit') editEntry(b.dataset.id);
    if (b.dataset.act === 'del') {
      if (b.dataset.confirm) {
        entries = entries.filter(x => x.id !== b.dataset.id); save(entries); renderHistory(); renderStreak(); toast('Flushed away 🌀');
      } else { b.dataset.confirm = '1'; b.textContent = 'Tap again to delete'; }
    }
  });

  // ---------- stats ----------
  const poops = () => entries.filter(e => e.kind !== 'day');
  const DAY = 864e5;

  function renderStreak() {
    const p = poops();
    const el = $('#streak');
    if (!p.length) { el.textContent = 'No drops yet'; return; }
    const days = Math.floor((Date.now() - parseWhen(p[0].when)) / DAY);
    el.textContent = days === 0 ? 'Last drop: today 🎉' : `Last drop: ${days} day${days > 1 ? 's' : ''} ago`;
  }

  function renderStats() {
    const p = poops().slice().reverse(); // oldest first
    const el = $('#stats');
    if (!entries.length) { el.innerHTML = '<div class="empty"><div class="big">📊</div>Log a few entries and the stats will show up here.</div>'; return; }

    const gaps = [];
    for (let i = 1; i < p.length; i++) gaps.push((parseWhen(p[i].when) - parseWhen(p[i - 1].when)) / DAY);
    const avgGap = gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
    const longest = gaps.length ? Math.max(...gaps) : null;
    const drops = p.map(e => ({ e, d: dropOf(e) })).filter(x => x.d != null && x.d > 0);
    const shots = entries.filter(e => e.shot);
    const lastShot = shots.length ? Math.floor((Date.now() - parseWhen(shots[0].when)) / DAY) : null;
    const totalDrop = drops.reduce((a, x) => a + x.d, 0);
    const last30 = p.filter(e => Date.now() - parseWhen(e.when) < 30 * DAY).length;

    let html = `<div class="stat-grid">
      <div class="stat"><div class="num">${p.length}</div><div class="lbl">Total drops</div></div>
      <div class="stat"><div class="num">${last30}</div><div class="lbl">In the last 30 days</div></div>
      <div class="stat"><div class="num">${avgGap != null ? fmt1(avgGap) : '–'}</div><div class="lbl">Avg days between</div></div>
      <div class="stat"><div class="num">${longest != null ? fmt1(longest) : '–'}</div><div class="lbl">Longest wait (days)</div></div>
      <div class="stat"><div class="num">${drops.length ? fmt1(totalDrop) : '–'}</div><div class="lbl">Lifetime lbs dropped</div></div>
      <div class="stat"><div class="num">${drops.length ? fmt2(totalDrop / drops.length) : '–'}</div><div class="lbl">Avg lbs per drop</div></div>
      ${lastShot != null ? `<div class="stat"><div class="num">${lastShot}</div><div class="lbl">Days since last 💉 shot</div></div>
      <div class="stat"><div class="num">${shots.length}</div><div class="lbl">Shots logged</div></div>` : ''}
    </div>`;

    // weight chart: one point per day (last reading of the day, using "after" when present)
    const byDay = {};
    entries.slice().reverse().forEach(e => {
      const w = e.after ?? e.before; if (w == null) return;
      byDay[e.when.slice(0, 10)] = w;
    });
    const pts = Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b));
    if (pts.length >= 2) html += `<div class="card chart"><h2>⚖️ Weight trend</h2>${weightChart(pts)}</div>`;

    if (drops.length) {
      const top = drops.sort((a, b) => b.d - a.d).slice(0, 5);
      html += `<div class="card"><h2>🏆 Biggest drops</h2>${top.map((x, i) =>
        `<div class="leader"><span>${['🥇', '🥈', '🥉', '4.', '5.'][i]} ${parseWhen(x.e.when).toLocaleDateString()}</span><b>${fmt2(x.d)} lb${x.d === 1 ? "" : "s"}</b></div>`).join('')}</div>`;
    }

    html += barCard('🎨 Colors', count(p, 'color'), k => `<span class="tag"><span class="dot" style="background:${COLORS[k] || '#999'}"></span>${esc(k)}</span>`);
    html += barCard('📐 Bristol types', count(p, 'bristol'), k => `${k} · ${BRISTOL[k]}`, true);
    html += barCard('🤢 Smell', count(p, 'smell'), k => SMELL[k - 1], true);
    html += barCard('🏋️ Effort', count(p, 'effort'), k => EFFORT[k - 1], true);
    html += barCard('🥣 Bowl fill', count(p, 'fill'), k => FILL[k - 1], true);
    html += barCard('📍 Where', count(p, 'place'), k => PLACES[k] || esc(k));
    const ex = {}; p.forEach(e => (e.extras || []).forEach(x => (ex[x] = (ex[x] || 0) + 1)));
    html += barCard('🎁 Bonus details', ex, k => EXTRAS[k] || esc(k));
    const dow = {}; p.forEach(e => { const k = parseWhen(e.when).getDay(); dow[k] = (dow[k] || 0) + 1; });
    html += barCard('📅 Favorite poop days', dow, k => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][k], true);
    el.innerHTML = html;
  }

  function count(list, key) {
    const c = {};
    list.forEach(e => { if (e[key] != null) c[e[key]] = (c[e[key]] || 0) + 1; });
    return c;
  }
  function barCard(title, c, label, sortByKey) {
    const keys = Object.keys(c); if (!keys.length) return '';
    keys.sort(sortByKey ? (a, b) => a - b : (a, b) => c[b] - c[a]);
    const max = Math.max(...Object.values(c));
    return `<div class="card"><h2>${title}</h2><div class="bars">${keys.map(k =>
      `<div class="bar-row"><span>${label(k)}</span><div class="bar" style="width:${(c[k] / max) * 100}%"></div><span>${c[k]}</span></div>`).join('')}</div></div>`;
  }

  function weightChart(pts) {
    const W = 600, H = 220, L = 40, R = 10, T = 10, B = 26;
    const xs = pts.map(([d]) => parseWhen(d).getTime()), ys = pts.map(([, w]) => w);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (y1 - y0 < 2) { y0 -= 1; y1 += 1; }
    const sx = x => L + ((x - x0) / (x1 - x0 || 1)) * (W - L - R);
    const sy = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
    const path = pts.map((_, i) => `${i ? 'L' : 'M'}${sx(xs[i]).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join('');
    const ticks = [y0, (y0 + y1) / 2, y1];
    const fmtD = t => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight over time">
      ${ticks.map(t => `<line class="axis" x1="${L}" x2="${W - R}" y1="${sy(t)}" y2="${sy(t)}"/><text x="${L - 6}" y="${sy(t) + 4}" text-anchor="end">${Math.round(t)}</text>`).join('')}
      <path class="line" d="${path}"/>
      ${pts.length <= 60 ? xs.map((x, i) => `<circle class="pt" cx="${sx(x)}" cy="${sy(ys[i])}" r="3"><title>${fmtD(x)}: ${fmt1(ys[i])} lbs</title></circle>`).join('') : ''}
      <text x="${L}" y="${H - 6}">${fmtD(x0)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${fmtD(x1)}</text>
    </svg>
    <p>${fmt1(ys[0])} → ${fmt1(ys[ys.length - 1])} lbs (${ys[ys.length - 1] - ys[0] <= 0 ? '−' : '+'}${fmt1(Math.abs(ys[ys.length - 1] - ys[0]))})</p>`;
  }

  // ---------- backup ----------
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const stamp = () => new Date().toISOString().slice(0, 10);
  $('#export-btn').addEventListener('click', () =>
    download(`poop-diary-${stamp()}.json`, JSON.stringify({ app: 'poop-diary', version: 1, exportedAt: new Date().toISOString(), entries }, null, 2), 'application/json'));
  $('#export-csv-btn').addEventListener('click', () => {
    const cols = ['when', 'kind', 'size', 'bristol', 'color', 'smell', 'effort', 'fill', 'pieces', 'minutes', 'place', 'extras', 'before', 'after', 'drop', 'shot', 'dose', 'notes'];
    const q = v => v == null ? '' : Array.isArray(v) ? v.join(' ') : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
    download(`poop-diary-${stamp()}.csv`, [cols.join(',')].concat(entries.map(e => cols.map(c => q(e[c])).join(','))).join('\n'), 'text/csv');
  });
  $('#import-file').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      const incoming = Array.isArray(data) ? data : data.entries;
      if (!Array.isArray(incoming)) throw new Error('bad file');
      merge(incoming);
    } catch { toast('That file did not look like a Poop Diary backup 🤨'); }
    ev.target.value = '';
  });
  function merge(incoming) {
    const map = new Map(entries.map(e => [e.id, e]));
    let added = 0;
    incoming.forEach(e => { if (e && e.when) { if (!map.has(e.id)) added++; map.set(e.id || uid(), { ...e, id: e.id || uid() }); } });
    entries = [...map.values()]; save(entries); renderStreak();
    toast(`Imported ${added} new entr${added === 1 ? 'y' : 'ies'} 📥`);
  }

  // ---------- Notes import ----------
  let pendingImport = [];
  $('#notes-preview-btn').addEventListener('click', () => {
    pendingImport = window.PoopImporter.parse($('#notes-import').value);
    const box = $('#notes-preview');
    if (!pendingImport.length) { box.innerHTML = '<p>Could not find any dated entries in that text. Each entry should start with a date.</p>'; return; }
    box.innerHTML = `<p>Found <b>${pendingImport.length}</b> entries. Check a few, then import.</p>
      <div class="actions"><button type="button" id="notes-commit" class="primary">Import ${pendingImport.length} entries</button></div>
      ${pendingImport.slice(0, 50).map(e => `<div class="preview-item"><b>${esc(e.when.replace('T', ' '))}</b> ${e.kind === 'day' ? '📓' : '💩'} ${entryTags(e).map(t => `<span class="tag">${t}</span>`).join(' ')}<pre>${esc(e.notes.slice(0, 200))}${e.notes.length > 200 ? '…' : ''}</pre></div>`).join('')}`;
    $('#notes-commit').addEventListener('click', () => {
      merge(pendingImport); pendingImport = [];
      box.innerHTML = ''; $('#notes-import').value = '';
      confetti(['📥', '💩', '🎉']);
    });
  });

  $('#wipe-btn').addEventListener('click', ev => {
    const b = ev.currentTarget;
    if (!b.dataset.confirm) { b.dataset.confirm = '1'; b.textContent = 'Really? Tap again (export a backup first!)'; return; }
    entries = []; save(entries); renderStreak(); delete b.dataset.confirm; b.textContent = 'Delete everything';
    toast('Everything flushed 🌀');
  });

  // ---------- boot ----------
  resetForm();
  renderStreak();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
