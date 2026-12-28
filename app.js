/* ---------- Extra UI (aapke Index.html ke upar judta hai) ---------- */
document.title = 'Cycle Count';
document.head.insertAdjacentHTML('beforeend', `<link rel="manifest" href="manifest.json"><link rel="apple-touch-icon" href="icon-192.png">
<meta name="theme-color" content="#1f2937"><style>
#login{position:fixed;inset:0;background:#1f2937;z-index:20;display:flex;align-items:center;justify-content:center;padding:20px}
#login form{width:100%;max-width:340px}
.scroll{overflow:auto;max-height:360px}.scroll table{border-collapse:collapse;font-size:13px;width:100%}
.scroll th,.scroll td{padding:7px 8px;border-bottom:1px solid #e5e7eb;text-align:left;white-space:nowrap}
.scroll th{position:sticky;top:0;background:#fff}
.meter{display:flex;height:18px;background:#e5e7eb;margin:10px 0;border-radius:4px;overflow:hidden}
.meter i{background:#16a34a}.meter u{background:#f59e0b}</style>`);
document.body.insertAdjacentHTML('afterbegin', `<div id="login"><form class="card" onsubmit="login(event)">
<h2 style="margin:0">📦 Cycle Count</h2>
<label for="lu">Name</label><input id="lu" autocomplete="username" required>
<label for="lp">PIN</label><input id="lp" type="password" inputmode="numeric" autocomplete="current-password" required>
<div id="lerr" class="muted" style="margin:10px 0"></div><button class="btn-pri">Login</button></form></div>`);
$('sub').insertAdjacentHTML('afterend', ' <small id="who"></small> <button type="button" onclick="logout()" style="float:right;padding:6px 10px">Logout</button>');
$('tbInfo').insertAdjacentHTML('afterend', `<button type="button" id="tbDash" style="display:none" onclick="showTab('dash')">📊 Dashboard</button>`);
$('tabCC').insertAdjacentHTML('beforebegin', `<div id="tabDash" style="display:none"><div class="card">
<div class="row"><div><label>From</label><input type="date" id="dFrom"></div><div><label>To</label><input type="date" id="dTo"></div></div>
<button type="button" class="btn-pri" style="margin-top:10px" onclick="loadDash()">Refresh dashboard</button></div><div id="dashOut"></div></div>`);

let auth = null;
try { auth = JSON.parse(localStorage.getItem('cc_auth')); } catch (e) {}
if (auth && !auth.store) auth = null;

async function api(fn, args, cred = auth) {
  let j;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), fn === 'getDashboard' ? 150000 : 60000);
  try {
    const r = await fetch(API_URL, { method: 'POST', signal: stop.signal, body: JSON.stringify({ fn, args, store: cred.store, user: cred.user, pin: cred.pin }) });
    j = await r.json();
  } catch (e) {
    const again = fn === 'submitCount' ? ' Your count is kept on this phone. Press Submit again, it will not be saved twice.' : ' Check the internet connection and try again.';
    throw new Error((stop.signal.aborted ? 'No reply from the server.' : 'Could not connect to the server.') + again);
  } finally { clearTimeout(timer); }
  if (!j.ok) {
    // PIN badla ya naya laga: login screen par bhejo. Adhoora count phone me safe rehta hai.
    if (auth && cred === auth && /^(Wrong PIN|Enter your PIN|No PIN is set|Wrong name or PIN)/.test(j.error)) {
      try { sessionStorage.setItem('cc_msg', 'Please log in again with your PIN.'); } catch (e) {}
      logout();
    }
    throw new Error(j.error);
  }
  return j.data;
}
/* Purana google.script.run code bina badle chale */
window.google = { script: { get run() {
  let ok = () => {}, bad = () => {};
  const p = new Proxy({}, { get: (_, k) =>
    k === 'withSuccessHandler' ? f => (ok = f, p) :
    k === 'withFailureHandler' ? f => (bad = f, p) :
    (...a) => { api(k, a).then(ok, bad); } });
  return p;
} } };

