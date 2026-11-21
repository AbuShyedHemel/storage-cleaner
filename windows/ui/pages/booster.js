// Booster: one-click boost, startup apps and reversible performance settings.

let btab = 'startup';
const BTABS = ['startup', 'settings', 'tips'];

async function boost(b) {
  const ok = await confirmBox('Boost now?', `<p>Vela will:</p><ul>
    <li><b>Free up memory</b><div class="note">Asks every app to return memory it isn't using right now${IS_ADMIN ? ', and clears the standby cache' : ''}.</div></li>
    <li><b>Delete temporary files</b><div class="note">Temp folder, crash dumps and error reports${IS_ADMIN ? ', Windows temp and update download caches' : ''}.</div></li></ul>
    <p class="note" style="white-space:normal">No caches that cost a re-download, no browser data, nothing in your folders.</p>`, 'Boost');
  if (!ok) return;
  const label = b?.innerHTML;
  if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Boosting…'; }
  try {
    const r = await api('boost', {});
    toast(`Freed ${fmt(r.ram.freed)} of memory and ${fmt(r.disk.freed)} of disk space.`, 6000);
    loaded.storage = false; loaded.running = false; loaded.home = false;
    if (page === 'home') loadHome();
  } catch (e) { toast(e.message); }
  if (b && b.isConnected) { b.disabled = false; b.innerHTML = label; }
  live();
}

function loadBooster(tab) {
  const el = $('#p-booster');
  el.innerHTML = `${pageHead('booster', 'Make your PC feel faster: free memory and temp files, start fewer apps, and turn on lighter Windows settings.')}
    <div class="card qa" style="grid-template-columns:44px minmax(0,1fr) auto;padding:16px 18px;border-bottom:1px solid var(--card-line)"><span class="chip lg" style="--c:${cat('booster').color}">${ICON.bolt}</span>
      <div><b>Boost now</b><div class="note" style="white-space:normal">Frees memory and deletes temp files, crash dumps and error reports. Safe to run any time.</div></div>
      <div class="fx"><button class="btn" id="b-free">${ICON.broom}Free up memory</button><button class="btn primary" id="b-boost">${ICON.bolt}Boost now</button></div></div>
    <div class="tabs" id="btabs" style="margin-top:18px">
      <button data-tab="startup">Startup apps<span class="count" id="c-startup"></span></button>
      <button data-tab="settings">Performance settings<span class="count" id="c-settings"></span></button>
      <button data-tab="tips">Tips</button>
    </div>
    <div id="b-startup"></div><div id="b-settings" hidden></div><div id="b-tips" hidden></div>`;
  $('#b-boost').onclick = (e) => boost(e.currentTarget);
  $('#b-free').onclick = (e) => optimize(e.currentTarget);
  $$('#btabs button').forEach((b) => (b.onclick = () => go('booster/' + b.dataset.tab)));
  bLoaded.clear();
  showBTab(BTABS.includes(tab) ? tab : btab);
}

