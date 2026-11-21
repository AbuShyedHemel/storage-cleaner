// Storage Cleaner: caches and temp files, project build output, large files
// and a folder explorer.

let disk = null, cleanItems = [], projectData = null, largeData = null, expl = null;
const sel = new Map();
let stab = 'clean';
const STABS = ['clean', 'projects', 'large', 'explore'];

function renderDisk(reclaim = 0) {
  if (!disk) return;
  const used = disk.used, total = disk.total;
  $('#disk').innerHTML = `
    <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-end">
      <div><div class="hint">Drive ${esc(disk.drive)}${disk.media ? ' · ' + esc(disk.media) : ''}</div><div style="font:600 26px/1.15 'Segoe UI Variable Display','Segoe UI'">${fmt(disk.free)} <span style="font-size:14px;color:var(--muted);font-weight:400">free of ${fmt(total)}</span></div></div>
      ${reclaim ? `<div style="text-align:right"><div class="hint">Can be cleaned</div><div style="font:600 20px 'Segoe UI';color:var(--good)">${fmt(reclaim)}</div></div>` : ''}
    </div>
    <div class="bar" style="height:8px;margin:12px 0 8px"><i style="width:${pct(used - reclaim, total)}%;background:var(--accent)"></i><i style="width:${pct(reclaim, total)}%;background:var(--good)"></i></div>
    <div class="legend">${disk.drives.filter((x) => x.name !== disk.drive).map((x) => `<div>${esc(x.name)} ${esc(x.label || '')}<b>${fmt(x.free)} free of ${fmt(x.total)}</b></div>`).join('')}</div>`;
}

async function loadStorage(tab) {
  const el = $('#p-storage');
  el.innerHTML = `${pageHead('storage', 'See where your space went and clear caches, temp files and build output safely.')}
    <div class="card pad" id="disk"><div class="loading"><span class="spin"></span>Reading drive…</div></div>
    <div class="tabs" id="stabs" style="margin-top:18px">
      <button data-tab="clean">Clean up<span class="count" id="c-clean"></span></button>
      <button data-tab="projects">Projects<span class="count" id="c-projects"></span></button>
      <button data-tab="large">Large files<span class="count" id="c-large"></span></button>
      <button data-tab="explore">Explore folders</button>
    </div>
    <div id="t-clean"></div><div id="t-projects" hidden></div><div id="t-large" hidden></div><div id="t-explore" hidden></div>`;
  cleanItems = []; projectData = largeData = expl = null;
  $$('#stabs button').forEach((b) => (b.onclick = () => go('storage/' + b.dataset.tab)));
  try { disk = await api('disk'); renderDisk(); } catch (e) { $('#disk').innerHTML = `<div class="err">${esc(e.message)}</div>`; }
  showTab(STABS.includes(tab) ? tab : stab);
}

function showTab(t, force) {
  if (!STABS.includes(t)) t = 'clean';
  stab = t;
  $$('#stabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  for (const k of STABS) $('#t-' + k).hidden = k !== t;
  if (t === 'clean' && (force || !cleanItems.length)) scanClean();
  if (t === 'projects' && (force || !projectData)) scanProjects();
  if (t === 'large' && (force || !largeData)) scanLarge();
  if (t === 'explore' && (force || !expl)) openDir(expl?.path || '~');
  dock();
}

const GROUP_ORDER = ['Windows', 'Browsers', 'App caches', 'Developer caches', 'Docker'];
async function scanClean() {
  const el = $('#t-clean');
  el.innerHTML = `<div class="card loading"><span class="spin"></span>Measuring caches and temp files…</div>`;
  sel.clear(); dock();
  try {
    cleanItems = await api('cleanables');
    const total = cleanItems.filter((i) => !i.locked && i.size).reduce((a, b) => a + b.size, 0);
    $('#c-clean').textContent = fmt(total);
    renderDisk(cleanItems.filter((i) => i.risk === 'safe' && !i.locked).reduce((a, b) => a + (b.size || 0), 0));
    const max = Math.max(...cleanItems.map((i) => i.size || 0), 1);
    const groups = [...new Set(cleanItems.map((i) => i.group))].sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b));
    const anyLocked = cleanItems.some((i) => i.locked);
    el.innerHTML = `
      ${anyLocked ? adminBanner('Some Windows locations (system temp, update caches, crash dumps) need administrator rights.') : ''}
      <div class="toolbar"><button class="btn sm" id="sel-safe">Select all safe</button><div class="grow hint">Tick items, then press Clean selected. Every item says what happens after clearing.</div><button class="btn sm" id="c-rescan">${ICON.refresh}Rescan</button></div>
      ${groups.map((g) => {
        const items = cleanItems.filter((i) => i.group === g).sort((a, b) => (b.size || 0) - (a.size || 0));
        return `<div class="card list" style="margin-bottom:10px"><h3><span>${esc(g)}</span><span>${fmt(items.reduce((a, b) => a + (b.size || 0), 0))}</span></h3>${items.map((i) => `
          <div class="row x" data-id="${esc(i.id)}">
            <input type="checkbox" ${i.locked || i.disabled ? 'disabled' : ''} aria-label="Select ${esc(i.name)}">
            <div class="main"><div class="name"><span>${esc(i.name)}</span><span class="badge ${i.risk}">${i.risk}</span>${i.locked ? '<span class="badge info">Admin</span>' : ''}${i.running?.length ? '<span class="badge warn">App open</span>' : ''}</div>
              <div class="note">${esc(i.note)}</div>${i.paths?.length ? `<div class="path">${i.paths.map(esc).join('<br>')}</div>` : ''}</div>
            <div class="side"><div class="sizecol"><div class="size">${i.size == null ? '–' : fmt(i.size)}</div><div class="sbar"><i style="width:${pct(i.size || 0, max)}%"></i></div></div></div>
          </div>`).join('')}</div>`;
      }).join('')}`;
    bindRows(el, cleanItems);
    $('#sel-safe').onclick = () => { for (const i of cleanItems) if (i.risk === 'safe' && !i.locked && !i.disabled && !i.running?.length && i.size) sel.set(i.id, i); syncChecks(el); dock(); };
    $('#c-rescan').onclick = () => scanClean();
  } catch (e) { el.innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
}

