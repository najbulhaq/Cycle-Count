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
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;margin-bottom:12px}
.cards div{background:#fff;border-radius:10px;padding:10px;font-size:12px;color:#4b5563}
.cards .tap{cursor:pointer;border:2px solid #2563eb}
.cards b{display:block;font-size:22px;color:#111827}
.chips{display:flex;gap:6px;overflow-x:auto;margin-bottom:8px}.chips button{white-space:nowrap;background:#e5e7eb}
.chips button.on{background:#1f2937;color:#fff}
.scroll{max-height:65vh}.scroll th{background:#1f2937;color:#fff}
.scroll td{max-width:260px;overflow:hidden;text-overflow:ellipsis}
td.g{background:#dcfce7}td.y{background:#fef9c3}td.o{background:#fde68a}td.r{background:#fee2e2}</style>`);
$('dTo').closest('.row').insertAdjacentHTML('afterend', '<label>Picker</label><select id="dPick"><option value="">All</option></select>');

let dash = null, view = 'Picker + Date', find = '', only = null;
/* Card tap: [table, column index, test] */
const DRILL = {
  'Racks Complete': ['Rack wise', 1, v => v === 'Complete'],
  'Racks Partial': ['Rack wise', 1, v => v === 'Partial'],
  'Racks Pending': ['Rack wise', 1, v => v === 'Pending'],
  'Bins Partial': ['Bin wise', 2, v => /^Partial/.test(v)],
  'Short Qty': ['Issues', 5, v => v === 'Short'],
  'Damage Qty': ['Issues', 5, v => v === 'Damage'],
  'Variance Qty': ['Bin wise', 11, v => Number(v) !== 0]
};
function openCard(name) {
  const [table, col, test] = DRILL[name];
  view = table; find = ''; only = { name, col, test };
  $('dFind').value = ''; drawTable();
  $('dTable').closest('.card').scrollIntoView({ behavior: 'smooth' });
}
function clearOnly() { only = null; drawTable(); }
const baseTab = showTab;
showTab = t => {
  baseTab(t === 'dash' ? 'info' : t);
  if (t === 'dash') { $('tabInfo').style.display = 'none'; $('tbInfo').className = ''; loadDash(); }
  $('tabDash').style.display = t === 'dash' ? 'block' : 'none';
  $('tbDash').className = t === 'dash' ? 'on' : '';
  document.querySelector('main').style.maxWidth = t === 'dash' ? '1400px' : '640px';
};
function loadDash() {
  $('dashOut').innerHTML = '<p class="muted">Loading…</p>';
  api('getDashboard', [{ from: $('dFrom').value, to: $('dTo').value, picker: $('dPick').value }]).then(d => {
    dash = d;
    const sel = $('dPick').value;
    $('dPick').innerHTML = '<option value="">All</option>' + d.names.map(n => `<option>${esc(n)}</option>`).join('');
    $('dPick').value = sel;
    const pct = n => d.bins ? n * 100 / d.bins : 0;
    $('dashOut').innerHTML = `<div class="card"><b>${pct(d.done).toFixed(1)}% complete (${d.done} of ${d.bins} bins)</b>
      <div class="meter"><i style="width:${pct(d.done)}%"></i><u style="width:${pct(d.partial)}%"></u></div>
      <span class="muted">Cards, rack aur bin = current status. Filter Picker+Date, Daily Log aur Issues par lagta hai.</span></div>
      <div class="cards">${d.cards.map(c => DRILL[c[0]] ? `<div class="tap" role="button" tabindex="0" onclick="openCard('${c[0]}')">${c[0]} ›<b>${esc(c[1])}</b></div>` : `<div>${c[0]}<b>${esc(c[1])}</b></div>`).join('')}</div>
      <div class="card"><div class="chips">${Object.keys(d.tables).map(k => `<button onclick="setView('${k}')">${k}</button>`).join('')}</div>
      <div class="searchrow"><input type="search" id="dFind" placeholder="Table me search (rack, bin, naam, status)" oninput="find=this.value;drawTable()">
      <button class="btn-sec" onclick="csv()">CSV</button></div><div id="dTable"></div></div>`;
    $('dFind').value = find;
    drawTable();
  }, e => { $('dashOut').innerHTML = `<p class="msg err">${esc(e.message)}</p>`; });
}
function setView(k) { view = k; find = ''; only = null; $('dFind').value = ''; drawTable(); }
function rowsNow() {
  const q = find.trim().toLowerCase();
  return dash.tables[view].rows.filter(r => (!only || only.test(String(r[only.col]))) && (!q || r.join(' ').toLowerCase().includes(q)));
}
function tone(c) {
  return /^Complete($| \()/.test(c) ? 'g' : /^Partial($| \()/.test(c) ? 'y' : /^Pending($| \()/.test(c) ? 'o' : /^Re-count/.test(c) ? 'r' : '';
}
function drawTable() {
  document.querySelectorAll('.chips button').forEach(b => b.className = b.textContent === view ? 'on' : '');
  const rows = rowsNow(), link = view === 'Picker + Date';
  $('dTable').innerHTML = (only ? `<p><b>${only.name}</b> ki detail <button class="btn-sec" onclick="clearOnly()">Sab dikhao ✕</button></p>` : '') + `<p class="muted">${rows.length} rows${rows.length > 300 ? ' (pehli 300 dikh rahi hain, CSV me sab)' : ''}${link ? '. Row par tap karo to us din ka Daily Log khulega.' : ''}</p>
    <div class="scroll"><table><tr>${dash.tables[view].head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>` +
    rows.slice(0, 300).map((r, i) => `<tr${link ? ` onclick="openDay(${i})"` : ''}>` +
      r.map(c => `<td class="${tone(String(c))}" title="${esc(c)}">${esc(c)}</td>`).join('') + '</tr>').join('') + '</table></div>';
}
function openDay(i) {
  const r = rowsNow()[i];
  view = 'Daily Log'; only = null; find = r[0] + ' ' + r[1]; $('dFind').value = find; drawTable();
}
function csv() {
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s) && isNaN(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const text = [dash.tables[view].head, ...rowsNow()].map(r => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' }));
  a.download = 'cc-' + view.replace(/\W+/g, '-') + '.csv';
  a.click();
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (auth) {
  $('login').remove();
  $('who').textContent = auth.user;
  if (auth.role === 'admin') $('tbDash').style.display = '';
  init();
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
