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
let dash = null;
const baseTab = showTab;
showTab = t => {
  baseTab(t === 'dash' ? 'info' : t);
  if (t === 'dash') { $('tabInfo').style.display = 'none'; $('tbInfo').className = ''; loadDash(); }
  $('tabDash').style.display = t === 'dash' ? 'block' : 'none';
  $('tbDash').className = t === 'dash' ? 'on' : '';
};
const HEAD = {
  pickers: ['Date', 'Picker', 'Bins', 'SKUs', 'Short', 'Damage', 'Sold', 'Minutes'],
  racks: ['Rack', 'Status', 'Bins done', 'Last CC'],
  issues: ['Date', 'Picker', 'Bin', 'SKU code', 'SKU name', 'Type', 'Qty', 'Remarks']
};
function table(key, title) {
  const rows = dash[key];
  return `<div class="card"><div class="bar"><b>${title}</b><button class="btn-sec" onclick="csv('${key}')">Download CSV</button></div>
    <div class="scroll">${rows.length ? '<table><tr>' + HEAD[key].map(h => `<th>${h}</th>`).join('') + '</tr>' +
      rows.map(r => '<tr>' + r.map(c => `<td>${esc(c)}</td>`).join('') + '</tr>').join('') + '</table>'
      : '<p class="muted">Is date range me koi data nahi.</p>'}</div></div>`;
}
function loadDash() {
  $('dashOut').innerHTML = '<p class="muted">Loading…</p>';
  api('getDashboard', [{ from: $('dFrom').value, to: $('dTo').value }]).then(d => {
    dash = d;
    const pct = n => d.bins ? n * 100 / d.bins : 0;
    $('dashOut').innerHTML = `<div class="card"><b>${d.done} of ${d.bins} bins complete (${pct(d.done).toFixed(1)}%)</b>
      <div class="meter"><i style="width:${pct(d.done)}%"></i><u style="width:${pct(d.partial)}%"></u></div>
      <span class="muted">${d.partial} partial, ${d.bins - d.done - d.partial} pending. Ye current status hai.</span></div>` +
      table('pickers', 'Picker wise') + table('racks', 'Rack status') + table('issues', 'Short, damage, sold');
  }, e => { $('dashOut').innerHTML = `<p class="msg err">${esc(e.message)}</p>`; });
}
function csv(key) {
  const q = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const text = [HEAD[key], ...dash[key]].map(r => r.map(q).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' }));
  a.download = 'cc-' + key + '.csv';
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