function bindRows(el, items) {
  $$('.row[data-id]', el).forEach((row) => {
    const it = items.find((i) => i.id === row.dataset.id);
    const cb = $('input[type=checkbox]', row);
    if (cb) cb.onchange = () => { cb.checked ? sel.set(it.id, it) : sel.delete(it.id); dock(); };
    $('.main', row).onclick = () => row.classList.toggle('open');
  });
  syncChecks(el);
}
function syncChecks(el) { $$('.row[data-id]', el).forEach((r) => { const cb = $('input[type=checkbox]', r); if (cb) cb.checked = sel.has(r.dataset.id); }); }

function dock() {
  const show = page === 'storage' && (stab === 'clean' || stab === 'projects') && sel.size > 0;
  $('#dock').classList.toggle('show', show);
  $('#dock-n').textContent = sel.size;
  $('#dock-size').textContent = fmt([...sel.values()].reduce((a, b) => a + (b.size || 0), 0));
}

function initDock() {
  $('#dock-none').onclick = () => { sel.clear(); $$('#t-clean, #t-projects').forEach(syncChecks); dock(); };
  $('#dock-go').onclick = async () => {
    const items = [...sel.values()];
    const risky = items.filter((i) => i.risk !== 'safe');
    const ok = await confirmBox(`Clean ${items.length} item${items.length === 1 ? '' : 's'}?`,
      `<p>About <b>${fmt(items.reduce((a, b) => a + (b.size || 0), 0))}</b> will be deleted permanently (not moved to the Recycle Bin).</p>
       <ul>${items.map((i) => `<li><b>${esc(i.name || i.path)}</b> <span class="badge ${i.risk}">${i.risk}</span><div class="note">${esc(i.note)}</div></li>`).join('')}</ul>
       ${risky.length ? `<p style="color:var(--warn)">${risky.length} item${risky.length === 1 ? ' needs' : 's need'} care. Read the notes above.</p>` : ''}`, 'Clean', risky.length > 0);
    if (!ok) return;
    const b = $('#dock-go'); b.disabled = true; b.innerHTML = '<span class="spin"></span>Cleaning…';
    try {
      const r = await api('clear', { ids: items.map((i) => i.id) });
      disk = r.disk;
      const fails = r.results.filter((x) => !x.ok);
      const notes = r.results.filter((x) => x.ok && x.note).map((x) => x.note);
      toast(`Freed ${fmt(r.freed)}.${fails.length ? ` ${fails.length} failed: ${fails[0].error}` : ''}${notes.length ? ' ' + notes[0] : ''}`, 7000);
      for (const x of r.results) if (x.ok) { sel.delete(x.id); $(`.row[data-id="${CSS.escape(x.id)}"]`)?.classList.add('done'); }
    } catch (e) { toast(e.message); }
    b.disabled = false; b.textContent = 'Clean selected';
    dock();
    setTimeout(() => (stab === 'clean' ? scanClean() : scanProjects()), 1200);
    loaded.home = false;
  };
}

