// Clean up: everything that can be cleared, from three scans, in one list. Risk decides the section:
// "Safe to clear" is rebuilt on its own, "Check first" may hold something you want.

const IDLE_DAYS = 30;
const GROUPS = {                                     // order within a section, and the summary line
  'System & apps': 'App caches and logs', 'Package managers': '', 'Idle projects': '', Editors: '', 'Xcode & simulators': '', Docker: '',
  'App web caches': '', 'App data': '', 'Build folders to check': '', 'Active projects': '',
};
const clean = { selected: new Set(), seen: new Set(), open: new Set(), busy: false, result: null };

function cleanItems() {
  const out = [];
  for (const i of data.clean.value || []) if (!i.disabled) out.push({ ...i, group: i.id === 'trash' ? 'Trash' : i.group });
  for (const i of data.projects.value?.items || []) {
    const idle = days(i.last) > IDLE_DAYS;
    out.push({ ...i, paths: [i.path], name: i.projectName, detail: `${i.kind}, last active ${ago(i.last)}`, note: i.risk === 'safe' ? '' : i.note,
      active: !idle, group: i.risk !== 'safe' ? 'Build folders to check' : idle ? 'Idle projects' : 'Active projects' });
  }
  // Items the first scan already covers are marked as overlapping, so nothing is listed or counted twice.
  for (const i of data.library.value?.items || []) if (i.canClear && !i.overlap) out.push({ ...i, group: i.risk === 'safe' ? 'App web caches' : 'App data' });
  for (const i of out) {
    i.safe = i.risk === 'safe';
    i.preset = i.safe && !i.active;
    if (!clean.seen.has(i.id)) { clean.seen.add(i.id); if (i.preset) clean.selected.add(i.id); }
  }
  return out;
}

function cleanGroups(items) {
  const order = [...Object.keys(GROUPS), 'Trash'], map = new Map();
  for (const i of items) {
    const id = `${i.safe ? 'safe' : 'check'}:${i.group}`;
    if (!map.has(id)) map.set(id, { id, safe: i.safe, name: i.group, items: [] });
    map.get(id).items.push(i);
  }
  for (const g of map.values()) {
    g.items.sort((a, b) => b.size - a.size);
    g.size = sum(g.items);
    const names = g.items.map((i) => i.name);
    g.summary = g.name === 'Active projects' ? `${plural(g.items.length, 'build folder')}. You'd need to reinstall`
      : g.name === 'Idle projects' ? `${plural(g.items.length, 'build folder')}, no activity for ${IDLE_DAYS} days`
      : g.name === 'Trash' ? 'Everything in it now'
      : names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '');
    g.title = (g.safe && GROUPS[g.name]) || g.name;
  }
  return [...map.values()].sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
}

const chosen = () => cleanItems().filter((i) => clean.selected.has(i.id));
const reclaimable = () => sum(cleanItems().filter((i) => i.preset));

function cleanRow(i) {
  const biggest = i.id === 'lib-caches' ? (data.library.value?.items || []).filter((x) => x.area === 'Caches').slice(0, 4).map((x) => `${esc(x.name)} ${fmt(x.size)}`).join(', ') : '';
  return `<div class="row kid"><input type="checkbox" ${attrs('pick', i.id)} aria-label="${esc(i.name)}" ${clean.selected.has(i.id) ? 'checked' : ''} ${clean.busy ? 'disabled' : ''}>
    ${text(esc(i.name), i.detail && esc(i.detail), i.note && esc(i.note), biggest && `Largest: ${biggest}`, i.warn && `<span class="bad">${esc(i.warn)}</span>`, i.running && '<span class="warn">Running now. Quit it first</span>',
      i.paths?.length && `<span class="path">${i.paths.slice(0, 2).map(esc).join('<br>')}${i.paths.length > 2 ? `<br>and ${i.paths.length - 2} more` : ''}</span>`)}
    ${sizeOf(i.size)}${i.paths?.length ? more('clean-menu', i.id, i.name) : ''}</div>`;
}

function groupRow(g) {
  const on = g.items.filter((i) => clean.selected.has(i.id)).length, open = clean.open.has(g.id);
  return `<div class="row"><input type="checkbox" ${attrs('pick-group', g.id)} aria-label="${esc(g.title)}" ${on === g.items.length ? 'checked' : on ? 'data-mixed' : ''} ${clean.busy ? 'disabled' : ''}>
    <button class="hit" ${attrs('open-group', g.id)} aria-expanded="${open}">${text(esc(g.title), esc(g.summary), ...(open ? [] : g.items.filter((i) => i.warn)).map((i) => `<span class="bad">${esc(i.warn)}</span>`))}${sizeOf(g.size)}${I.chev}</button></div>${open ? g.items.map(cleanRow).join('') : ''}`;
}

function resultBanner() {
  const r = clean.result;
  if (!r) return '';
  const close = `<button class="icon" ${attrs('dismiss', 'result')} aria-label="Dismiss" title="Dismiss">${I.close}</button>`;
  const problems = [...r.failed.map((x) => `${esc(x.name)}: ${esc(x.error)}`), ...r.notes.map(esc)];
  return (r.cleared ? banner('ok', `${fmt(r.freed)} freed`, `You now have ${fmt(data.disk.value?.free)} free.${r.freed < r.expected / 2 ? ' macOS can take a few minutes to release the rest.' : ''}`, close) : '')
    + (problems.length ? banner(r.failed.length ? 'bad' : 'warn', r.failed.length ? `${plural(r.failed.length, 'item')} could not be cleared` : 'Some files were left in place', problems.join('<br>'), r.cleared ? '' : close) : '');
}