function logout() { localStorage.removeItem('cc_auth'); location.reload(); }

async function login(ev) {
  ev.preventDefault();
  const cred = { store: $('ls').value.trim().toUpperCase(), user: $('lu').value.trim(), pin: $('lp').value.trim() };
  $('lerr').textContent = 'Checking…';
  try {
    const u = await api('login', [], cred);
    localStorage.setItem('cc_auth', JSON.stringify({ ...cred, user: u.name, role: u.role, title: u.title }));
    localStorage.setItem('cc_picker', u.name);
    location.reload();
  } catch (e) { $('lerr').textContent = e.message; }
}

/* ---------- Dashboard ---------- */
document.head.insertAdjacentHTML('beforeend', `<style>
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px;margin-bottom:12px}
.cards div{background:#fff;border-radius:14px;padding:18px 14px;min-height:112px;font-size:15px;color:#4b5563}
.cards b{display:block;font-size:34px;margin-top:8px;color:#111827}
.cards .tap{cursor:pointer;border:2px solid #2563eb}
.scroll{max-height:65vh}.scroll th{background:#1f2937;color:#fff}
.scroll td{max-width:320px;overflow:hidden;text-overflow:ellipsis}
td.g{background:#dcfce7}td.y{background:#fef9c3}td.o{background:#fde68a}td.r{background:#fee2e2}</style>`);
$('tabDash').innerHTML = '<div id="dashOut"></div><div id="monthOut"></div>';

