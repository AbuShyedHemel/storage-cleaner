// Shared by every screen: API calls, formatting, loading data, and the components in styles.css.
// These files are plain scripts that share one scope. index.html lists the order.

const params = new URLSearchParams(location.search);
const TOKEN = params.get('t');
const IN_APP = params.has('app');
const native = (cmd) => window.webkit?.messageHandlers?.app?.postMessage(cmd);

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sum = (list) => list.reduce((a, x) => a + x.size, 0);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const store = {
  get(k, fallback) { try { return localStorage.getItem(k) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// Decimal units, like Finder and the menu bar.
function fmt(bytes) {
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = bytes || 0, i = 0;
  while (n >= 999.5 && i < 4) { n /= 1000; i++; }
  return `${n.toFixed(i >= 3 ? 1 : 0)} ${u[i]}`;
}
const days = (iso) => (iso ? (Date.now() - new Date(iso)) / 864e5 : Infinity);
function ago(iso) {
  const d = days(iso);
  if (d === Infinity) return 'at an unknown time';
  if (d < 1) return 'today';
  if (d < 2) return 'yesterday';
  if (d < 30) return `${Math.floor(d)} days ago`;
  if (d < 365) return `${plural(Math.floor(d / 30), 'month')} ago`;
  return `${plural(Math.floor(d / 365), 'year')} ago`;
}

async function api(path, body) {
  const r = await fetch(path, { method: body ? 'POST' : 'GET', headers: { 'X-Token': TOKEN, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || r.statusText || 'The app could not answer.');
  return j;
}

// ---------- data ----------
// One entry per scan. Old data stays while a new scan runs, and a failure is kept apart from an empty result.

const data = {};
for (const [name, path] of Object.entries({
  disk: '/api/disk', clean: '/api/cleanables', projects: '/api/projects', library: '/api/library', large: '/api/large',
  ports: '/api/dev/ports', tools: '/api/ai', accounts: '/api/accounts', apps: '/api/apps', dupes: '/api/duplicates', settings: '/api/settings',
})) data[name] = { path, value: null, error: '', loading: false, run: 0 };

async function load(...names) {
  await Promise.all(names.map(async (name) => {
    const d = data[name], run = ++d.run;
    d.loading = true; render();
    let value = null, error = '';
    try { value = await api(d.path); } catch (e) { error = e.message; }
    if (run !== d.run) return;                                    // a newer request has taken over
    d.loading = false; d.error = error;
    if (!error) d.value = value;
    render();
  }));
}
const pending = (...names) => names.some((n) => !data[n].value && !data[n].error);

// ---------- drawing ----------

const svg = (d, cls = '') => `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
  more: svg('<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="2.8"/>'),
  chev: svg('<path d="m9 5 7 7-7 7"/>', 'chev'),
  back: svg('<path d="m15 5-7 7 7 7"/>'),
  close: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', 'lead'),
  folder: svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', 'lead'),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>', 'lead'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', 'lead'),
  warn: svg('<path d="M12 4 2.5 20h19z"/><path d="M12 10v4M12 17h.01"/>'),
  ok: svg('<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>'),
  clean: svg('<path d="m12 4 2 5.5 5.5 2-5.5 2-2 5.5-2-5.5-5.5-2 5.5-2z"/>'),
  ports: svg('<rect x="4" y="4" width="16" height="6" rx="1.5"/><rect x="4" y="14" width="16" height="6" rx="1.5"/><path d="M8 7h.01M8 17h.01"/>'),
  apps: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
  copies: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  sliders: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>'),
  anchor: svg('<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 11h8M4 14c.5 4.5 4 7 8 7s7.5-2.5 8-7"/>'),
  ai: svg('<circle cx="12" cy="8" r="4"/><path d="M4 20c1-4 4-6 8-6s7 2 8 6"/>'),
};

// Replace an element's content only when it changed, and put keyboard focus and the cursor back where they were.
const focusKey = (el) => el.id || (el.dataset?.act ? `${el.dataset.act}|${el.dataset.id ?? ''}` : '');
function paint(el, html) {
  if (el._html === html) return;
  const active = el.contains(document.activeElement) ? document.activeElement : null;
  const key = active && focusKey(active), caret = active?.type === 'search' ? active.selectionStart : null;
  el.innerHTML = el._html = html;
  el.querySelectorAll('[data-mixed]').forEach((c) => { c.indeterminate = true; });
  if (!key) return;
  const again = [...el.querySelectorAll('[id], [data-act]')].find((x) => focusKey(x) === key);
  again?.focus({ preventScroll: true });
  if (again && caret != null) again.setSelectionRange(caret, caret);
}

// Every control carries data-act (and data-id). Screens add their handlers here.
const actions = {};
const on = (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled || (el.matches('input, select') !== (e.type !== 'click'))) return;
  if (e.type === (el.type === 'search' ? 'input' : el.matches('input, select') ? 'change' : 'click')) actions[el.dataset.act]?.(el.dataset.id, el);
};
for (const t of ['click', 'change', 'input']) document.addEventListener(t, on);

const attrs = (act, id) => `data-act="${act}" data-id="${esc(id)}"`;
const head = (title, side = '') => `<div class="head"><h2>${title}</h2><span>${side}</span></div>`;
const card = (rows) => `<div class="card">${rows}</div>`;
const button = (label, act, id = '', cls = '', dis = false) => `<button class="btn ${cls}" ${attrs(act, id)} ${dis ? 'disabled' : ''}>${label}</button>`;
const more = (act, id, name) => `<button class="icon" ${attrs(act, id)} aria-label="More for ${esc(name)}" aria-haspopup="menu" title="More">${I.more}</button>`;
const text = (name, ...lines) => `<span class="txt"><b>${name}</b>${lines.filter(Boolean).map((l) => (l.startsWith('<span') ? l : `<span>${l}</span>`)).join('')}</span>`;
const sizeOf = (n) => `<span class="size">${fmt(n)}</span>`;
const bar = (n, max) => `<span class="bar"><i style="width:${max ? Math.max(1, n / max * 100) : 0}%"></i></span>`;
const banner = (tone, title, detail = '', side = '') => `<div class="banner ${tone}">${tone === 'ok' ? I.ok : I.warn}${text(title, detail)}${side}</div>`;
const failed = (title, name) => (data[name].error ? banner('bad', title, esc(data[name].error), button('Try again', 'reload', name)) : '');
const empty = (title, detail = '') => `<div class="empty"><b>${title}</b>${detail}</div>`;
const skeleton = (n = 3) => Array.from({ length: n }, (_, i) => `<div class="row"><span class="txt"><i class="skel" style="width:${[56, 40, 48][i % 3]}%"></i></span><i class="skel" style="width:44px"></i></div>`).join('');
actions.reload = (name) => load(name);

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 6000);
}
const attempt = async (fn) => { try { return await fn(); } catch (e) { toast(e.message); } };

// Ask before anything that changes something. Resolves to true only for the confirming button.
function ask({ title, body, yes, danger = false }) {
  const d = $('#dialog'), b = $('#dg-yes');
  $('#dg-title').textContent = title; $('#dg-body').innerHTML = body;
  b.textContent = yes; b.className = `btn lg ${danger ? 'danger' : 'primary'}`;
  d.showModal();
  ($('#dg-body input') || (danger ? $('#dg-no') : b)).focus();
  return new Promise((done) => {
    let ok = false;
    $('form', d).onsubmit = () => { ok = true; };
    $('#dg-no').onclick = () => d.close();
    d.onclose = () => done(ok);
  });
}

// A menu next to the button that opened it: [label, run, 'bad'?]
function openMenu(el, items) {
  const m = $('#menu'), r = el.getBoundingClientRect();
  m.innerHTML = items.map(([label, , cls], i) => `<button role="menuitem" class="${cls || ''}" data-i="${i}">${label}</button>`).join('');
  m.hidden = false;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  m.style.top = `${r.bottom + m.offsetHeight + 8 > innerHeight ? Math.max(8, r.top - m.offsetHeight - 4) : r.bottom + 4}px`;
  el.setAttribute('aria-expanded', 'true');
  const key = focusKey(el), buttons = [...m.children];
  const close = (back) => {
    m.hidden = true; el.removeAttribute('aria-expanded');
    document.removeEventListener('pointerdown', outside, true); $('#scroll').removeEventListener('scroll', close0);
    if (back) (el.isConnected ? el : [...document.querySelectorAll('[data-act]')].find((x) => focusKey(x) === key))?.focus();
  };
  const outside = (e) => { if (!m.contains(e.target)) close(false); };
  const close0 = () => close(false);
  m.onclick = (e) => { const b = e.target.closest('button'); if (b) { close(true); items[b.dataset.i][1](); } };
  m.onkeydown = (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key], at = buttons.indexOf(document.activeElement);
    if (step) { e.preventDefault(); buttons[(at + step + buttons.length) % buttons.length].focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); close(true); }
  };
  document.addEventListener('pointerdown', outside, true); $('#scroll').addEventListener('scroll', close0);
  buttons[0].focus();
}

// ---------- files ----------

const reveal = (path) => attempt(() => api('/api/reveal', { path }));
async function trash(name, paths, size, note = '') {
  const ok = await ask({ title: `Move ${name} to the Trash?`, yes: 'Move to Trash',
    body: `<p>${note}About <b>${fmt(size)}</b>. The space comes back when you empty the Trash, and you can restore it until then.</p><p class="mono">${paths.map(esc).join('<br>')}</p>` });
  if (!ok) return false;
  let moved = 0;
  try { for (const path of paths) { data.disk.value = (await api('/api/trash', { path })).disk; moved++; } }
  catch (e) { toast(moved ? `Moved ${moved} of ${paths.length}. ${e.message}` : e.message); return moved > 0; }
  toast('Moved to the Trash. Empty it to get the space back.');
  return true;
}
