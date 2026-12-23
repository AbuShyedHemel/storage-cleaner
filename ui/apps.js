// Apps: what is installed, and a full uninstall that takes the app's own files in ~/Library with it.

const apps = { query: '', sort: 'size', busy: '' };
const removable = () => (data.apps.value || []).filter((a) => `${a.name} ${a.path}`.toLowerCase().includes(apps.query.trim().toLowerCase()))
  .sort(apps.sort === 'used' ? (a, b) => days(b.used) - days(a.used) || b.size - a.size : apps.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.size - a.size);

screens.apps = {
  title: 'Apps', needs: ['apps'],
  view() {
    const list = removable(), all = data.apps.value;
    const box = `<label class="field">${I.search}<input id="app-search" type="search" ${attrs('app-search', '')} value="${esc(apps.query)}" placeholder="Search apps" aria-label="Search apps" autocomplete="off" spellcheck="false"></label>`;
    if (data.apps.error && !all) return failed("Couldn't list your apps", 'apps');
    return failed("Couldn't list your apps", 'apps') + box
      + head(all ? plural(list.length, 'app') : 'Measuring your apps…', `<select ${attrs('app-sort', '')} id="app-sort" aria-label="Sort apps">${[['size', 'Largest first'], ['used', 'Least used first'], ['name', 'By name']].map(([v, l]) => `<option value="${v}" ${v === apps.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>`)
      + card(!all ? skeleton(6) : list.length ? list.map((a) => `<div class="row"><span class="tile">${esc(a.name[0].toUpperCase())}</span>
        ${text(`${esc(a.name)} <span class="sub">${esc(a.version)}</span>`, a.used ? `Opened ${ago(a.used)}` : 'No record of it being opened', a.running && '<span class="warn">Running now. Quit it first</span>')}
        ${sizeOf(a.size)}${button(apps.busy === a.id ? 'Working…' : 'Uninstall…', 'uninstall', a.id, '', !!apps.busy || a.running)}</div>`).join('')
        : empty(apps.query ? 'No matching apps' : 'No apps to uninstall', apps.query ? 'Try another name.' : ''))
      + '<p class="foot-note">Apps that come with macOS are not listed.</p>';
  },
};

Object.assign(actions, {
  'app-search'(_, el) { apps.query = el.value; render(); },
  'app-sort'(_, el) { apps.sort = el.value; render(); },
  async uninstall(id) {
    const a = data.apps.value.find((x) => x.id === id);
    if (apps.busy) return;
    apps.busy = id; render();
    try {
      const files = await api(`/api/apps/files?id=${id}`);
      const ok = await ask({ title: `Uninstall ${a.name}?`, yes: 'Move to Trash', danger: true,
        body: `<p>The app and the ticked files move to the Trash, about <b>${fmt(a.size + sum(files.filter((f) => f.sure)))}</b>. You can restore them until you empty it.</p>
          ${card(`<div class="row"><input type="checkbox" checked disabled aria-label="The app">${text('The app', `<span class="path">${esc(a.path)}</span>`)}${sizeOf(a.size)}</div>`
            + files.map((f) => `<label class="row"><input type="checkbox" ${f.sure ? 'checked' : ''} value="${esc(f.path)}">${text(esc(FILE_KIND[f.path.split('/')[2]] || 'Data'), `<span class="path">${esc(f.path)}</span>`, !f.sure && '<span class="warn">Similar name. Tick it only if it belongs to this app</span>')}${sizeOf(f.size)}</label>`).join(''))}
          <p>${files.length ? 'The ticked files include its settings and data. Untick anything you want to keep.' : 'No other files were found for it.'}</p>` });
      if (!ok) return;
      const paths = [...document.querySelectorAll('#dg-body input:checked:not(:disabled)')].map((x) => x.value);
      const r = await api('/api/apps/uninstall', { id, paths });
      data.disk.value = r.disk;
      data.apps.value = data.apps.value.filter((x) => x.id !== id);
      toast(r.kept.length ? `${a.name} is in the Trash, but ${plural(r.kept.length, 'file')} could not be moved.` : `${a.name} is in the Trash. Empty it to get the space back.`);
      load('library');
    } catch (e) { toast(e.message); } finally { apps.busy = ''; render(); }
  },
});
const FILE_KIND = { 'Application Support': 'Settings and data', Caches: 'Cache', Logs: 'Logs', Containers: 'Documents and data', 'Group Containers': 'Shared data', Preferences: 'Preferences',
  LaunchAgents: 'Background item', WebKit: 'Web data', HTTPStorages: 'Web data', Cookies: 'Web data', 'Application Scripts': 'Scripts', 'Saved Application State': 'Window positions' };