const screens = {};
screens.clean = {
  title: 'Clean up', needs: ['clean', 'projects', 'library'],
  view() {
    const groups = cleanGroups(cleanItems());
    const waiting = pending(...this.needs), safe = groups.filter((g) => g.safe), check = groups.filter((g) => !g.safe);
    const errors = failed("Couldn't measure your caches", 'clean') + failed("Couldn't scan your projects", 'projects') + failed("Couldn't scan app data", 'library');
    const off = (data.clean.value || []).find((i) => i.disabled);
    const wait = waiting ? skeleton(safe.length ? 1 : 4) : '';
    return resultBanner() + errors
      + (safe.length || wait ? head('Safe to clear', waiting ? 'Measuring, up to a minute…' : 'Rebuilt or downloaded again when needed') + card(safe.map(groupRow).join('') + wait) : '')
      + (check.length ? head('Check first', 'May remove something you want') + card(check.map(groupRow).join('')) : '')
      + (!groups.length && !waiting && !errors ? empty('All clean', 'Nothing worth clearing right now.') : '')
      + (off ? `<p class="foot-note">${esc(off.note)}</p>` : '');
  },
  foot() {
    const items = cleanItems(), picked = items.filter((i) => clean.selected.has(i.id));
    if (!items.length) return '';
    return `<span class="grow">${picked.length ? `${plural(picked.length, 'item')} selected` : 'Nothing selected'}</span>
      ${clean.busy ? '' : button(picked.length ? 'Deselect all' : 'Select safe', picked.length ? 'pick-none' : 'pick-safe', '', 'lg')}
      ${button(clean.busy ? 'Cleaning up…' : `Clean up ${fmt(sum(picked))}…`, 'clean', '', 'lg primary', clean.busy || !picked.length)}`;
  },
};

const toggle = (set, id) => (set.has(id) ? set.delete(id) : set.add(id));
Object.assign(actions, {
  pick(id) { toggle(clean.selected, id); render(); },
  'pick-group'(id, el) {
    for (const i of cleanGroups(cleanItems()).find((g) => g.id === id)?.items || []) el.checked ? clean.selected.add(i.id) : clean.selected.delete(i.id);
    render();
  },
  'pick-none'() { clean.selected.clear(); render(); },
  'pick-safe'() { for (const i of cleanItems()) if (i.preset) clean.selected.add(i.id); render(); },
  'open-group'(id) { toggle(clean.open, id); render(); },
  'clean-menu'(id, el) { const i = cleanItems().find((x) => x.id === id); openMenu(el, [['Show in Finder', () => reveal(i.paths[0])]]); },
  dismiss() { clean.result = null; render(); },
  async clean() {
    const list = chosen(), risky = list.filter((i) => !i.safe);
    if (!list.length || clean.busy) return;
    // Riskiest first, so nothing that needs a look is hidden below the scroll.
    const lines = cleanGroups(list).sort((a, b) => a.safe - b.safe).map((g) => (g.safe
      ? `<div class="row">${text(esc(g.title), g.items.length > 1 ? esc(g.summary) : '')}${sizeOf(g.size)}</div>`
      : g.items.map((i) => `<div class="row">${text(esc(i.name), i.detail && esc(i.detail), i.note && esc(i.note), i.warn && `<span class="bad">${esc(i.warn)}</span>`)}${sizeOf(i.size)}</div>`).join(''))).join('');
    const ok = await ask({ title: `Clean up ${plural(list.length, 'item')}?`, yes: 'Clean up', danger: risky.length > 0,
      body: `<p>This frees about <b>${fmt(sum(list))}</b>. These files are <b>deleted, not moved to the Trash</b>.</p>${card(lines)}
        ${risky.length ? `<p class="bad">${plural(risky.length, 'item')} marked "Check first" can't be restored.</p>` : '<p>Apps rebuild or download them again when needed.</p>'}` });
    if (!ok) return;
    clean.busy = true; clean.result = null; render();
    try {
      const r = await api('/api/clear', { ids: list.map((i) => i.id) });
      const done = new Set(r.results.filter((x) => x.ok).map((x) => x.id)), name = (id) => { const i = list.find((x) => x.id === id); return i?.name || id; };
      for (const id of done) { clean.selected.delete(id); clean.seen.delete(id); }
      if (data.clean.value) data.clean.value = data.clean.value.filter((i) => !done.has(i.id));
      if (data.projects.value) data.projects.value.items = data.projects.value.items.filter((i) => !done.has(i.id));
      if (data.library.value) data.library.value.items = data.library.value.items.filter((i) => !done.has(i.id) && !(done.has('lib-caches') && i.area === 'Caches'));
      data.disk.value = r.disk;
      clean.result = { freed: r.freed, expected: sum(list.filter((i) => done.has(i.id))), cleared: done.size, failed: r.results.filter((x) => !x.ok).map((x) => ({ ...x, name: name(x.id) })), notes: r.results.map((x) => x.note).filter(Boolean) };
    } catch (e) { clean.result = { freed: 0, expected: 0, cleared: 0, notes: [], failed: [{ name: 'Clean up', error: e.message }] }; }
    clean.busy = false; render(); $('#scroll').scrollTop = 0; native('refresh');
  },
});