/* Card: [table, date column, filter column, test, dikhane wale columns] */
const DRILL = {
  'Picker Wise Details': ['Picker + Date', 0, 0, null, [0, 1, 2, 5, 4, 7, 12, 13, 14]],
  'New SKU / Qty Increased': ['Changes', 7],
  'Total Racks': ['Rack wise', 5],
  'Racks Complete': ['Rack wise', 5, 1, v => v === 'Complete'],
  'Racks Partial': ['Rack wise', 5, 1, v => v === 'Partial'],
  'Racks Pending': ['Rack wise', 5, 1, v => v === 'Pending'],
  'Total Bins': ['Bin wise', 13, 2, v => !/not in Raw/.test(v)],
  'Quick Counts': ['Quick', 0],
  'Bins Complete': ['Bin wise', 13, 2, v => /^Complete/.test(v) && !/not in Raw/.test(v)],
  'Bins Pending': ['Bin wise', 13, 2, v => /^(Pending|Re-count)/.test(v)],
  'Bins Partial': ['Bin wise', 13, 2, v => /^Partial/.test(v)],
  'Short Qty': ['Issues', 0, 5, v => v === 'Short'],
  'Damage Qty': ['Issues', 0, 5, v => v === 'Damage'],
  'Sold Qty': ['Issues', 0, 5, v => v === 'Sold'],
  'Variance Qty': ['Bin wise', 13, 11, v => Number(v) !== 0]
};
/* Ye card dashboard par nahi dikhane. Number server se aate rehte hain, tables me kaam aate hain. */
const HIDE_CARDS = ['Sold Qty', 'Variance Qty', 'Not Avail SKUs'];
let dash = null, open_ = null, picked = '', stores = [];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const baseTab = showTab;
showTab = t => {
  if (t !== 'dash') return baseTab(t);
  $('tabCC').style.display = $('tabInfo').style.display = 'none';
  $('tabDash').style.display = 'block';
  document.querySelector('main').style.maxWidth = '1400px';
  loadMonths();
  loadDash();
};
function loadDash(fresh) {
  $('monthOut').innerHTML = '';
  const me = ++run; // sirf sabse naye store ka jawab dikhao
  $('dashOut').innerHTML = '<p class="muted">Loading…</p>';
  api('getDashboard', [{ store: picked, fresh: !!fresh }]).then(d => { if (me !== run) return; dash = d; home(); },
    e => { if (me !== run) return; $('dashOut').innerHTML = `<p class="msg err">${esc(e.message)}</p><button class="btn-sec" onclick="loadDash()">Try again</button>`; });
}
/* Raw Data kab badla: aaj nahi badla to orange */
function rawText(r) {
  if (!r) return '';
  return r.empty ? 'Empty' : r.first ? 'No change since ' + r.at : r.at;
}
function rawOld(r) { return r && (r.empty || r.first || !r.at.startsWith(r.today)); }
function home() {
  open_ = null;
  const pct = n => d.bins ? n * 100 / d.bins : 0, d = dash;
  const cards = [['Picker Wise Details', new Set(d.tables['Picker + Date'].rows.map(r => r[1])).size],
    ['New SKU / Qty Increased', d.tables.Changes.rows.length], ...d.cards.filter(c => !HIDE_CARDS.includes(c[0]))];
  $('dashOut').innerHTML = `<div class="card"><b>${d.round > 1 ? 'Round ' + d.round + ': ' : ''}${pct(d.done).toFixed(1)}% complete (${d.done} of ${d.bins} bins)</b>
    <div class="meter"><i style="width:${pct(d.done)}%"></i><u style="width:${pct(d.partial)}%"></u></div>
    ${d.raw ? `<p style="margin:8px 0;font-size:14px;color:${rawOld(d.raw) ? '#b45309' : '#15803d'}">${rawOld(d.raw) ? '⚠️' : '✅'} Raw Data last updated: <b>${esc(rawText(d.raw))}</b></p>` : ''}
    <button class="btn-sec" onclick="loadDash(true)">⟳ Refresh</button>${d.asOf ? ` <span class="muted">Data as of ${esc(d.asOf)}</span>` : ''}</div>
    <div class="cards">${cards.map(c => DRILL[c[0]]
      ? `<div class="tap" role="button" tabindex="0" onclick="openCard('${c[0]}')">${c[0]} ›<b>${esc(c[1])}</b></div>`
      : `<div>${c[0]}<b>${esc(c[1])}</b></div>`).join('')}</div>`;
  drawMonths();
}
/* ---------- Monthly CC % ---------- */
let months = null, monthErr = '';
function loadMonths() {
  api('getMonths', []).then(m => { months = m; monthErr = ''; }, e => { monthErr = e.message; }).then(() => {
    if (!open_ && (dash || !picked)) drawMonths();
  });
}
function drawMonths() {
  const all = auth.role === 'manager' && !picked, box = $('monthOut');
  if (!months && !monthErr) return;
  const when = m => MONTHS.indexOf(m.slice(0, 3)) + Number(m.slice(4)) * 12;
  const pc = (d, b) => b ? (d * 100 / b).toFixed(1) + '%' : '–';
  const list = (months || []).filter(x => !picked || x.code === picked);
  const rn = x => x.round > 1 ? ' (Round ' + x.round + ')' : '';
  const best = (m, c) => list.filter(y => y.month === m && y.code === c).sort((a, b) => b.pct - a.pct)[0];
  const names = [...new Set(list.map(x => x.month))].sort((a, b) => when(b) - when(a));
  let head, rows;
  if (all) {
    head = ['Store', ...names];
    rows = stores.map(s => [s.code + ' - ' + s.name, ...names.map(m => {
      const r = list.filter(y => y.month === m && y.code === s.code).sort((a, b) => a.round - b.round);
      return r.length ? r.map(x => (r.length > 1 || x.round > 1 ? 'R' + x.round + ': ' : '') + pc(x.done, x.bins)).join(' | ') : '–';
    })]);
    // TOTAL: har store ka sabse achha round, taaki ek store do baar na gine
    const sum = (m, k) => [...new Set(list.filter(y => y.month === m).map(y => y.code))].reduce((t, c) => t + best(m, c)[k], 0);
    rows.push(['TOTAL', ...names.map(m => pc(sum(m, 'done'), sum(m, 'bins')))]);
  } else {
    head = ['Month', 'CC %', 'Accuracy', 'Bins Complete', 'Total Bins', 'Short', 'Damage', 'Sold', 'Variance'];
    rows = names.flatMap(m => list.filter(x => x.month === m).sort((a, b) => b.round - a.round)).map(x => [x.month + (list.some(y => y.month === x.month && y.round > 1) ? ' (Round ' + x.round + ')' : ''), pc(x.done, x.bins), x.acc ? x.acc + '%' : '–', x.done, x.bins, x.sq, x.dq, x.soq, x.varQ]);
    if (dash) {
      const c = Object.fromEntries(dash.cards);
      rows.unshift(['Current' + rn(dash), pc(dash.done, dash.bins), c['Stock Accuracy %'] || '–', dash.done, dash.bins, c['Short Qty'], c['Damage Qty'], c['Sold Qty'], c['Variance Qty']]);
    }
  }
  box.innerHTML = `<div class="card"><b>📅 Monthly CC %</b>` + (monthErr ? `<p class="msg err">${esc(monthErr)}</p>` :
    (names.length ? '' : '<p class="muted">No month has been closed yet. When a month is closed, its % will be shown here.</p>') +
    (names.length || !all ? `<div class="scroll" style="margin-top:8px"><table><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${
      rows.map(r => `<tr${r[0] === 'TOTAL' ? ' style="font-weight:700;background:#e5e7eb"' : ''}>${r.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table></div>` : '')) + '</div>';
}
function openCard(name) {
  open_ = name;
  $('monthOut').innerHTML = '';
  $('dashOut').innerHTML = `<div class="card"><div class="bar"><button class="btn-sec" onclick="home()">← Back</button><b>${name}</b>
    <button class="btn-sec" onclick="csv()">CSV</button></div>
    <div class="row"><div><label>Select date</label><input type="date" id="dDay" onchange="drawTable()"></div>
    <div><label>Search</label><input type="search" id="dFind" placeholder="name, rack, bin, SKU" oninput="drawTable()"></div></div>
    <button class="btn-sec" style="margin-top:8px" onclick="$('dDay').value='';drawTable()">All dates</button><div id="dTable"></div></div>`;
  drawTable();
  window.scrollTo(0, 0);
}
function view() {
  const [key, dateCol, col, test, cols] = DRILL[open_], t = dash.tables[key];
  const p = $('dDay').value.split('-');
  const day = p.length === 3 ? p[2] + '-' + MONTHS[p[1] - 1] + '-' + p[0] : '';
  const q = $('dFind').value.trim().toLowerCase();
  const stamp = v => Date.parse(String(v).replace(/-/g, ' ')) || 0;
  const rows = t.rows.filter(r => (!test || test(String(r[col]))) && (!day || r[dateCol] === day))
    .sort((a, b) => stamp(b[dateCol]) - stamp(a[dateCol]))
    .map(r => cols ? cols.map(i => r[i]) : r)
    .filter(r => !q || r.join(' ').toLowerCase().includes(q));
  return { head: cols ? ['Date', 'Picker', 'Total Racks', 'Total Bins', 'Partial Racks', 'Partial Bins', 'Short', 'Damage', 'Sold'] : t.head, rows };
}
function tone(c) {
  return /^Complete($| \()/.test(c) ? 'g' : /^Partial($| \()/.test(c) ? 'y' : /^Pending($| \()/.test(c) ? 'o' : /^Re-count/.test(c) ? 'r' : '';
}
function drawTable() {
  const v = view();
  $('dTable').innerHTML = `<p class="muted">${v.rows.length} rows${v.rows.length > 300 ? ' (showing first 300, CSV has all)' : ''}</p>` + (v.rows.length
    ? `<div class="scroll"><table><tr>${v.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>` +
      v.rows.slice(0, 300).map(r => '<tr>' + r.map(c => `<td class="${tone(String(c))}" title="${esc(c)}">${esc(c)}</td>`).join('') + '</tr>').join('') + '</table></div>'
    : '<p class="muted">No data.</p>');
}
function csv() {
  const v = view();
  const q = x => { let s = String(x ?? ''); if (/^[=+\-@]/.test(s) && isNaN(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [v.head, ...v.rows].map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = 'cc-' + open_.replace(/\W+/g, '-') + '.csv';
  a.click();
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
/* ---------- Manager: store selector ---------- */
function managerStart() {
  $('tabDash').insertAdjacentHTML('afterbegin', '<div class="card"><label>Select store</label><select id="dStore" onchange="pickStore(this.value)"></select></div>');
  $('tabCC').style.display = $('tabInfo').style.display = 'none';
  $('tabDash').style.display = 'block';
  document.querySelector('main').style.maxWidth = '1400px';
  api('getStores', []).then(list => {
    stores = list;
    if (list.length) loadMonths();
    if (!list.length) {
      $('dStore').parentNode.remove();
      $('dashOut').innerHTML = '<p class="msg err">No store found for your name. Ask the admin to check the Manager tab and the Sheet ID in the Store tab.</p>';
      return;
    }
    if (list.length === 1) { // store manager: selector ki zaroorat nahi
      $('dStore').parentNode.innerHTML = `<b>${esc(list[0].code)} - ${esc(list[0].name)}</b>`;
      picked = list[0].code;
      return loadDash();
    }
    $('dStore').innerHTML = '<option value="">All stores</option>' + list.map(s => `<option value="${esc(s.code)}">${esc(s.code)} - ${esc(s.name)}</option>`).join('');
    pickStore('');
  }, e => { $('dashOut').innerHTML = `<p class="msg err">${esc(e.message)}</p>`; });
}
function pickStore(code) {
  picked = code;
  open_ = dash = null;
  $('dStore').value = code;
  if (code) loadDash(); else allStores();
}
let run = 0;
async function allStores(fresh) {
  const me = ++run;
  drawMonths();
  $('dashOut').innerHTML = `<div class="card"><b>All stores</b> <button class="btn-sec" style="float:right" onclick="allStores(true)">⟳ Refresh</button><p class="muted" id="prog"></p><div class="scroll"><table id="allT"><tr>${
    ['Store', 'Bins', 'Complete', '% Done', 'Short', 'Damage', 'Sold', 'Variance', 'New SKU / Qty', 'Accuracy', 'Raw Data updated'].map(h => `<th>${h}</th>`).join('')}</tr></table></div></div>`;
  const sum = Array(8).fill(0), list = stores.slice();
  let failed = 0, next = 0, done = 0;
  const accSum = { sys: 0, short: 0 };
  const live = () => me === run && !picked && $('allT');
  $('allT').insertAdjacentHTML('beforeend', list.map((s, i) => `<tr id="as${i}" onclick="pickStore('${esc(s.code)}')"><td>${esc(s.code)} - ${esc(s.name)}</td><td colspan="10" class="muted">Loading…</td></tr>`).join(''));
  const one = async i => {
    let cells, raw = null, acc = '–';
    try {
      const d = await api('getDashboard', [{ store: list[i].code, light: true, fresh: !!fresh }]), c = Object.fromEntries(d.cards);
      cells = [d.bins, d.done, (d.bins ? d.done * 100 / d.bins : 0).toFixed(1) + '%' + (d.round > 1 ? ' (R' + d.round + ')' : ''), c['Short Qty'], c['Damage Qty'], c['Sold Qty'], c['Variance Qty'],
        d.changes == null ? d.tables.Changes.rows.length : d.changes];
      raw = d.raw;
      if (d.acc && d.acc.sys) { acc = c['Stock Accuracy %']; accSum.sys += d.acc.sys; accSum.short += d.acc.short; }
      cells.forEach((v, k) => { sum[k] += Number(v) || 0; });
    } catch (e) { cells = [e.message]; failed++; }
    if (!live()) return;
    $('as' + i).innerHTML = `<td>${esc(list[i].code)} - ${esc(list[i].name)}</td>${cells.map(v => `<td>${esc(v)}</td>`).join('')}${raw ? `<td>${esc(acc)}</td><td class="${rawOld(raw) ? 'o' : 'g'}">${esc(rawText(raw))}</td>` : ''}`;
    $('prog').textContent = `Loading ${++done}/${list.length}… tap a row to open the store`;
  };
  // Ek saath 4 stores, taaki table jaldi bhare
  await Promise.all([1, 2, 3, 4].map(async () => { while (next < list.length && live()) await one(next++); }));
  if (!live()) return;
  sum[2] = (sum[0] ? sum[1] * 100 / sum[0] : 0).toFixed(1) + '%';
  $('allT').insertAdjacentHTML('beforeend', `<tr style="font-weight:700;background:#e5e7eb"><td>TOTAL</td>${sum.map(v => `<td>${esc(v)}</td>`).join('')}<td>${accSum.sys ? (Math.floor((accSum.sys - accSum.short) * 1000 / accSum.sys) / 10).toFixed(1) + '%' : '–'}</td><td></td></tr>`);
  $('prog').textContent = `${stores.length} stores. Tap a row to open the store.` + (failed ? ` ${failed} store(s) did not load and are not in TOTAL.` : '');
}

if (auth) {
  $('login').remove();
  $('who').textContent = auth.user;
  if (auth.role === 'manager') {
    document.querySelector('.tabs').style.display = 'none';
    $('sub').textContent = (auth.title || 'Manager') + ' Dashboard';
    managerStart();
  } else if (auth.role === 'admin') {
    document.querySelector('.tabs').style.display = 'none';
    $('sub').textContent = 'Admin Dashboard';
    showTab('dash');
  } else init();
}

/* Login: Picker = store code + naam, Manager = naam + PIN */
function loginMode(m) {
  const mgr = m === 'manager', old = $('lu');
  $('lmP').className = mgr ? 'btn-sec' : 'btn-pri';
  $('lmM').className = mgr ? 'btn-pri' : 'btn-sec';
  $('lsBox').style.display = mgr ? 'none' : 'block';
  $('ls').value = mgr ? 'HO' : '';
  $('lp').value = $('lerr').textContent = '';
  $('lp').required = true;
  $('lp').placeholder = 'Your PIN';
  const el = document.createElement(mgr ? 'input' : 'select');
  el.id = 'lu'; el.required = true;
  if (mgr) { el.autocomplete = 'username'; el.placeholder = 'Enter your name'; }
  old.replaceWith(el);
  if (!mgr) setNames([]);
}
function setNames(names) {
  $('lu').innerHTML = '<option value="">— Select name —</option>' + names.map(n => `<option>${esc(n)}</option>`).join('');
}
if (!auth) {
  $('lu').closest('form').querySelector('label').insertAdjacentHTML('beforebegin', `<div class="row" style="margin-top:12px">
<button type="button" id="lmP" style="flex:1;width:auto;padding:11px;font-size:15px" onclick="loginMode('picker')">Picker</button>
<button type="button" id="lmM" style="flex:1;width:auto;padding:11px;font-size:15px" onclick="loginMode('manager')">Manager</button></div>
<div id="lsBox"><label for="ls">Store code</label><input id="ls" required autocapitalize="characters"></div>`);
  loginMode('picker');
  try { $('lerr').textContent = sessionStorage.getItem('cc_msg') || ''; sessionStorage.removeItem('cc_msg'); } catch (e) {}
  $('ls').onchange = () => {
    const code = $('ls').value.trim();
    if (!code) return;
    if (code.toUpperCase() === 'HO') return loginMode('manager');
    const same = () => $('ls').value.trim() === code; // purana jawab ignore
    $('lerr').textContent = 'Loading names…';
    api('getNames', [], { store: code }).then(n => { if (same()) { setNames(n); $('lerr').textContent = ''; } },
      e => { if (same()) { setNames([]); $('lerr').textContent = e.message; } });
  };
}
