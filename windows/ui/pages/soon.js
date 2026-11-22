// Tools that are planned but not built yet: each page says what it will do.

const SOON = {
  controller: {
    lede: 'Control your PC from one place instead of hunting through Settings.',
    live: [
      { id: 'screen-off', icon: ICON.moon, name: 'Turn off the screen', note: 'Turns the display off in a moment, without locking or sleeping. Move the mouse or press a key to turn it back on.', btn: 'Turn off screen' },
    ],
    plan: [
      ['Sound', 'Volume, mute and which speaker or headset plays sound.'],
      ['Display', 'Brightness, night light and dark mode.'],
      ['Connections', 'Wi-Fi, Bluetooth and airplane mode.'],
      ['Power', 'Power mode, and timers to sleep, restart or shut down.'],
      ['Quick actions', 'Lock, empty the Recycle Bin, Do not disturb.'],
    ],
  },
  opener: {
    lede: 'Find and open any app in a keystroke, or open a whole set of apps together.',
    plan: [
      ['Search every app', 'Desktop and Store apps, with your favourites and recent apps first.'],
      ['Workspaces', 'One click opens a set of apps, folders and websites, for example “Work” or “Gaming”.'],
      ['Quick launcher', 'A global shortcut that opens a search box over any app.'],
    ],
  },
  uninstaller: {
    lede: 'See every installed app with its size, and remove the ones you do not use.',
    plan: [
      ['Every app in one list', 'Size, install date and publisher, for desktop and Store apps.'],
      ['Remove several at once', 'Tick apps and uninstall them one after another.'],
      ['Clean up leftovers', 'Find folders apps leave behind in AppData after uninstalling.'],
      ['Update apps', 'Update all apps at once through winget.'],
    ],
    action: ['ms-settings:appsfeatures', 'Open Installed apps in Windows'],
  },
  assistant: {
    lede: 'Ask Vela in plain words. It reads your PC’s state and suggests fixes you approve.',
    plan: [
      ['Use your own AI key', 'Claude, OpenAI or Gemini, or a local model that works offline. Your key is stored encrypted on this PC.'],
      ['Ask anything about your PC', '“Why is my PC slow?”, “My Wi-Fi keeps dropping”, “Free up 20 GB”.'],
      ['Suggestions you approve', 'Answers come with action cards. Nothing changes until you click Approve.'],
      ['You see what is sent', 'Vela shows exactly what it sends to the AI provider.'],
    ],
  },
};

function loadSoon(id) {
  const s = SOON[id];
  const el = $('#p-' + id);
  el.innerHTML = `${pageHead(id, s.lede)}
    ${s.live ? `<div class="card list" style="margin-bottom:14px">${s.live.map((a) => `<div class="qa"><div class="q">${a.icon}</div><div><b>${esc(a.name)}</b><div class="note" style="white-space:normal">${esc(a.note)}</div></div><button class="btn" data-live="${a.id}">${esc(a.btn)}</button></div>`).join('')}</div>` : ''}
    <div class="banner"><span>${ICON.spark}</span><div class="grow"><b>Coming soon.</b> ${s.live ? 'More controls are being built.' : 'This tool is being built.'} Here is what it will do.</div></div>
    <div class="card soonbox"><ul class="plan">${s.plan.map(([t, d]) => `<li>${ICON.check}<div><b>${esc(t)}</b><span>${esc(d)}</span></div></li>`).join('')}</ul></div>
    ${s.action ? `<div class="fx" style="margin-top:14px"><button class="btn" id="soon-act">${ICON.open}${esc(s.action[1])}</button></div>` : ''}`;
  if (s.action) $('#soon-act').onclick = () => openTarget(s.action[0]);
  $$('[data-live]', el).forEach((b) => (b.onclick = () => runLive(b.dataset.live)));
}

async function runLive(id) {
  if (id === 'screen-off') toast('Turning off the screen…', 2000);
  try { await api('action', { id }); } catch (e) { toast(e.message); }
}

for (const id of Object.keys(SOON)) PAGES[id] = { load: () => loadSoon(id) };
addCommands([
  { group: 'Controller', name: 'Turn off the screen', note: 'Display off now; any key turns it back on', icon: ICON.moon, color: cat('controller').color, keys: 'display monitor screen off black', run: () => runLive('screen-off') },
]);
