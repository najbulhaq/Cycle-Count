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
<label for="lu">Naam</label><input id="lu" autocomplete="username" required>
<label for="lp">PIN</label><input id="lp" type="password" inputmode="numeric" autocomplete="current-password" required>
<div id="lerr" class="muted" style="margin:10px 0"></div><button class="btn-pri">Login</button></form></div>`);
$('sub').insertAdjacentHTML('afterend', ' <small id="who"></small> <button type="button" onclick="logout()" style="float:right;padding:6px 10px">Logout</button>');
$('tbInfo').insertAdjacentHTML('afterend', `<button type="button" id="tbDash" style="display:none" onclick="showTab('dash')">📊 Dashboard</button>`);
$('tabCC').insertAdjacentHTML('beforebegin', `<div id="tabDash" style="display:none"><div class="card">
<div class="row"><div><label>From</label><input type="date" id="dFrom"></div><div><label>To</label><input type="date" id="dTo"></div></div>
<button type="button" class="btn-pri" style="margin-top:10px" onclick="loadDash()">Dashboard refresh karo</button></div><div id="dashOut"></div></div>`);

let auth = null;
try { auth = JSON.parse(localStorage.getItem('cc_auth')); } catch (e) {}

async function api(fn, args, cred = auth) {
  let j;
  try {
    const r = await fetch(API_URL, { method: 'POST', body: JSON.stringify({ fn, args, user: cred.user, pin: cred.pin }) });
    j = await r.json();
  } catch (e) { throw new Error('Server se connect nahi hua. Internet aur API URL check karo.'); }
  if (!j.ok) throw new Error(j.error);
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
  const cred = { user: $('lu').value.trim(), pin: $('lp').value.trim() };
  $('lerr').textContent = 'Check ho raha hai…';
  try {
    const u = await api('login', [], cred);
    localStorage.setItem('cc_auth', JSON.stringify({ ...cred, user: u.name, role: u.role }));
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
$('tabDash').innerHTML = '<div id="dashOut"></div>';

/* Card: [table, date column, filter column, test, dikhane wale columns] */
const DRILL = {
  'Picker Wise Details': ['Picker + Date', 0, 0, null, [0, 1, 2, 5, 4, 7, 12, 13, 14]],
  'New SKU / Qty Badhi': ['Changes', 7],
  'Total Racks': ['Rack wise', 5],
  'Racks Complete': ['Rack wise', 5, 1, v => v === 'Complete'],
  'Racks Partial': ['Rack wise', 5, 1, v => v === 'Partial'],
  'Racks Pending': ['Rack wise', 5, 1, v => v === 'Pending'],
  'Total Bins': ['Bin wise', 13],
  'Bins Partial': ['Bin wise', 13, 2, v => /^Partial/.test(v)],
  'Short Qty': ['Issues', 0, 5, v => v === 'Short'],
  'Damage Qty': ['Issues', 0, 5, v => v === 'Damage'],
  'Sold Qty': ['Issues', 0, 5, v => v === 'Sold'],
  'Variance Qty': ['Bin wise', 13, 11, v => Number(v) !== 0]
};
let dash = null, open_ = null;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const baseTab = showTab;
showTab = t => {
  if (t !== 'dash') return baseTab(t);
  $('tabCC').style.display = $('tabInfo').style.display = 'none';
  $('tabDash').style.display = 'block';
  document.querySelector('main').style.maxWidth = '1400px';
  loadDash();
};
function loadDash() {
  $('dashOut').innerHTML = '<p class="muted">Loading…</p>';
  api('getDashboard', [{}]).then(d => { dash = d; home(); },
    e => { $('dashOut').innerHTML = `<p class="msg err">${esc(e.message)}</p><button class="btn-sec" onclick="loadDash()">Dobara try karo</button>`; });
}
function home() {
  open_ = null;
  const pct = n => d.bins ? n * 100 / d.bins : 0, d = dash;
  const cards = [['Picker Wise Details', new Set(d.tables['Picker + Date'].rows.map(r => r[1])).size],
    ['New SKU / Qty Badhi', d.tables.Changes.rows.length], ...d.cards];
  $('dashOut').innerHTML = `<div class="card"><b>${pct(d.done).toFixed(1)}% complete (${d.done} of ${d.bins} bins)</b>
    <div class="meter"><i style="width:${pct(d.done)}%"></i><u style="width:${pct(d.partial)}%"></u></div>
    <button class="btn-sec" onclick="loadDash()">⟳ Refresh</button></div>
    <div class="cards">${cards.map(c => DRILL[c[0]]
      ? `<div class="tap" role="button" tabindex="0" onclick="openCard('${c[0]}')">${c[0]} ›<b>${esc(c[1])}</b></div>`
      : `<div>${c[0]}<b>${esc(c[1])}</b></div>`).join('')}</div>`;
}
function openCard(name) {
  open_ = name;
  $('dashOut').innerHTML = `<div class="card"><div class="bar"><button class="btn-sec" onclick="home()">← Back</button><b>${name}</b>
    <button class="btn-sec" onclick="csv()">CSV</button></div>
    <div class="row"><div><label>Date select karo</label><input type="date" id="dDay" onchange="drawTable()"></div>
    <div><label>Search</label><input type="search" id="dFind" placeholder="naam, rack, bin, SKU" oninput="drawTable()"></div></div>
    <button class="btn-sec" style="margin-top:8px" onclick="$('dDay').value='';drawTable()">Sab dates</button><div id="dTable"></div></div>`;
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
  $('dTable').innerHTML = `<p class="muted">${v.rows.length} rows${v.rows.length > 300 ? ' (pehli 300, CSV me sab)' : ''}</p>` + (v.rows.length
    ? `<div class="scroll"><table><tr>${v.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>` +
      v.rows.slice(0, 300).map(r => '<tr>' + r.map(c => `<td class="${tone(String(c))}" title="${esc(c)}">${esc(c)}</td>`).join('') + '</tr>').join('') + '</table></div>'
    : '<p class="muted">Koi data nahi.</p>');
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
if (auth) {
  $('login').remove();
  $('who').textContent = auth.user;
  if (auth.role === 'admin') {
    document.querySelector('.tabs').style.display = 'none';
    $('sub').textContent = 'Admin Dashboard';
    showTab('dash');
  } else init();
}

/* Pickers: sirf naam select, PIN sirf admin */
if (!auth) {
  $('lp').required = false;
  $('lp').placeholder = 'Sirf admin ke liye';
  api('getNames', [], {}).then(names => {
    const s = document.createElement('select');
    s.id = 'lu'; s.required = true;
    s.innerHTML = '<option value="">— Naam select karo —</option>' + names.map(n => `<option>${esc(n)}</option>`).join('');
    $('lu').replaceWith(s);
  }, e => { $('lerr').textContent = e.message; });
}
