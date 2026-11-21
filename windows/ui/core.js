// Vela: shared helpers, categories, navigation, live stats and the command palette.
// Each category page lives in ui/pages/<id>.js and registers itself in PAGES.

const TOKEN = new URLSearchParams(location.search).get('t');
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KB = 1024, MB = KB * 1024, GB = MB * 1024;

function fmt(b) {
  if (b == null) return '–';
  if (b < KB) return `${b} B`;
  const u = ['KB', 'MB', 'GB', 'TB']; let i = -1;
  do { b /= 1024; i++; } while (b >= 1024 && i < u.length - 1);
  return `${b < 10 && i > 0 ? b.toFixed(1) : Math.round(b)} ${u[i]}`;
}
const pct = (a, b) => (b ? Math.max(0, Math.min(100, (a / b) * 100)) : 0);
function ago(iso) {
  if (!iso) return '';
  const d = (Date.now() - new Date(iso)) / 86400000;
  if (d < 1) return 'today'; if (d < 2) return 'yesterday'; if (d < 30) return `${Math.floor(d)} days ago`;
  if (d < 365) return `${Math.floor(d / 30)} mo ago`; return `${(d / 365).toFixed(1)} yr ago`;
}
function dur(s) { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60); return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`; }
const loadColor = (p) => p >= 85 ? 'var(--bad)' : p >= 70 ? '#f7b500' : 'var(--accent)';

async function api(p, body) {
  const r = await fetch('/api/' + p, { method: body ? 'POST' : 'GET', headers: { 'X-Token': TOKEN, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` }));
  if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

let toastT;
function toast(msg, ms = 4200) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }

function confirmBox(title, html, yes = 'OK', danger = false) {
  return new Promise((resolve) => {
    const d = $('#confirm');
    $('#cf-title').textContent = title; $('#cf-body').innerHTML = html;
    const y = $('#cf-yes'); y.textContent = yes;
    y.style.background = danger ? 'var(--bad)' : '';
    $('#cf-no').hidden = false;
    const done = (v) => { d.close(); y.onclick = $('#cf-no').onclick = null; resolve(v); };
    y.onclick = () => done(true); $('#cf-no').onclick = () => done(false); d.oncancel = () => done(false);
    d.showModal(); y.focus();
  });
}

// A message with only an OK button (for results too long for a toast).
function showResult(title, html) {
  const p = confirmBox(title, html, 'OK');
  $('#cf-no').hidden = true;
  return p;
}

