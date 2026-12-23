// Browse: the biggest apps, folders you can open, and large files.

const browse = { path: null, folder: null, error: '', loading: false, run: 0, allApps: false, allRows: false, min: store.get('large', '500') };
data.large.path = `/api/large?min=${+browse.min || 500}`;
const HOME_PLACES = [['Home', '~'], ['Library', '~/Library'], ['Downloads', '~/Downloads'], ['Applications', '/Applications']];
const fileMenu = (el, path, size, after) => openMenu(el, [['Show in Finder', () => reveal(path)],
  ...(after ? [['Move to Trash…', async () => { if (await trash(path.split('/').pop(), [path], size)) after(); }, 'bad']] : [])]);

async function openFolder(path, fresh = false) {
  const run = ++browse.run;
  if (path !== browse.path) { browse.folder = null; browse.allRows = false; }
  Object.assign(browse, { path, error: '', loading: true }); render();
  try { const f = await api(`/api/explore?path=${encodeURIComponent(path)}${fresh ? '&fresh=1' : ''}`); if (run === browse.run) browse.folder = f; }
  catch (e) { if (run === browse.run) browse.error = e.message; }
  if (run === browse.run) { browse.loading = false; render(); }
}

function crumbs(f) {
  const home = f.display.startsWith('~') ? f.path.slice(0, f.path.length - f.display.length + 1) : null;
  const steps = home ? [['Home', home]] : [];
  let at = home || '';
  for (const p of f.path.slice(at.length).split('/').filter(Boolean)) { at += `/${p}`; steps.push([p, at]); }
  if (!steps.length) steps.push(['Disk', '/']);
  return `<nav class="crumbs" aria-label="Folder"><button class="link" ${attrs('browse-home', '')}>Browse</button>${steps.map(([name, path], i) =>
    `<span>/</span>${i === steps.length - 1 ? `<b>${esc(name)}</b>` : `<button class="link" ${attrs('folder', path)}>${esc(name)}</button>`}`).join('')}</nav>`;
}

function folderView() {
  const f = browse.folder, top = f ? crumbs(f) : `<nav class="crumbs"><button class="link" ${attrs('browse-home', '')}>Browse</button><span>/</span><b>${esc(browse.path.split('/').pop())}</b></nav>`;
  if (browse.error) return top + banner('bad', "Couldn't open this folder", esc(browse.error), button('Try again', 'folder', browse.path));
  if (!f) return top + head('Measuring…', 'Big folders can take a while') + card(skeleton(5));
  const total = sum(f.children), max = Math.max(0, ...f.children.map((c) => c.size)), rows = browse.allRows ? f.children : f.children.slice(0, 100);
  return top + head(plural(f.children.length, 'item'), fmt(total)) + (f.children.length ? card(rows.map((c) => {
    const inner = `${c.type === 'dir' ? I.folder : c.type === 'link' ? I.link : I.file}<span class="txt"><b>${esc(c.name)}</b>${bar(c.size, max)}</span>${sizeOf(c.size)}`;
    return `<div class="row">${c.type === 'dir' ? `<button class="hit" ${attrs('folder', c.path)}>${inner}${I.chev}</button>` : `${inner}<i class="gap"></i>`}${more('entry-menu', c.path, c.name)}</div>`;
  }).join('')) : empty('This folder is empty')) + (rows.length < f.children.length ? `<p class="foot-note"><button class="link" ${attrs('all-rows', '')}>Show ${f.children.length - rows.length} smaller items</button></p>` : '');
}

function browseHome() {
  const apps = (data.library.value?.items || []).filter((i) => !i.canClear), max = Math.max(0, ...apps.map((a) => a.size));
  const shown = browse.allApps ? apps : apps.slice(0, 5), files = data.large.value, sizes = [['100', '100 MB'], ['250', '250 MB'], ['500', '500 MB'], ['1000', '1 GB']];
  return failed("Couldn't scan app data", 'library')
    + (data.library.error && !apps.length ? '' : head('Biggest apps', apps.length > 5 ? `<button class="link" ${attrs('all-apps', '')}>${browse.allApps ? 'Show fewer' : `Show all ${apps.length}`}</button>` : 'Data each app keeps in Library')
      + card(!data.library.value ? skeleton(4) : apps.length ? shown.map((a) => `<div class="row"><button class="hit" ${attrs('folder', a.paths[0])}><span class="txt"><b>${esc(a.name)}</b>${a.running ? '<span>Running</span>' : ''}${bar(a.size, max)}</span>${sizeOf(a.size)}${I.chev}</button></div>`).join('') : empty('No large app data', 'No app keeps more than 50 MB here.')))
    + head('Folders') + card(HOME_PLACES.map(([name, path]) => `<div class="row"><button class="hit" ${attrs('folder', path)}>${I.folder}${text(name)}${name === 'Library' && data.library.value?.total ? sizeOf(data.library.value.total) : ''}${I.chev}</button></div>`).join(''))
    + failed("Couldn't search for large files", 'large')
    + head('Large files', `<select id="large-min" ${attrs('large-min', '')} aria-label="Smallest file to show">${sizes.map(([v, l]) => `<option value="${v}" ${v === browse.min ? 'selected' : ''}>Over ${l}</option>`).join('')}</select>`)
    + (data.large.error && !files ? '' : card(!files ? skeleton(2) : files.length ? files.slice(0, 200).map((f) => {
      const parts = f.path.split('/');
      return `<div class="row">${I.file}${text(esc(parts.pop()), `${esc(parts.join('/'))}`, `Opened ${ago(f.accessed)}`)}${sizeOf(f.size)}${more('file-menu', f.path, f.path.split('/').pop())}</div>`;
    }).join('') : empty('No files this big', 'Try a smaller size.')));
}

screens.browse = { title: 'Browse', needs: ['library', 'large'], view: () => (browse.path ? folderView() : browseHome()) };

Object.assign(actions, {
  folder(path) { openFolder(path); $('#scroll').scrollTop = 0; },
  'browse-home'() { browse.run++; browse.path = null; browse.loading = false; render(); $('#scroll').scrollTop = 0; },
  'all-apps'() { browse.allApps = !browse.allApps; render(); },
  'all-rows'() { browse.allRows = true; render(); },
  'large-min'(_, el) { browse.min = el.value; store.set('large', el.value); data.large.path = `/api/large?min=${el.value}`; data.large.value = null; load('large'); },
  'entry-menu'(path, el) { const c = browse.folder.children.find((x) => x.path === path); fileMenu(el, path, c.size, c.trashable && (() => openFolder(browse.path, true))); },
  'file-menu'(path, el) { const f = data.large.value.find((x) => x.path === path); fileMenu(el, path, f.size, () => { data.large.value = data.large.value.filter((x) => x !== f); render(); }); },
});