const bLoaded = new Set();
function showBTab(t) {
  if (!BTABS.includes(t)) t = 'startup';
  btab = t;
  $$('#btabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  for (const k of BTABS) $('#b-' + k).hidden = k !== t;
  if (!bLoaded.has(t)) { bLoaded.add(t); ({ startup: loadStartup, settings: loadSettings, tips: loadTips })[t](); }
}

// ---------- startup apps ----------
async function loadStartup() {
  const el = $('#b-startup');
  el.innerHTML = `<div class="card loading"><span class="spin"></span>Reading startup apps…</div>`;
  try {
    const items = await api('startup');
    const onCount = items.filter((i) => i.enabled).length;
    navBadge('booster', String(onCount));
    $('#c-startup').textContent = onCount;
    const needAdmin = items.some((i) => i.needsAdmin);
    const row = (i) => `<div class="row nolead" data-id="${esc(i.id)}">
      <div class="main"><div class="name"><span>${esc(i.title)}</span>${i.impact ? `<span class="badge ${i.impact}">${i.impact} impact</span>` : ''}${i.missing ? '<span class="badge warn">App not found</span>' : ''}${i.source === 'store' ? '<span class="badge info">Store app</span>' : ''}</div>
        <div class="note">${esc([i.company, i.ws ? `using ${fmt(i.ws)} now` : i.enabled ? 'not running now' : '', i.scope === 'machine' ? 'all users' : ''].filter(Boolean).join(' · '))}</div>
        <div class="path">${esc(i.command || '')}</div></div>
      <div class="side"><span class="swlabel">${i.enabled ? 'On' : 'Off'}</span><label class="sw"><input type="checkbox" ${i.enabled ? 'checked' : ''} ${i.needsAdmin || i.locked ? 'disabled' : ''} aria-label="Start ${esc(i.title)} at sign-in"><span></span></label></div></div>`;
    const on = items.filter((i) => i.enabled), off = items.filter((i) => !i.enabled);
    el.innerHTML = `${needAdmin ? adminBanner('Apps installed for all users can only be changed as administrator.') : ''}
      <div class="toolbar"><div class="grow hint">Apps that launch when you sign in. Turning one off only stops it starting automatically: nothing is uninstalled, and Task Manager shows the same switch.</div><button class="btn sm" id="su-refresh">${ICON.refresh}Refresh</button></div>
      <div class="card list" style="margin-bottom:10px"><h3><span>Start at sign-in</span><span>${on.length}</span></h3>${on.map(row).join('') || '<div class="empty">Nothing starts automatically.</div>'}</div>
      ${off.length ? `<div class="card list"><h3><span>Turned off</span><span>${off.length}</span></h3>${off.map(row).join('')}</div>` : ''}`;
    $('#su-refresh').onclick = loadStartup;
    $$('.row[data-id]', el).forEach((r) => {
      $('.main', r).onclick = () => r.classList.toggle('open');
      const cb = $('input', r);
      cb.onchange = async () => {
        cb.disabled = true;
        try { await api('startup', { id: r.dataset.id, enabled: cb.checked }); $('.swlabel', r).textContent = cb.checked ? 'On' : 'Off'; toast(`${items.find((i) => i.id === r.dataset.id).title} will ${cb.checked ? 'start' : 'no longer start'} at sign-in.`); loaded.home = false; }
        catch (e) { cb.checked = !cb.checked; toast(e.message); }
        cb.disabled = false;
      };
    });
  } catch (e) { el.innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
}

// ---------- performance settings ----------
async function loadSettings() {
  const el = $('#b-settings');
  el.innerHTML = `<div class="card loading"><span class="spin"></span>Reading settings…</div>`;
  try {
    const tw = await api('tweaks');
    const rec = tw.filter((t) => t.recommended && !t.on && t.available && !t.locked);
    $('#c-settings').textContent = rec.length ? `${rec.length} to apply` : '';
    el.innerHTML = `
      <div class="toolbar"><div class="grow hint">Windows settings that make your PC feel faster. Every switch can be turned back. ${rec.length ? `${rec.length} recommended setting${rec.length === 1 ? '' : 's'} not applied yet.` : 'All recommended settings are applied.'}</div>${rec.length ? `<button class="btn primary" id="tw-rec">${ICON.bolt}Apply recommended</button>` : ''}</div>
      <div class="card list">${tw.map((t) => `<div class="row nolead" data-id="${t.id}"><div class="main"><div class="name"><span>${esc(t.name)}</span>${t.recommended ? '<span class="badge accent">Recommended</span>' : `<span class="badge ${t.risk}">${t.risk === 'caution' ? 'optional' : t.risk}</span>`}${t.locked ? '<span class="badge info">Admin</span>' : ''}</div><div class="note" style="white-space:normal">${esc(t.note)}</div></div>
        <div class="side"><span class="swlabel">${t.on ? 'On' : 'Off'}</span><label class="sw"><input type="checkbox" ${t.on ? 'checked' : ''} ${t.locked || !t.available ? 'disabled' : ''} aria-label="${esc(t.name)}"><span></span></label></div></div>`).join('')}</div>
      ${tw.some((t) => t.locked) ? `<div style="margin-top:10px">${adminBanner('Hibernation can only be changed as administrator.')}</div>` : ''}`;
    $$('.row[data-id]', el).forEach((r) => {
      const cb = $('input', r);
      cb.onchange = async () => {
        const t = tw.find((x) => x.id === r.dataset.id);
        if (t.id === 'hibernate' && cb.checked && !(await confirmBox('Turn off hibernation?', `<p>${esc(t.note)}</p>`, 'Turn off'))) { cb.checked = false; return; }
        cb.disabled = true;
        try { await api('tweaks', { id: t.id, on: cb.checked }); $('.swlabel', r).textContent = cb.checked ? 'On' : 'Off'; toast(`${t.name}: ${cb.checked ? 'on' : 'off'}.`); loaded.home = false; }
        catch (e) { cb.checked = !cb.checked; toast(e.message); }
        cb.disabled = false;
      };
    });
    $('#tw-rec') && ($('#tw-rec').onclick = async () => {
      const ok = await confirmBox('Apply recommended settings?', `<ul>${rec.map((t) => `<li><b>${esc(t.name)}</b><div class="note">${esc(t.note)}</div></li>`).join('')}</ul><p class="hint">You can turn each one back off here.</p>`, 'Apply');
      if (!ok) return;
      for (const t of rec) { try { await api('tweaks', { id: t.id, on: true }); } catch (e) { toast(e.message); } }
      toast('Recommended settings applied.'); loaded.home = false; loadSettings();
    });
  } catch (e) { el.innerHTML = `<div class="card err">${esc(e.message)}</div>`; }
}

function loadTips() {
  $('#b-tips').innerHTML = `<div class="card pad hint" style="font-size:13px;line-height:1.7">
    1. <b>Restart regularly.</b> Shut down with Fast Startup on doesn't clear memory; Restart does.<br>
    2. <b>Keep fewer apps and tabs open.</b> On 8 GB of RAM, each Chrome tab or Electron app (Slack, Discord, VS Code) can take 100–500 MB.<br>
    3. <b>Turn off startup apps</b> you don't need the moment you sign in.<br>
    4. <b>Keep 20% of drive ${esc(disk?.drive || 'C:')} free</b> so Windows has room for updates and virtual memory.<br>
    5. <b>Hardware:</b> moving from 8 to 16 GB of RAM, or from a hard disk to an SSD, beats any software tweak.</div>`;
}

PAGES.booster = { load: loadBooster, tab: showBTab };
{
  const c = cat('booster'), cmd = (name, note, icon, keys, run) => ({ group: 'Booster', name, note, icon, color: c.color, keys, run });
  addCommands([
    cmd('Boost now', 'Free memory and delete temp files', ICON.bolt, 'speed fast optimize', () => boost()),
    cmd('Startup apps', 'Choose what starts when you sign in', ICON.rocket, 'boot sign-in autostart', () => go('booster/startup')),
    cmd('Performance settings', 'Power mode, animations, transparency…', ICON.gauge, 'tweaks power animations', () => go('booster/settings')),
  ]);
}