const svg = (body) => `<svg class="i" viewBox="0 0 24 24">${body}</svg>`;
const ICON = {
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  warn: svg('<path d="M12 7v6"/><path d="M12 17h.01"/>'),
  info: svg('<path d="M12 11v6"/><path d="M12 7h.01"/>'),
  x: svg('<path d="M7 7l10 10M17 7 7 17"/>'),
  folder: '<svg class="i folder" viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  bolt: svg('<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>'),
  shield: svg('<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>'),
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  broom: svg('<path d="M19 3 11 11"/><path d="M8.5 10.5 13.5 15.5"/><path d="M8.5 10.5c-3 1-4.5 3-5.5 9.5 6.5-1 8.5-2.5 9.5-5.5"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
  home: svg('<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'),
  back: svg('<path d="M15 6l-6 6 6 6"/>'),
  open: svg('<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'),
  drive: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 14h18"/><circle cx="17" cy="16.5" r=".6" fill="currentColor"/>'),
  rocket: svg('<path d="M5 19c1-3 2-4 4-5"/><path d="M14 4c3 0 6 3 6 6-2 3-5 6-9 7l-4-4c1-4 4-7 7-9z"/><circle cx="14.5" cy="9.5" r="1.5"/>'),
  gauge: svg('<path d="M12 13l4-4"/><path d="M4.9 19a9 9 0 1 1 14.2 0"/>'),
  pulse: svg('<path d="M3 12h4l3-7 4 14 3-7h4"/>'),
  wrench: svg('<path d="M14.5 6.5a4 4 0 0 0-5.3 5.1L4 16.8 7.2 20l5.2-5.2a4 4 0 0 0 5.1-5.3l-2.4 2.4-2.6-.7-.7-2.6z"/>'),
  sliders: svg('<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>'),
  apps: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><path d="M16.75 13.5v6.5M13.5 16.75H20"/>'),
  trash: svg('<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5.5M14 11v5.5"/>'),
  spark: svg('<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>'),
  log: svg('<path d="M7 4h10a1 1 0 0 1 1 1v15l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1z"/><path d="M9 9h6M9 13h4"/>'),
  bluetooth: svg('<path d="M7 7.5l10 9-5 4.5V3l5 4.5-10 9"/>'),
  monitor: svg('<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8M12 16v4"/>'),
  moon: svg('<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  plug: svg('<path d="M9 3v4M15 3v4"/><path d="M7 7h10v4a5 5 0 0 1-10 0z"/><path d="M12 16v5"/>'),
  update: svg('<path d="M4 12a8 8 0 0 1 13.7-5.7L20 8.5"/><path d="M20 4v4.5h-4.5"/><path d="M20 12a8 8 0 0 1-13.7 5.7L4 15.5"/><path d="M4 20v-4.5h4.5"/>'),
};
const LEVEL_ICON = { bad: ICON.x, warn: ICON.warn, info: ICON.info, good: ICON.check };

// The tools Vela offers. `soon` ones show their plan until they are built.
const CATS = [
  { id: 'storage', name: 'Storage Cleaner', icon: ICON.drive, color: '#0078d4', desc: 'Clear caches, temp files and build output. Find large files.' },
  { id: 'booster', name: 'Booster', icon: ICON.bolt, color: '#d35400', desc: 'One-click boost, startup apps and performance settings.' },
  { id: 'running', name: 'Running Apps', icon: ICON.pulse, color: '#8764b8', desc: 'See what is using your memory and end apps you do not need.' },
  { id: 'fixers', name: 'Fixers', icon: ICON.wrench, color: '#038387', desc: 'One-click fixes for common Windows problems.' },
  { id: 'controller', name: 'Controller', icon: ICON.sliders, color: '#4f6bed', desc: 'Volume, brightness, Wi-Fi, dark mode and power in one place.', soon: true },
  { id: 'opener', name: 'App Opener', icon: ICON.apps, color: '#107c10', desc: 'Find and open any app. Open a set of apps together.', soon: true },
  { id: 'uninstaller', name: 'App Uninstaller', icon: ICON.trash, color: '#c239b3', desc: 'Remove apps in bulk and clean up what they leave behind.', soon: true },
  { id: 'assistant', name: 'AI Assistant', icon: ICON.spark, color: 'linear-gradient(135deg, #0078d4, #8854ff)', desc: 'Ask in plain words. Vela suggests fixes you approve.', soon: true },
];
const cat = (id) => CATS.find((c) => c.id === id);
const chip = (c, cls = '') => `<span class="chip ${cls}" style="--c:${c.color}">${c.icon}</span>`;

// Header for a category page: breadcrumb, icon, title, one-line summary.
function pageHead(id, lede) {
  const c = cat(id);
  return `<div class="crumb"><button class="link" onclick="go('home')">Home</button><span>›</span><span>${esc(c.name)}</span></div>
    <div class="phead">${chip(c, 'lg')}<div><h1>${esc(c.name)}</h1><p class="lede">${lede}</p></div></div>`;
}

// ---------- admin ----------
let IS_ADMIN = false;
function setAdmin(v) {
  IS_ADMIN = v;
  $('#who').textContent = v ? 'Administrator' : 'Device helper';
  $('#elevate').hidden = v;
}
async function elevate() {
  const ok = await confirmBox('Run as administrator?', '<p>Windows will ask for permission. Vela then reopens with access to system temp files, update caches, the standby memory cache, hibernation and startup apps installed for all users.</p>', 'Continue');
  if (!ok) return;
  try { await api('elevate', {}); document.body.innerHTML = '<div class="empty" style="padding:80px 20px"><h2 style="justify-content:center">Reopening as administrator…</h2><p>You can close this window.</p></div>'; }
  catch (e) { toast(e.message); }
}
function adminBanner(what) {
  return IS_ADMIN ? '' : `<div class="banner"><span>${ICON.shield}</span><div class="grow">${what}</div><button class="btn sm" onclick="elevate()">Run as administrator</button></div>`;
}

// ---------- navigation ----------
// Routes are "page" or "page/tab" in the URL hash, so Back works.
// A page registers { load(tab), tab(t) } in PAGES. loaded[p] === false means
// "something changed elsewhere, reload on the next visit".
const PAGES = {};
const loaded = {};
let page = 'home';

function go(route) {
  if (('#' + route) === location.hash) route_(); else location.hash = route;
}
function route_() {
  let [p, tab] = (location.hash.slice(1) || 'home').split('/');
  if (!PAGES[p]) p = 'home';
  page = p;
  $$('.navb').forEach((b) => b.classList.toggle('on', b.dataset.page === p));
  $$('main > section').forEach((s) => (s.hidden = s.id !== 'p-' + p));
  if (loaded[p] === false) delete loaded[p];
  if (!loaded[p]) { loaded[p] = true; PAGES[p].load(tab); }
  else if (tab && PAGES[p].tab) PAGES[p].tab(tab);
  else PAGES[p].show?.();
  if (typeof dock === 'function') dock();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route_);

function buildNav() {
  const b = (id, name, icon, color, soon) => `<button class="navb${soon ? ' soon' : ''}" data-page="${id}" title="${esc(name)}${soon ? ' (coming soon)' : ''}">
    <span class="chip" style="--c:${color}">${icon}</span><span class="lbl">${esc(name)}</span><span class="badge info" id="nb-${id}"></span></button>`;
  $('#nav').innerHTML = b('home', 'Home', ICON.home, 'var(--muted)')
    + '<div class="navsec">Tools</div>' + CATS.filter((c) => !c.soon).map((c) => b(c.id, c.name, c.icon, c.color)).join('')
    + '<div class="navsec">Coming soon</div>' + CATS.filter((c) => c.soon).map((c) => b(c.id, c.name, c.icon, c.color, true)).join('');
  $$('.navb').forEach((x) => (x.onclick = () => go(x.dataset.page)));
  $$('.navb .badge').forEach((x) => (x.hidden = true));
}
function navBadge(id, text, level = 'info') {
  const el = $('#nb-' + id); if (!el) return;
  el.hidden = !text; el.textContent = text; el.className = 'badge ' + level;
}

// ---------- live stats ----------
const liveHooks = [];
async function live() {
  try {
    const s = await api('live');
    $('#l-cpu').style.width = s.cpu + '%'; $('#l-cpu-t').textContent = s.cpu + '%'; $('#l-cpu').style.background = loadColor(s.cpu);
    $('#l-ram').style.width = s.mem.load + '%'; $('#l-ram-t').textContent = s.mem.load + '%'; $('#l-ram').style.background = loadColor(s.mem.load);
    navBadge('running', s.mem.load + '%', s.mem.load >= 85 ? 'bad' : s.mem.load >= 70 ? 'warn' : 'info');
    for (const f of liveHooks) f(s);
  } catch {}
}

// ---------- command palette (Ctrl+K) ----------
// Pages register commands with addCommands(); each is
// { group, name, note?, icon, color?, keys?, run() }.
const COMMANDS = [];
function addCommands(list) { COMMANDS.push(...list); }

let palSel = 0, palList = [];
function openPalette() {
  const d = $('#palette');
  if (d.open) return;
  $('#pal-q').value = '';
  renderPalette();
  d.showModal();
  $('#pal-q').focus();
}
function renderPalette() {
  const q = $('#pal-q').value.trim().toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  palList = COMMANDS.filter((c) => {
    const hay = `${c.name} ${c.note || ''} ${c.group} ${c.keys || ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  palSel = Math.min(palSel, Math.max(0, palList.length - 1));
  if (!q) palSel = 0;
  let html = '', grp = '';
  palList.forEach((c, k) => {
    if (c.group !== grp) { grp = c.group; html += `<div class="group">${esc(grp)}</div>`; }
    html += `<div class="it${k === palSel ? ' on' : ''}" data-k="${k}"><span class="chip" style="--c:${c.color || 'var(--muted)'}">${c.icon}</span>
      <div class="t">${esc(c.name)}${c.note ? `<small>${esc(c.note)}</small>` : ''}</div><kbd>Enter</kbd></div>`;
  });
  $('#pal-res').innerHTML = html || '<div class="empty">Nothing matches. Try “clean”, “memory” or “startup”.</div>';
  $$('#pal-res .it').forEach((el) => {
    el.onmousemove = () => { if (palSel !== +el.dataset.k) { palSel = +el.dataset.k; markPalette(); } };
    el.onclick = () => runPalette(+el.dataset.k);
  });
}
function markPalette() {
  $$('#pal-res .it').forEach((el) => el.classList.toggle('on', +el.dataset.k === palSel));
  $(`#pal-res .it[data-k="${palSel}"]`)?.scrollIntoView({ block: 'nearest' });
}
function runPalette(k) {
  const c = palList[k]; if (!c) return;
  $('#palette').close();
  c.run();
}
function initPalette() {
  $('#pal-q').oninput = () => { palSel = 0; renderPalette(); };
  $('#pal-q').onkeydown = (e) => {
    if (e.key === 'ArrowDown') { palSel = Math.min(palList.length - 1, palSel + 1); markPalette(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { palSel = Math.max(0, palSel - 1); markPalette(); e.preventDefault(); }
    else if (e.key === 'Enter') { runPalette(palSel); e.preventDefault(); }
  };
  $('#palette').onclick = (e) => { if (e.target.id === 'palette') $('#palette').close(); };
  $('#open-search').onclick = openPalette;
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
    else if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !$('dialog[open]')) { e.preventDefault(); openPalette(); }
  });
}
