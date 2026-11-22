// Fixers: one-click fixes for common Windows problems, and shortcuts to the
// Windows settings that fix the rest.

const FIXES = [
  { id: 'fix-bluetooth', icon: ICON.bluetooth, name: 'Bluetooth not working', note: 'Finds a Bluetooth chip that dropped out (for example “Unknown USB Device, Device Descriptor Request Failed”), resets it and the USB hub it is on, restarts the Bluetooth service and rescans. Other USB devices may disconnect for a few seconds. If Bluetooth isn’t back, run it again or restart and run it again.', btn: 'Fix Bluetooth', admin: true },
  { id: 'usb-suspend-off', icon: ICON.plug, name: 'Bluetooth or USB keeps disconnecting', note: 'Turns off USB selective suspend while plugged in, so Windows stops powering down the Bluetooth chip and other USB devices to save energy. Change it back in Control Panel › Power Options › Advanced settings.', btn: 'Keep USB powered', admin: true },
  { id: 'fix-screen-wake', icon: ICON.monitor, name: 'Screen turns back on by itself', note: 'Stops mice from waking the PC (a tiny mouse movement is enough) and turns off wake timers. The keyboard and power button still wake it. Re-allow a mouse in Device Manager › the mouse › Power Management.', btn: 'Fix screen wake', admin: true },
  { id: 'fix-time', icon: ICON.clock, name: 'Clock is wrong', note: 'Resets the Windows Time service, sets reliable time servers (time.windows.com, time.google.com, pool.ntp.org) and syncs the clock now.', btn: 'Fix the clock', admin: true },
  { id: 'restart-explorer', icon: ICON.refresh, name: 'Taskbar, Start or File Explorer frozen', note: 'Restarts Windows Explorer. Fixes a frozen or laggy taskbar, Start menu or File Explorer. Open folder windows close.', btn: 'Restart Explorer' },
  { id: 'optimize-drive', icon: ICON.drive, name: 'Drive feels slow', note: 'Sends TRIM to an SSD (or defragments a hard disk) so writes stay fast. Can take a few minutes.', btn: 'Optimize', admin: true },
];
// Planned next (shown so people know what is coming).
const FIXES_SOON = [
  [ICON.link, 'Internet not working', 'Flush DNS and reset the network stack.'],
  [ICON.pulse, 'No sound', 'Restart the Windows audio services.'],
  [ICON.file, 'Printer stuck', 'Clear the print queue and restart the spooler.'],
  [ICON.update, 'Windows Update stuck', 'Reset the update services and download cache.'],
  [ICON.apps, 'Broken icons or thumbnails', 'Rebuild the icon and thumbnail caches.'],
  [ICON.search, 'Search not finding files', 'Rebuild the search index.'],
  [ICON.shield, 'Repair system files', 'Run SFC and DISM to repair Windows.'],
];
const LINKS = [
  ['ms-settings:windowsupdate', 'Windows Update', ICON.update],
  ['ms-settings:bluetooth', 'Bluetooth & devices', ICON.bluetooth],
  ['ms-settings:dateandtime', 'Date & time', ICON.clock],
  ['ms-settings:storagesense', 'Storage settings', ICON.drive],
  ['ms-settings:powersleep', 'Power & battery', ICON.bolt],
  ['ms-settings:appsfeatures', 'Installed apps', ICON.apps],
  ['taskmgr', 'Task Manager', ICON.pulse],
  ['logs', 'Vela action log', ICON.log],
];

function loadFixers() {
  const el = $('#p-fixers');
  const needAdmin = FIXES.some((q) => q.admin) && !IS_ADMIN;
  el.innerHTML = `${pageHead('fixers', 'One-click fixes for common Windows problems. Each one says what it does before it runs.')}
    ${needAdmin ? adminBanner('Some fixes need administrator rights.') : ''}
    <div class="card list">${FIXES.map((q) => `<div class="qa"><div class="q">${q.icon}</div><div><b>${esc(q.name)}</b>${q.admin && !IS_ADMIN ? ' <span class="badge info">Admin</span>' : ''}<div class="note" style="white-space:normal">${esc(q.note)}</div></div><button class="btn" data-act="${q.id}" ${q.admin && !IS_ADMIN ? 'disabled' : ''}>${esc(q.btn)}</button></div>`).join('')}</div>
    <h2>Coming next<span class="sub">More fixes are on the way</span></h2>
    <div class="card list">${FIXES_SOON.map(([icon, name, note]) => `<div class="qa soon"><div class="q">${icon}</div><div><b>${esc(name)}</b><div class="note" style="white-space:normal">${esc(note)}</div></div><span class="badge info">Soon</span></div>`).join('')}</div>
    <h2>Windows shortcuts</h2>
    <div class="fx">${LINKS.map(([t, n, i]) => `<button class="btn" data-open="${t}">${i}${esc(n)}</button>`).join('')}</div>`;
  $$('[data-act]', el).forEach((b) => (b.onclick = () => runFix(b.dataset.act, b)));
  $$('[data-open]', el).forEach((b) => (b.onclick = () => openTarget(b.dataset.open)));
}

async function runFix(id, b) {
  const q = FIXES.find((x) => x.id === id);
  if (q.admin && !IS_ADMIN) return toast('Run Vela as administrator for this fix.');
  if (!(await confirmBox(q.btn + '?', `<p>${esc(q.note)}</p>`, q.btn))) return;
  const label = b?.innerHTML;
  if (b) { b.disabled = true; b.innerHTML = '<span class="spin"></span>Working…'; }
  try { const r = await api('action', { id: q.id }); await showResult(q.name, `<p>${esc(r.message)}</p>`); }
  catch (e) { await showResult(q.name, `<p style="color:var(--bad)">${esc(e.message)}</p>`); }
  if (b && b.isConnected) { b.disabled = false; b.innerHTML = label; }
}

const openTarget = (t) => api('open', { target: t }).catch((e) => toast(e.message));

PAGES.fixers = { load: loadFixers };
{
  const c = cat('fixers');
  addCommands([
    ...FIXES.map((q) => ({ group: 'Fixers', name: q.btn, note: q.name, icon: q.icon, color: c.color, keys: 'fix repair', run: () => runFix(q.id) })),
    ...LINKS.map(([t, n, i]) => ({ group: 'Windows', name: n, note: 'Opens in Windows', icon: i, keys: 'settings open', run: () => openTarget(t) })),
    { group: 'Windows', name: 'Run as administrator', note: 'Unlock system caches, standby memory and more', icon: ICON.shield, keys: 'admin elevate uac', run: () => (IS_ADMIN ? toast('Vela is already running as administrator.') : elevate()) },
  ]);
}
