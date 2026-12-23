// Finds the AI tools installed on this Mac and which account each is signed in to.
// Read-only. Only names, emails and plans ever leave this file, never a token or key.

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const CATEGORIES = [
  ['agents', 'Coding agents'],
  ['chat', 'Chat & desktop apps'],
  ['local', 'Local models'],
];

const readJson = async (f) => {
  try {
    const s = await fs.readFile(f, 'utf8');
    return JSON.parse(s.replace(/^\s*\/\/.*$/gm, ''));                   // some tools put comments in their JSON
  } catch { return null; }
};

// The claims of a sign-in token (who it belongs to). The token itself goes nowhere.
const claims = (jwt) => { try { return JSON.parse(Buffer.from(String(jwt).split('.')[1], 'base64url').toString('utf8')); } catch { return null; } };

const title = (s) => String(s || '').replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase()).replace(/\boauth\b/i, 'OAuth');
const newest = (list) => list.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0];

export function createAI({ run, tilde, home = os.homedir(), appDirs = ['/Applications', path.join(home, 'Applications')] }) {
  const h = (...p) => path.join(home, ...p);
  const support = (...p) => h('Library/Application Support', ...p);

  async function binDirs() {
    const nvm = h('.nvm/versions/node');
    const versions = await fs.readdir(nvm).catch(() => []);
    return [h('.local/bin'), h('.claude/local'), h('.bun/bin'), h('.opencode/bin'), h('.cargo/bin'), h('.volta/bin'),
      h('Library/pnpm'), h('.npm-global/bin'), '/opt/homebrew/bin', '/usr/local/bin',
      ...versions.map((v) => path.join(nvm, v, 'bin'))];
  }

  // A value from the storage database of VS Code and its forks.
  async function editorState(app, key) {
    const db = support(app, 'User/globalStorage/state.vscdb');
    if (!existsSync(db) || !/^[\w.\/-]+$/.test(key)) return '';
    const r = await run('sqlite3', ['-readonly', db, `select value from ItemTable where key='${key}'`], { timeout: 10_000 });
    return r.code ? '' : r.stdout.trim();
  }

  // ---------- who is signed in ----------
  // Each returns { name, email, plan, detail } or null when signed out.

  const account = {
    async codex() {
      const j = await readJson(h('.codex/auth.json'));
      const c = claims(j?.tokens?.id_token);
      if (c) return { name: c.name, email: c.email, plan: title(c['https://api.openai.com/auth']?.chatgpt_plan_type) };
      return j?.OPENAI_API_KEY ? { detail: 'API key' } : null;
    },
    async gemini() {
      const who = await readJson(h('.gemini/google_accounts.json'));
      if (who?.active) return { email: who.active, detail: who.old?.length ? `${who.old.length} other account(s) used before` : '' };
      const type = (await readJson(h('.gemini/settings.json')))?.security?.auth?.selectedType;
      return type && type !== 'oauth-personal' ? { detail: title(type) } : null;
    },
    async qwen() {
      const type = (await readJson(h('.qwen/settings.json')))?.security?.auth?.selectedType;
      if (!type && !existsSync(h('.qwen/oauth_creds.json'))) return null;
      return { detail: title(type || 'Qwen OAuth') };
    },
    async copilotCli() {
      const j = await readJson(h('.copilot/config.json'));
      const u = j?.lastLoggedInUser || j?.last_logged_in_user || j?.loggedInUsers?.[0] || j?.logged_in_users?.[0];
      return u?.login ? { name: u.login, detail: u.host || '' } : null;
    },
    async commandCode() {
      const j = await readJson(h('.commandcode/auth.json'));
      return j?.userName || j?.userId ? { name: j.userName || j.userId } : null;
    },
    async opencode() {
      const providers = Object.keys((await readJson(h('.local/share/opencode/auth.json'))) || {});
      return providers.length ? { detail: 'Signed in to ' + providers.map(title).join(', ') } : null;
    },
    async cursor() {
      const email = await editorState('Cursor', 'cursorAuth/cachedEmail');
      return email ? { email, plan: title(await editorState('Cursor', 'cursorAuth/stripeMembershipType')) } : null;
    },
  };

  // ---------- what can be installed ----------
  // bin: command names · app: bundle names · ext: editor extension ids · data: folders it leaves in home
  // login: key of `account` · switch: handled by accounts.mjs

  const TOOLS = [
    { cat: 'agents', name: 'Claude Code', bin: ['claude'], switch: 'code' },
    { cat: 'agents', name: 'Codex', bin: ['codex'], app: ['Codex'], data: ['.codex', 'Library/Application Support/Codex'], login: 'codex' },
    { cat: 'agents', name: 'Gemini CLI', bin: ['gemini'], data: ['.gemini'], login: 'gemini' },
    { cat: 'agents', name: 'GitHub Copilot CLI', bin: ['copilot'], login: 'copilotCli' },
    { cat: 'agents', name: 'Cursor Agent', bin: ['cursor-agent'] },
    { cat: 'agents', name: 'OpenCode', bin: ['opencode'], data: ['.local/share/opencode'], login: 'opencode' },
    { cat: 'agents', name: 'Qwen Code', bin: ['qwen'], data: ['.qwen'], login: 'qwen' },
    { cat: 'agents', name: 'Command Code', bin: ['commandcode', 'command-code'], data: ['.commandcode'], login: 'commandCode' },
    { cat: 'agents', name: 'OpenClaw', bin: ['openclaw'], data: ['.openclaw'] },
    { cat: 'agents', name: 'Aider', bin: ['aider'], data: ['.aider'] },
    { cat: 'agents', name: 'Amp', bin: ['amp'] },
    { cat: 'agents', name: 'Goose', bin: ['goose'], app: ['Goose'] },
    { cat: 'agents', name: 'Crush', bin: ['crush'] },
    { cat: 'agents', name: 'Droid', bin: ['droid'], data: ['.factory'] },
    { cat: 'agents', name: 'Kimi CLI', bin: ['kimi'], data: ['.kimi'] },
    { cat: 'agents', name: 'Grok CLI', bin: ['grok'], data: ['.grok'] },
    { cat: 'agents', name: 'Auggie', bin: ['auggie'], data: ['.augment'] },

    { cat: 'agents', name: 'Cline', bin: ['cline'] },

    // Editors and their extensions are not listed. They are here so data one leaves behind after removal still is.
    { name: 'Continue', ext: ['continue.continue'], data: ['.continue'] },
    { name: 'Windsurf', app: ['Windsurf'], data: ['.windsurf', '.codeium'] },
    { name: 'Cursor', app: ['Cursor'], data: ['.cursor'], login: 'cursor' },
    { name: 'Antigravity', app: ['Antigravity'], data: ['.antigravity', '.antigravity-agent', '.antigravitycli'] },
    { name: 'Kiro', app: ['Kiro'], data: ['.kiro'] },
    { name: 'Trae', app: ['Trae'], data: ['.trae'] },

    { cat: 'chat', name: 'Claude Desktop', app: ['Claude'], switch: 'desktop' },
    { cat: 'chat', name: 'ChatGPT', app: ['ChatGPT'], data: ['Library/Application Support/com.openai.chat'] },
    { cat: 'chat', name: 'Gemini', app: ['Gemini'] },
    { cat: 'chat', name: 'Perplexity', app: ['Perplexity'] },
    { cat: 'chat', name: 'Microsoft Copilot', app: ['Copilot'] },

    { cat: 'local', name: 'Ollama', bin: ['ollama'], app: ['Ollama'], data: ['.ollama'] },
    { cat: 'local', name: 'LM Studio', app: ['LM Studio'], data: ['.lmstudio'] },
    { cat: 'local', name: 'Jan', app: ['Jan'], data: ['Library/Application Support/Jan'] },
    { cat: 'local', name: 'GPT4All', app: ['GPT4All'] },
  ];

  // ---------- detection ----------

  async function extensions() {
    const found = new Map();                                                // id → version
    for (const dir of [h('.vscode/extensions'), h('.cursor/extensions')]) {
      for (const n of await fs.readdir(dir).catch(() => [])) {
        const m = n.toLowerCase().match(/^(.+?)-(\d+\.\d+\.\d+)/);
        if (m) found.set(m[1], newest([m[2], found.get(m[1]) || '0']));
      }
    }
    return found;
  }

  async function install(tool, dirs, exts) {
    for (const app of tool.app || []) {
      for (const dir of appDirs) {
        const p = path.join(dir, `${app}.app`);
        if (!existsSync(p)) continue;
        const r = await run('plutil', ['-extract', 'CFBundleShortVersionString', 'raw', path.join(p, 'Contents/Info.plist')], { timeout: 10_000 });
        return { kind: 'App', path: p, version: r.code ? '' : r.stdout.trim() };
      }
    }
    for (const name of tool.bin || []) {
      for (const dir of dirs) {
        const p = path.join(dir, name);
        if (!existsSync(p)) continue;                                       // also skips links to removed apps
        const real = await fs.realpath(p).catch(() => p);
        return { kind: 'CLI', path: p, version: /\d+\.\d+\.\d+/.exec(real)?.[0] || '' };
      }
    }
    for (const ext of tool.ext || []) if (exts.has(ext)) return { kind: 'Extension', path: '', version: exts.get(ext) };
    return null;
  }

  async function ollamaModels() {
    const root = h('.ollama/models/manifests');
    const out = [];
    const walk = async (dir) => {
      for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) await walk(p);
        else if (!e.name.startsWith('.')) out.push(`${path.basename(dir)}:${e.name}`);
      }
    };
    await walk(root);
    return out;
  }

  async function size(paths) {
    let total = 0;
    for (const p of paths) total += (parseInt((await run('du', ['-sk', p])).stdout, 10) || 0) * 1024;
    return total;
  }

  async function scan() {
    const [dirs, exts] = await Promise.all([binDirs(), extensions()]);
    const found = [], leftovers = [];
    await Promise.all(TOOLS.map(async (tool, order) => {
      const inst = await install(tool, dirs, exts);
      const data = (tool.data || []).map((d) => h(d)).filter(existsSync);
      if (!inst && !data.length) return;
      const who = tool.login ? await account[tool.login]().catch(() => null) : null;
      const base = { order, id: tool.name.toLowerCase().replace(/\W+/g, '-'), name: tool.name, account: who };
      if (!inst) { leftovers.push({ ...base, paths: data.map(tilde), size: await size(data) }); return; }
      found.push({ ...base, cat: tool.cat, kind: inst.kind, version: inst.version, path: inst.path ? tilde(inst.path) : '',
        switch: tool.switch || null, canRead: !!tool.login,
        models: tool.name === 'Ollama' ? await ollamaModels() : [] });
    }));
    const byOrder = (a, b) => a.order - b.order;
    return {
      categories: CATEGORIES.map(([id, name]) => ({ id, title: name, tools: found.filter((t) => t.cat === id).sort(byOrder) })).filter((c) => c.tools.length),
      leftovers: leftovers.sort((a, b) => b.size - a.size),
    };
  }

  return { scan };
}
