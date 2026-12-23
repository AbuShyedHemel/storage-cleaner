// AI: Claude accounts you can switch between, other AI tools, and what removed tools left behind.

const ai = { busy: false };
const TARGET = { code: 'Claude Code', desktop: 'Claude Desktop' };
const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const letter = (s) => esc((String(s || '').match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase());
const tile = (name) => `<span class="tile" aria-hidden="true">${letter(name)}</span>`;
const nameOf = (a) => a.label || a.name || a.email || `Account ${String(a.accountUuid || a.id).slice(0, 8)}`;
const uniq = (list) => [...new Set(list.filter(Boolean))].map(esc).join(', ');
const savedAccount = (id) => { const [t, key] = id.split(':'); return [t, data.accounts.value[t].items.find((a) => a.id === key)]; };

// A card per app: the app, then one row per account with the one in use first.
function accountCard(tool) {
  const t = tool.switch, part = data.accounts.value[t], live = part.live, saved = new Map(part.items.map((a) => [a.id, a]));
  const current = live && { ...live, ...saved.get(live.id), email: live.email || saved.get(live.id)?.email, active: true };
  const list = [...(current ? [current] : []), ...part.items.filter((a) => a.id !== live?.id)];
  const rows = list.map((a) => {
    const id = `${t}:${a.id}`, name = nameOf(a), kept = saved.has(a.id);
    const detail = uniq([a.email, a.org].filter((x) => x !== name)) || (kept ? `Login saved ${ago(a.savedAt)}` : 'Login not saved yet');
    return `<div class="row account ${a.active ? 'active' : ''}"><span class="tile person" aria-hidden="true" style="background:hsl(${hue(a.email || a.id)} 50% 40%)">${letter(name)}</span>
      ${text(`${esc(name)}${a.plan ? ` <span class="tag plan">${esc(a.plan)}</span>` : ''}`, detail)}
      ${a.active ? (kept ? '<span class="tag ok">In use</span>' : button('Save login', 'login-save', t, '', ai.busy)) : button('Switch', 'login-switch', id, 'primary', ai.busy)}
      ${kept ? more('login-menu', id, name) : ''}</div>`;
  }).join('');
  const n = t === 'desktop' ? part.hiddenSessions : 0;
  return card(`<div class="row">${tile(tool.name)}${text(`${esc(tool.name)} <span class="sub">${esc(tool.version)}</span>`, list.length ? plural(list.length, 'account') : 'Not signed in')}${button('Add account…', 'login-add', t, '', ai.busy)}</div>${rows}`)
    + (n ? banner('warn', `${plural(n, 'local session')} ${n === 1 ? "isn't" : "aren't"} listed under this account`, `${n === 1 ? 'It belongs' : 'They belong'} to your other accounts.`, button(`Show ${n === 1 ? 'it' : 'them'} here`, 'login-sessions', '', '', ai.busy)) : '');
}

const toolRow = (t) => `<div class="row">${tile(t.name)}${text(`${esc(t.name)} <span class="sub">${esc(t.version)}</span>`,
  t.account ? uniq([t.account.name, t.account.email, t.account.plan, t.account.detail]) : t.models.length ? uniq(t.models) : t.canRead ? 'Not signed in' : 'Installed')}</div>`;

screens.ai = {
  title: 'AI', needs: ['tools', 'accounts'],
  view() {
    const errors = failed("Couldn't look for AI tools", 'tools') + failed("Couldn't read your Claude accounts", 'accounts');
    if (pending('tools', 'accounts')) return errors + head('Claude accounts', 'Looking…') + card(skeleton(4));
    const all = (data.tools.value?.categories || []).flatMap((c) => c.tools), claude = data.accounts.value ? all.filter((t) => t.switch) : [], other = all.filter((t) => !t.switch);
    const left = (data.tools.value?.leftovers || []).filter((x) => x.size >= 1e6);
    return errors + (claude.length ? head('Claude accounts', ai.busy ? 'Working…' : 'Switching keeps your chats and settings') + claude.map(accountCard).join('') : '')
      + (other.length ? head('Other tools', other.length) + card(other.map(toolRow).join('')) : '')
      + (left.length ? head('Left behind by removed tools', fmt(sum(left))) + card(left.map((x) => `<div class="row">${I.folder}${text(esc(x.name), x.paths.map(esc).join('<br>'))}${sizeOf(x.size)}${more('left-menu', x.id, x.name)}</div>`).join('')) : '')
      + (!all.length && !left.length && !errors ? empty('No AI tools found', 'Claude, Codex, Gemini, Ollama and others show up here once installed.') : '')
      + '<p class="foot-note">Only names, emails and plans are shown here, never tokens or keys.</p>';
  },
};

async function account(path, body, message) {
  if (ai.busy) return;
  ai.busy = true; render();
  await attempt(async () => { const r = await api(path, body), said = r.warning || (typeof message === 'function' ? message(r) : message); if (said) toast(said); });
  ai.busy = false;
  await load('tools', 'accounts');
}

const STOPS = '<p>Anything running in Claude right now, such as a task, will stop.</p>';
Object.assign(actions, {
  'login-save': (t) => account('/api/accounts/save', { target: t }, 'Login saved'),
  async 'login-switch'(id) {
    const [t, a] = savedAccount(id);
    if (t === 'desktop' && !await ask({ title: 'Switch Claude Desktop?', yes: 'Switch', body: `<p>Claude quits and reopens signed in as <b>${esc(nameOf(a))}</b>, with your local sessions listed.</p>${STOPS}` })) return;
    account('/api/accounts/switch', { target: t, id: a.id }, `Switched ${TARGET[t]} to ${nameOf(a)}.${t === 'code' ? ' Terminals already running it may need a restart.' : ''}`);
  },
  async 'login-sessions'() {
    if (await ask({ title: 'Show your local sessions here?', yes: 'Restart Claude', body: `<p>Claude quits and reopens with the sessions from your other accounts listed here too. They stay listed under those accounts.</p>${STOPS}` })) account('/api/accounts/sessions', {}, (r) => `${plural(r.sessions, 'session')} added`);
  },
  async 'login-add'(t) {
    const code = t === 'code';
    if (await ask({ title: `Add a ${TARGET[t]} account`, yes: code ? 'Open Terminal' : 'Restart Claude', body: code
      ? '<p>Your current login is saved first. Terminal then opens so you can sign in to the other account.</p><p>When it finishes, come back here, refresh, and press <b>Save login</b>.</p>'
      : `<p>Your current login is saved first. Claude then quits and reopens on its sign-in screen, without signing you out of the old account.</p><p>Sign in, then come back here and press <b>Save login</b>.</p>${STOPS}` })) account('/api/accounts/add', { target: t });
  },
  'login-menu'(id, el) {
    const [t, a] = savedAccount(id);
    openMenu(el, [['Rename…', async () => {
      if (await ask({ title: 'Rename account', yes: 'Save', body: `<input class="text" id="rename" maxlength="60" aria-label="Name" placeholder="${esc(a.name || a.email)}" value="${esc(a.label)}">` })) account('/api/accounts/rename', { target: t, id: a.id, label: $('#rename').value.trim() });
    }], ['Remove saved login…', async () => {
      if (await ask({ title: `Remove ${nameOf(a)}?`, yes: 'Remove', danger: true, body: `<p>The saved login is deleted from this Mac.${a.active ? ' You stay signed in to it.' : ''} You can sign in and save it again later.</p>` })) account('/api/accounts/remove', { target: t, id: a.id }, 'Removed');
    }, 'bad']]);
  },
  'left-menu'(id, el) {
    const x = data.tools.value.leftovers.find((l) => l.id === id);
    openMenu(el, [['Show in Finder', () => reveal(x.paths[0])], ['Move to Trash…', async () => {
      if (await trash(`${x.name} data`, x.paths, x.size, `${esc(x.name)} isn't installed any more. This includes its settings, history and sign-in. `)) load('tools');
    }, 'bad']]);
  },
});
