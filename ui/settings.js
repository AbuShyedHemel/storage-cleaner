// Settings, and the welcome screen that asks for the important ones before the first scan.

const prefs = { login: null, notify: null };                             // known by the Mac app only, see nativeState below
const conf = () => data.settings.value || {};
const toggleRow = (key, title, detail, on, dis = false) => `<label class="row">${text(title, detail)}<input type="checkbox" class="switch" id="set-${key}" ${attrs('set', key)} ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}></label>`;

const general = () => (IN_APP ? toggleRow('login', 'Open at login', 'Keep it in the menu bar after a restart', prefs.login, prefs.login === null) : '')
  + `<div class="row">${text('Low space alert', prefs.notify === false && conf().alert ? '<span class="warn">Notifications are off for Deckhand in System Settings</span>' : IN_APP ? 'Notify me when free space drops below this' : 'Shown by the menu bar app')}
    <select id="set-alert" ${attrs('set-alert', '')} aria-label="Low space alert">${(conf().alerts || []).map((n) => `<option value="${n}" ${n === conf().alert ? 'selected' : ''}>${n ? `${n} GB` : 'Off'}</option>`).join('')}</select></div>`;
const workspaces = () => toggleRow('ports', 'Ports', 'Local servers that are running, for developers', conf().ports) + toggleRow('ai', 'AI', 'AI tools and Claude accounts on this Mac', conf().ai);
const access = () => `<div class="row">${text('Full Disk Access', conf().fullAccess ? 'On. Everything can be measured' : 'Optional. Without it, macOS asks folder by folder and some sizes are missing')}
  ${conf().fullAccess ? '<span class="tag ok">On</span>' : IN_APP ? button('Open System Settings', 'privacy') : ''}</div>`;

screens.settings = {
  title: 'Settings', needs: ['settings'],
  view() {
    const c = data.settings.value;
    if (!c) return failed("Couldn't read your settings", 'settings') || card(skeleton(5));
    return head('General') + card(general())
      + head('Show in Deckhand') + card(workspaces())
      + head('Project folders', c.foldersLocked ? '' : `<button class="link" ${attrs('folder-add', '')}>Add folder…</button>`)
      + card(c.folders.length ? c.folders.map((f) => `<div class="row">${I.folder}${text(esc(f))}${c.foldersLocked ? '' : `<button class="icon" ${attrs('folder-remove', f)} aria-label="Remove ${esc(f)}" title="Remove">${I.close}</button>`}</div>`).join('') : empty('No folders', 'Add the folders you keep projects in.'))
      + `<p class="foot-note">${c.foldersLocked ? 'Set by PROJECT_ROOTS.' : 'Clean up looks here for build folders such as node_modules.'}</p>`
      + head('Privacy') + card(access()) + '<p class="foot-note">Deckhand works only on this Mac. It sends nothing anywhere.</p>';
  },
};

screens.welcome = {
  title: 'Welcome', needs: ['settings'],
  view: () => (data.settings.value ? `<div class="hello">${I.anchor}<h2>Welcome to Deckhand</h2><p>It finds what is filling your Mac and clears what is safe. Nothing is removed until you confirm it.</p></div>
    ${head('Set it up')}${card(general() + access())}${head('Also show')}${card(workspaces())}<p class="foot-note">You can change all of this later in Settings.</p>` : failed("Couldn't start", 'settings') || card(skeleton(5))),
  foot: () => `<span class="grow">macOS may ask for access to your folders next.</span>${button('Get started', 'welcomed', '', 'lg primary', !data.settings.value)}`,
};

const saveSettings = (patch) => attempt(async () => {
  try { data.settings.value = await api('/api/settings', patch); } finally { render(); }
  native('refresh');
});
async function addFolder(path) {
  await saveSettings({ folders: [...conf().folders, path] });
  data.projects.value = null; load('projects');
}

Object.assign(actions, {
  set(key, el) { if (key === 'login') { prefs.login = null; native(el.checked ? 'login-on' : 'login-off'); render(); } else saveSettings({ [key]: el.checked }); },
  'set-alert'(_, el) { if (+el.value) native('notify'); saveSettings({ alert: +el.value }); },
  privacy: () => native('privacy'),
  async 'folder-add'() {
    if (IN_APP) return native('pick-folder');
    if (await ask({ title: 'Add a project folder', yes: 'Add', body: '<input class="text" id="folder-path" aria-label="Folder" placeholder="~/Work" spellcheck="false">' })) addFolder($('#folder-path').value.trim());
  },
  async 'folder-remove'(f) { await saveSettings({ folders: conf().folders.filter((x) => x !== f) }); data.projects.value = null; load('projects'); },
  async welcomed() { await saveSettings({ welcomed: true }); if (conf().welcomed) start(); },
});

// Called by the Mac app.
window.nativeState = (s) => { Object.assign(prefs, s); render(); };
window.folderPicked = (path) => addFolder(path);