async function scanProjects() {
  const el = $('#t-projects');
  el.innerHTML = `<div class="card loading"><span class="spin"></span>Looking for node_modules, build output and virtualenvs in your project folders…</div>`;
  sel.clear(); dock();
  try {
    projectData = await api('projects');
    const items = projectData.items;
    $('#c-projects').textContent = items.length ? fmt(items.reduce((a, b) => a + b.size, 0)) : '';
    if (!items.length) { el.innerHTML = `<div class="card empty">No build folders over 20 MB found in ${projectData.roots.map(esc).join(', ')}.</div>`; return; }
    const byProj = new Map();
    for (const i of items) { if (!byProj.has(i.project)) byProj.set(i.project, []); byProj.get(i.project).push(i); }
    const max = items[0].size;
    const projs = [...byProj.entries()].sort((a, b) => b[1].reduce((x, y) => x + y.size, 0) - a[1].reduce((x, y) => x + y.size, 0));
    el.innerHTML = `<div class="toolbar"><button class="btn sm" id="p-old">Select safe, untouched 30+ days</button><div class="grow hint">Scanned: ${projectData.roots.map(esc).join(', ')}</div><button class="btn sm" id="p-rescan">${ICON.refresh}Rescan</button></div>
      ${projs.map(([p, list]) => `<div class="card list" style="margin-bottom:10px"><h3><span>${esc(list[0].projectName)} <span style="font-weight:400">· last change ${esc(ago(list[0].last))}</span></span><span>${fmt(list.reduce((a, b) => a + b.size, 0))}</span></h3>
        ${list.map((i) => `<div class="row x" data-id="${esc(i.id)}"><input type="checkbox" aria-label="Select ${esc(i.path)}">
          <div class="main"><div class="name"><span>${esc(i.path.slice(i.project.length + 1) || i.kind)}</span><span class="badge ${i.risk}">${i.risk}</span>${i.onedrive ? '<span class="badge info">OneDrive</span>' : ''}</div><div class="note">${esc(i.note)}</div><div class="path">${esc(i.path)}</div></div>
          <div class="side"><div class="sizecol"><div class="size">${fmt(i.size)}</div><div class="sbar"><i style="width:${pct(i.size, max)}%"></i></div></div></div></div>`).join('')}</div>`).join('')}`;
    bindRows(el, items.map((i) => ({ ...i, name: i.path })));
    $('#p-old').onclick = () => { for (const i of items) if (i.risk === 'safe' && (Date.now() - new Date(i.last)) / 86400000 >= 30) sel.set(i.id, { ...i, name: i.path }); syncChecks(el); dock(); };
    $('#p-rescan').onclick = scanProjects;
  } catch (e) { el.innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
}

async function scanLarge() {
  const el = $('#t-large');
  const min = $('#lg-min')?.value || 500;
  el.innerHTML = `<div class="card loading"><span class="spin"></span>Searching your user folder for files over ${min} MB…</div>`;
  try {
    largeData = await api('large?min=' + min);
    $('#c-large').textContent = largeData.length || '';
    el.innerHTML = `<div class="toolbar"><span class="hint">At least</span><select class="sel" id="lg-min">${[100, 250, 500, 1000, 2000].map((n) => `<option value="${n}" ${+min === n ? 'selected' : ''}>${n >= 1000 ? n / 1000 + ' GB' : n + ' MB'}</option>`).join('')}</select><div class="grow hint">Online-only OneDrive files are skipped because they use no space.</div><button class="btn sm" id="lg-rescan">${ICON.refresh}Rescan</button></div>
      ${largeData.length ? `<div class="card list">${largeData.map((f, k) => `<div class="row" data-k="${k}"><div class="lead">${ICON.file}</div>
        <div class="main"><div class="name"><span>${esc(f.path.split('\\').pop())}</span>${f.appdata ? '<span class="badge info">App data</span>' : ''}</div><div class="note">${esc(f.path)} · modified ${esc(ago(f.modified))}</div></div>
        <div class="side"><div class="size">${fmt(f.size)}</div><button class="btn sm" data-reveal="${k}">Show</button>${f.trashable ? `<button class="btn sm danger" data-trash="${k}">Delete</button>` : ''}</div></div>`).join('')}</div>` : `<div class="card empty">No files that large.</div>`}
      ${largeData.some((f) => f.appdata) ? '<p class="hint" style="margin-top:10px">Files in AppData belong to apps (for example Docker or WSL virtual disks) and can only be shown, not deleted, from here. Remove them from inside the app.</p>' : ''}`;
    $('#lg-min').onchange = scanLarge;
    $('#lg-rescan').onclick = scanLarge;
    $$('[data-reveal]', el).forEach((b) => (b.onclick = () => api('reveal', { path: largeData[b.dataset.reveal].path }).catch((e) => toast(e.message))));
    $$('[data-trash]', el).forEach((b) => (b.onclick = () => trash(largeData[b.dataset.trash], () => b.closest('.row').classList.add('done'))));
  } catch (e) { el.innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
}

async function trash(item, after) {
  const ok = await confirmBox('Move to the Recycle Bin?', `<p><code>${esc(item.path)}</code></p><p>${fmt(item.size)}. You can restore it from the Recycle Bin. Empty the Recycle Bin to get the space back.</p>`, 'Move to Recycle Bin');
  if (!ok) return;
  try { await api('trash', { path: item.path }); toast('Moved to the Recycle Bin.'); after?.(); } catch (e) { toast(e.message); }
}

async function openDir(p, fresh) {
  const el = $('#t-explore');
  el.innerHTML = `<div class="card loading"><span class="spin"></span>Measuring ${esc(p)}…</div>`;
  try {
    expl = await api(`explore?path=${encodeURIComponent(p)}${fresh ? '&fresh=1' : ''}`);
    const parts = expl.display.split('\\').filter(Boolean);
    const crumbs = parts.map((name, k) => `<a data-p="${esc(parts.slice(0, k + 1).join('\\') + (k === 0 && /:$/.test(name) ? '\\' : ''))}">${esc(name)}</a>`).join('<span class="hint">›</span>');
    const max = Math.max(...expl.children.map((c) => c.size), 1);
    const total = expl.children.reduce((a, b) => a + b.size, 0);
    el.innerHTML = `<div class="toolbar"><div class="crumbs grow">${crumbs}</div><span class="hint">${fmt(total)}</span>${expl.parent ? `<button class="btn sm" id="ex-up">Up</button>` : ''}<button class="btn sm" id="ex-fresh" title="Measure again">${ICON.refresh}</button></div>
      <div class="card list">${expl.children.length ? expl.children.map((c, k) => `<div class="row" data-k="${k}"><div class="lead">${c.type === 'dir' ? ICON.folder : c.type === 'link' ? ICON.link : ICON.file}</div>
        <div class="main"><div class="name"><span ${c.type === 'dir' ? `class="link" data-open="${k}"` : ''}>${esc(c.name)}</span>${c.cloud ? '<span class="badge info">Online-only</span>' : ''}${c.system ? '<span class="badge info">System</span>' : ''}</div><div class="note">${c.type === 'dir' ? `${(c.files || 0).toLocaleString()} files` : c.type === 'link' ? 'Link (not counted)' : esc(ago(c.modified))}</div></div>
        <div class="side"><div class="sizecol"><div class="size">${fmt(c.size)}</div><div class="sbar"><i style="width:${pct(c.size, max)}%"></i></div></div><button class="btn sm" data-reveal="${k}">Show</button>${c.trashable ? `<button class="btn sm danger" data-trash="${k}">Delete</button>` : '<span style="width:58px"></span>'}</div></div>`).join('') : '<div class="empty">Empty folder, or Windows does not allow reading it.</div>'}</div>`;
    $$('.crumbs a', el).forEach((a) => (a.onclick = () => openDir(a.dataset.p === '~' ? '~' : a.dataset.p)));
    $('#ex-up') && ($('#ex-up').onclick = () => openDir(expl.parent));
    $('#ex-fresh').onclick = () => openDir(expl.path, true);
    $$('[data-open]', el).forEach((a) => (a.onclick = () => openDir(expl.children[a.dataset.open].path)));
    $$('[data-reveal]', el).forEach((b) => (b.onclick = () => api('reveal', { path: expl.children[b.dataset.reveal].path }).catch((e) => toast(e.message))));
    $$('[data-trash]', el).forEach((b) => (b.onclick = () => trash(expl.children[b.dataset.trash], () => openDir(expl.path, true))));
  } catch (e) { el.innerHTML = `<div class="card err">${esc(e.message)} <button class="link" onclick="openDir('~')">Go to your user folder</button></div>`; }
}

PAGES.storage = { load: loadStorage, tab: (t) => showTab(t) };
{
  const c = cat('storage'), cmd = (name, note, tab, keys) => ({ group: 'Storage Cleaner', name, note, icon: c.icon, color: c.color, keys, run: () => go('storage/' + tab) });
  addCommands([
    cmd('Clean up caches and temp files', 'Windows, browser, app and developer caches', 'clean', 'junk temp cache free space disk'),
    cmd('Find build folders in projects', 'node_modules, .next, target, venv…', 'projects', 'node_modules developer'),
    cmd('Find large files', 'Files over 500 MB in your user folder', 'large', 'big huge'),
    cmd('Explore folders by size', 'See what is taking space', 'explore', 'browse tree'),
  ]);
}
