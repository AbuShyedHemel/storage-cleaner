// Navigation, the frame around each screen, shortcuts and startup.

const STORAGE = [['clean', 'Clean up', I.clean], ['apps', 'Apps', I.apps], ['browse', 'Browse', I.folder], ['dupes', 'Duplicates', I.copies]];
const inStorage = (view) => STORAGE.some(([id]) => id === view);
// Ports and AI can be turned off in Settings.
const NAV = () => [['Storage', STORAGE], ...(conf().ports ? [['Ports', [['ports', 'Ports', I.ports]]]] : []), ...(conf().ai ? [['AI', [['ai', 'AI', I.ai]]]] : [])];
const nav = { view: 'clean', storage: 'clean' };
const screen = () => screens[nav.view];
const isLoading = () => screen().needs.some((n) => data[n].loading && n !== 'ports') || (nav.view === 'browse' && browse.loading) || clean.busy || ai.busy || !!apps.busy || dupes.busy;
const current = (yes) => (yes ? 'aria-current="page"' : '');

function meter() {
  const d = data.disk.value;
  if (!d) return '<div class="meter"></div>';
  const rc = Math.min(reclaimable(), d.used), pct = (n) => `${(n / d.total * 100).toFixed(2)}%`;
  return `<div class="meter"><i style="width:${pct(d.used - rc)}"></i><i style="width:${pct(rc)}"></i></div>`;
}

function render() {
  const v = nav.view, s = screen(), storage = inStorage(v), areas = NAV(), d = data.disk.value, rc = reclaimable(), measuring = pending(...screens.clean.needs), unknown = !rc && screens.clean.needs.some((n) => data[n].error);
  document.documentElement.classList.toggle('welcome', v === 'welcome');
  paint($('#top'), `<nav class="seg" aria-label="Workspaces" ${areas.length < 2 && storage ? 'data-one' : ''}>${areas.map(([name, items]) => `<button ${attrs('go', items.length > 1 ? 'storage' : items[0][0])} ${current(items.some((i) => i[0] === v))}>${name}</button>`).join('')}</nav>
    <h1>${s.title}</h1><button class="icon" ${attrs('rescan', '')} aria-label="Scan again" title="Scan again (⌘R)">${I.refresh}</button>${v === 'welcome' && !IN_APP ? '' : `<button class="icon" ${attrs('app-menu', '')} aria-label="App menu" aria-haspopup="menu" title="More">${I.more}</button>`}`);
  const count = { clean: rc && !measuring ? fmt(rc) : '', ports: data.ports.value?.filter((p) => p.group === 'dev').length || '' };
  paint($('#side'), areas.map(([name, items]) => (items.length > 1 ? `<h2>${name}</h2>` : '') + items.map(([id, label, icon]) => `<button ${attrs('go', id)} ${current(id === v)}>${icon}<span>${label}</span><em>${count[id] || ''}</em></button>`).join('')).join('<h2></h2>')
    + `<button class="last" ${attrs('go', 'settings')} ${current(v === 'settings')}>${I.sliders}<span>Settings</span></button><div class="gauge">${d ? `<b>${fmt(d.free)} free</b>${meter()}<span class="sub">of ${fmt(d.total)}</span>` : ''}</div>`);
  $('#disk').hidden = $('#tabs').hidden = !storage;
  paint($('#disk'), d ? `<div class="big">${fmt(d.free)} <small>free of ${fmt(d.total)}</small></div>${meter()}<div class="split">${measuring ? '<span>Measuring what you can clear…</span>' : unknown ? '<span>Some scans failed</span>' : `<b>${fmt(rc)} safe to clear</b>`}<span>${fmt(d.used)} used</span></div>`
    : data.disk.error ? failed("Couldn't read the disk", 'disk') : `<div class="big"><i class="skel" style="width:120px;height:20px"></i></div>${meter()}<div class="split"><span>Reading disk…</span></div>`);
  paint($('#tabs'), STORAGE.map(([id, label]) => `<button ${attrs('go', id)} ${current(id === v)}>${label}</button>`).join(''));
  $('#busy').hidden = !isLoading();
  paint($('#view'), s.view());
  const foot = s.foot?.() || '';
  $('#foot').hidden = !foot; paint($('#foot'), foot);
}

// Ports change all the time, so keep them fresh while they are on screen.
let timer = null;
function poll() {
  clearTimeout(timer);
  if (nav.view === 'ports' && document.visibilityState === 'visible') timer = setTimeout(() => load('ports').then(poll), 6000);
}
document.addEventListener('visibilitychange', poll);

function go(view) {
  if (view === 'storage') view = nav.storage;
  if (!conf().welcomed && data.settings.value) view = 'welcome';
  else if (!screens[view] || (view === 'ports' && !conf().ports) || (view === 'ai' && !conf().ai)) view = 'clean';
  const changed = view !== nav.view;
  nav.view = view;
  if (inStorage(view)) nav.storage = view;
  if (view !== 'settings' && view !== 'welcome') store.set('view', view);
  render();
  if (changed) $('#scroll').scrollTop = 0;
  const idle = screen().needs.filter((n) => !data[n].loading && (!data[n].value || ['ports', 'ai', 'settings'].includes(view)));
  if (idle.length) load(...idle);
  if (view === 'ports') $('#port-search').focus();
  poll();
}

function rescan() {
  if (clean.busy || ai.busy || apps.busy || dupes.busy || nav.view === 'welcome') return;
  if (nav.view === 'dupes') dupes.selected.clear();
  if (nav.view === 'browse' && browse.path) return openFolder(browse.path, true);
  load(...(!inStorage(nav.view) ? screen().needs : ['disk', ...screen().needs]));
}

Object.assign(actions, {
  go, rescan,
  'app-menu'(_, el) {
    const popover = !document.documentElement.classList.contains('mode-window');
    openMenu(el, [...(nav.view === 'welcome' ? [] : [['Settings…', () => go('settings')]]), ...(!IN_APP ? [] : [...(popover ? [['Open in a window', () => native('window')]] : []), ['Open in browser', () => native('browser')], ['Quit Deckhand', () => native('quit')]])]);
  },
});

document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || $('#dialog').open || nav.view === 'welcome') return;
  const search = $('#port-search, #app-search'), area = NAV()[e.key - 1];
  const run = area ? () => go(area[1].length > 1 ? 'storage' : area[1][0][0]) : { r: rescan, ',': () => go('settings'), f: search && (() => search.select()) }[e.key];
  if (run) { e.preventDefault(); run(); }
});
$('#scroll').addEventListener('scroll', () => $('#tabs').classList.toggle('stuck', $('#scroll').scrollTop > $('#disk').offsetHeight), { passive: true });

// Called by the menu bar app when the page moves between the popover and a window.
window.setMode = (m) => { const c = document.documentElement.classList; c.toggle('mode-window', m === 'window'); };
if (IN_APP) document.documentElement.classList.add('app');

if (!TOKEN) document.body.innerHTML = '<p style="padding:24px">Open the link printed in the terminal.</p>';
else load('settings').then(() => (conf().welcomed ? start() : go('welcome')));

// Nothing is scanned before the welcome screen is done, because macOS asks for folder access during a scan.
function start() {
  const saved = store.get('view', 'clean');
  go({ storage: 'clean', dev: 'ports', acct: 'ai' }[saved] || saved);
  load('disk', ...['clean', 'projects', 'library', 'large'].filter((n) => !data[n].loading));
  if (conf().ports && nav.view !== 'ports') load('ports');        // for the count in the sidebar
}
native('state');
