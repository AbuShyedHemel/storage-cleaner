// Running Apps: what is using memory right now, grouped by app, with End.

let runFilter = '';

async function loadRunning() {
  const el = $('#p-running');
  const lede = 'What is running and how much memory each app uses. Free up memory or end apps you do not need.';
  if (!el.innerHTML) el.innerHTML = `${pageHead('running', lede)}<div class="card loading"><span class="spin"></span>Reading running apps…</div>`;
  try {
    const r = await api('memory');
    setAdmin(r.isAdmin);
    const m = r.mem;
    const inUse = m.total - m.available;
    const compressed = Math.max(0, m.compressed);
    const standby = Math.max(0, m.standby);
    const free = Math.max(0, m.available - standby);
    const used = Math.max(0, inUse - compressed);
    const commitPct = pct(m.commit, m.commitLimit);
    el.innerHTML = `
      ${pageHead('running', lede)}
      ${adminBanner('Run as administrator to also clear the standby cache (the deepest clean Windows allows).')}
      <div class="card pad">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
          <div><div class="hint">Memory in use</div><div style="font:600 30px/1.1 'Segoe UI Variable Display','Segoe UI'">${fmt(inUse)} <span style="font-size:15px;color:var(--muted);font-weight:400">of ${fmt(m.total)} · ${m.load}%</span></div></div>
          <div class="fx"><button class="btn" id="m-refresh">${ICON.refresh}Refresh</button><button class="btn primary" id="m-opt">${ICON.broom}Free up memory</button></div>
        </div>
        <div class="membar"><i style="width:${pct(used, m.total)}%;background:var(--ram)" title="In use"></i><i style="width:${pct(compressed, m.total)}%;background:var(--ram2)" title="Compressed"></i><i style="width:${pct(standby, m.total)}%;background:var(--cache)" title="Cached"></i></div>
        <div class="legend">
          <div><span class="dot" style="background:var(--ram)"></span>In use by apps<b>${fmt(used)}</b></div>
          <div><span class="dot" style="background:var(--ram2)"></span>Compressed<b>${fmt(compressed)}</b></div>
          <div><span class="dot" style="background:var(--cache)"></span>Cached (standby)<b>${m.standby < 0 ? '–' : fmt(standby)}</b></div>
          <div><span class="dot" style="background:var(--free)"></span>Free<b>${fmt(free)}</b></div>
          <div>Committed<b>${fmt(m.commit)} / ${fmt(m.commitLimit)}</b></div>
          <div>Processes<b>${m.processes}</b></div>
        </div>
        ${commitPct > 85 ? `<div class="banner warn" style="margin:14px 0 0">Virtual memory is ${Math.round(commitPct)}% committed. Close apps you aren't using, or Windows may freeze or close apps.</div>` : ''}
        <p class="hint" style="margin:14px 0 0">Cached memory is a speed-up, not waste: Windows hands it to apps instantly when needed. Real slowdowns come from the <b>In use</b> part, so closing heavy apps helps more than any cleaner.</p>
      </div>
      <h2>Apps and processes<span class="sub">Grouped by app · memory in use now</span></h2>
      <div class="toolbar"><input class="field grow" id="run-q" type="search" placeholder="Search running apps" value="${esc(runFilter)}" aria-label="Search running apps"><span class="hint" id="run-n"></span></div>
      <div class="card list" id="run-list">${r.groups.map((g) => `
        <div class="row nolead" data-id="${esc(g.id)}" data-q="${esc(`${g.title || ''} ${g.name} ${g.company || ''}`.toLowerCase())}">
          <div class="main"><div class="name"><span>${esc(g.title || g.name)}</span>${g.count > 1 ? `<span class="badge info">${g.count}</span>` : ''}${g.critical ? '<span class="badge info">Windows</span>' : g.service ? '<span class="badge info">Service</span>' : ''}${g.self ? '<span class="badge accent">This app</span>' : ''}</div>
          <div class="note">${esc([g.company, g.name + '.exe', g.cpu >= 1 ? `CPU ${g.cpu}%` : ''].filter(Boolean).join(' · '))}</div></div>
          <div class="side"><div class="sizecol"><div class="size">${fmt(g.ws)}</div><div class="sbar"><i style="width:${pct(g.ws, r.groups[0].ws)}%"></i></div></div>
          ${g.canEnd ? `<button class="btn sm" data-end="${esc(g.id)}">End</button>` : '<span style="width:52px"></span>'}</div>
        </div>`).join('')}<div class="empty" id="run-none" hidden>No running app matches.</div></div>`;
    $('#m-refresh').onclick = loadRunning;
    $('#m-opt').onclick = () => optimize($('#m-opt'));
    $('#run-q').oninput = (e) => { runFilter = e.target.value; filterRunning(); };
    filterRunning();
    $$('[data-end]', el).forEach((b) => (b.onclick = () => endApp(r.groups.find((g) => g.id === b.dataset.end))));
  } catch (e) { el.innerHTML = `${pageHead('running', lede)}<div class="card err">${esc(e.message)}</div>`; }
}

function filterRunning() {
  const q = runFilter.trim().toLowerCase();
  let n = 0;
  $$('#run-list .row').forEach((r) => { const hit = !q || r.dataset.q.includes(q); r.hidden = !hit; n += hit; });
  $('#run-none').hidden = n > 0;
  $('#run-n').textContent = `${n} app${n === 1 ? '' : 's'}`;
}

async function optimize(b) {
  const label = b?.innerHTML;
  if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Freeing…'; }
  try {
    const r = await api('memory/optimize', { deep: true });
    toast(`Freed ${fmt(r.freed)}${r.purged ? ' (including the standby cache)' : ''}. ${r.trimmed} apps trimmed.`, 6000);
  } catch (e) { toast(e.message); }
  if (b && b.isConnected) { b.disabled = false; b.innerHTML = label; }
  loaded.home = false;
  if (page === 'running') loadRunning(); else loaded.running = false;
  live();
}

async function endApp(g) {
  const ok = await confirmBox(`End ${g.title || g.name}?`, `<p>Closes all ${g.count} process${g.count === 1 ? '' : 'es'} of <b>${esc(g.name)}.exe</b> immediately and frees about <b>${fmt(g.ws)}</b>.</p><p>Unsaved work in this app will be lost.</p>`, 'End app', true);
  if (!ok) return;
  try { const r = await api('memory/end', { id: g.id }); toast(`Ended ${g.title || g.name}. Freed ${fmt(r.freed)}.`); } catch (e) { toast(e.message); }
  loaded.home = false;
  loadRunning(); live();
}

PAGES.running = { load: loadRunning };
{
  const c = cat('running');
  addCommands([
    { group: 'Running Apps', name: 'Free up memory', note: 'Ask every app to hand back memory it is not using', icon: ICON.broom, color: c.color, keys: 'ram optimize clean memory', run: () => optimize() },
    { group: 'Running Apps', name: 'See what is using memory', note: 'Apps grouped by name, with End', icon: c.icon, color: c.color, keys: 'ram processes task end kill', run: () => go('running') },
  ]);
}
