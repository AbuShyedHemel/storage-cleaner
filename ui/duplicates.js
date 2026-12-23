// Duplicates: files with exactly the same content. The scan reads files, so it only starts when asked for.

const dupes = { selected: new Set(), shown: 50, busy: false };
const extra = (g) => g.size * (g.files.length - 1);
const dupeFiles = () => (data.dupes.value?.groups || []).flatMap((g) => g.files.map((f) => ({ ...f, size: g.size })));

screens.dupes = {
  title: 'Duplicates',
  get needs() { return data.dupes.value || data.dupes.error || data.dupes.loading ? ['dupes'] : []; },
  view() {
    const d = data.dupes, groups = d.value?.groups;
    if (!groups && d.loading) return head('Comparing files…', 'This can take a few minutes') + card(skeleton(5));
    if (!groups && d.error) return failed("Couldn't look for duplicates", 'dupes');
    if (!groups) return `<div class="empty tall">${I.copies}<b>Find files you have twice</b><p>Compares the content of files over 5 MB in your home folder. Library, hidden folders, photo libraries and build folders are left out.</p>${button('Look for duplicates', 'dupe-scan', '', 'lg primary')}</div>`;
    if (!groups.length) return empty('No duplicates', `No two files over ${d.value.minMB} MB have the same content.`);
    return failed("Couldn't look for duplicates", 'dupes') + head(plural(groups.length, 'duplicated file'), `${fmt(groups.reduce((n, g) => n + extra(g), 0))} in extra copies`)
      + groups.slice(0, dupes.shown).map((g) => card(`<div class="row">${I.file}${text(esc(g.files[0].path.split('/').pop()), `${g.files.length} copies, ${fmt(g.size)} each`)}${sizeOf(extra(g))}</div>`
        + g.files.map((f, i) => `<div class="row kid"><input type="checkbox" ${attrs('dupe-pick', f.path)} aria-label="${esc(f.path)}" ${dupes.selected.has(f.path) ? 'checked' : ''} ${dupes.busy ? 'disabled' : ''}>
          <span class="txt"><span class="path">${esc(f.path)}</span><span>Created ${ago(f.created)}${i ? '' : ', the oldest copy'}</span></span>${more('dupe-menu', f.path, f.path)}</div>`).join(''))).join('')
      + (groups.length > dupes.shown ? `<p class="foot-note"><button class="link" ${attrs('dupe-more', '')}>Show ${groups.length - dupes.shown} more</button></p>` : '');
  },
  foot() {
    if (!data.dupes.value?.groups.length) return '';
    const picked = dupeFiles().filter((f) => dupes.selected.has(f.path));
    return `<span class="grow">${picked.length ? `${plural(picked.length, 'copy').replace('copys', 'copies')} selected` : 'One copy always stays'}</span>
      ${button(picked.length ? 'Deselect all' : 'Select extra copies', picked.length ? 'dupe-none' : 'dupe-all', '', 'lg', dupes.busy)}
      ${button(dupes.busy ? 'Moving…' : `Trash ${fmt(sum(picked))}…`, 'dupe-trash', '', 'lg primary', dupes.busy || !picked.length)}`;
  },
};

Object.assign(actions, {
  'dupe-scan'() { dupes.selected.clear(); load('dupes'); },
  'dupe-more'() { dupes.shown += 100; render(); },
  'dupe-pick'(path, el) {
    const g = data.dupes.value.groups.find((x) => x.files.some((f) => f.path === path));
    if (el.checked && g.files.every((f) => f.path === path || dupes.selected.has(f.path))) { el.checked = false; return toast('Keep at least one copy.'); }
    toggle(dupes.selected, path); render();
  },
  'dupe-all'() { for (const g of data.dupes.value.groups) for (const f of g.files.slice(1)) dupes.selected.add(f.path); render(); },
  'dupe-none'() { dupes.selected.clear(); render(); },
  'dupe-menu'(path, el) { openMenu(el, [['Show in Finder', () => reveal(path)]]); },
  async 'dupe-trash'() {
    const list = dupeFiles().filter((f) => dupes.selected.has(f.path)), n = `${list.length} ${list.length === 1 ? 'copy' : 'copies'}`;
    if (dupes.busy || !await ask({ title: `Move ${n} to the Trash?`, yes: 'Move to Trash', body: `<p>About <b>${fmt(sum(list))}</b>. One copy of each file stays, and you can restore these until you empty the Trash.</p>
      ${card(list.map((f) => `<div class="row"><span class="txt"><span class="path">${esc(f.path)}</span></span>${sizeOf(f.size)}</div>`).join(''))}` })) return;
    dupes.busy = true; render();
    await attempt(async () => {
      const r = await api('/api/duplicates/trash', { paths: list.map((f) => f.path) });
      data.dupes.value.groups = r.groups; data.disk.value = r.disk; dupes.selected.clear();
      toast(r.failed.length ? `Moved ${r.moved} of ${list.length}. ${r.failed[0].path.split('/').pop()}: ${r.failed[0].error}` : 'Moved to the Trash. Empty it to get the space back.');
    });
    dupes.busy = false; render();
  },
});
