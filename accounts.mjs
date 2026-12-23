// Claude account viewer and switcher for Storage Cleaner: Claude Code (CLI) and Claude Desktop.
//
// Switching swaps the *login*. Chats, history, projects and settings are left alone:
//   Claude Code    macOS Keychain item "Claude Code-credentials" + the `oauthAccount` key of ~/.claude.json
//   Claude Desktop the Cookies database + three sign-in keys of config.json (never IndexedDB or Local Storage)
//
// Claude Desktop files its local sessions per account (claude-code-sessions/<account>/<org>/), so another login would
// show an empty list. After a switch the session records are copied into the new account's folder; see "local sessions".
//
// Saved logins live in ~/Library/Application Support/Storage Cleaner/accounts. Claude Code tokens are kept in the
// Keychain, never in a file. Desktop snapshots are the app's own encrypted cookies and tokens (readable only with
// this Mac's "Claude Safe Storage" key). Secrets are never returned over the API, logged, or put on a command line.

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import { existsSync, constants as fsConstants } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sq = (s) => `'${String(s).replace(/'/g, "''")}'`;               // SQLite string literal
const dq = (s) => `"${String(s).replace(/(["\\])/g, '\\$1')}"`;        // `security -i` argument

const DESKTOP_KEYS = ['oauth:tokenCache', 'oauth:tokenCacheV2', 'lastKnownAccountUuid'];
const DESKTOP_FILES = ['Cookies'];                                       // + Cookies-journal, handled explicitly
const SESSION_ROOTS = ['claude-code-sessions', 'local-agent-mode-sessions'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PLANS = { max: 'Max', pro: 'Pro', team: 'Team', enterprise: 'Enterprise', free: 'Free',
  claude_max: 'Max', claude_pro: 'Pro', claude_team: 'Team', claude_enterprise: 'Enterprise', claude_free: 'Free' };

function exec(cmd, args, { input, timeout = 20_000 } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    const t = setTimeout(() => p.kill('SIGKILL'), timeout);
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('error', (e) => { clearTimeout(t); resolve({ code: 127, stdout, stderr: e.message }); });
    p.on('close', (code) => { clearTimeout(t); resolve({ code, stdout, stderr }); });
    p.stdin.on('error', () => {});
    p.stdin.end(input ?? '');
  });
}

const readJson = async (f) => { try { return JSON.parse(await fs.readFile(f, 'utf8')); } catch { return null; } };

// Atomic write that keeps the file's mode (or 0600 for new files).
async function writeJson(f, data, indent = 2) {
  let mode = 0o600;
  try { mode = (await fs.stat(f)).mode & 0o777; } catch {}
  const tmp = `${f}.sc-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, JSON.stringify(data, null, indent) + (indent ? '\n' : ''), { mode });
  await fs.rename(tmp, f);
}

export function createAccounts({
  home = os.homedir(),
  desktopDir = path.join(home, 'Library/Application Support/Claude'),
  // Logins saved before the app was renamed stay where they are, so nobody has to sign in again.
  oldDir = path.join(home, 'Library/Application Support/Storage Cleaner/accounts'),
  baseDir = existsSync(oldDir) ? oldDir : path.join(home, 'Library/Application Support/Deckhand/accounts'),
  liveService = 'Claude Code-credentials',
  storeService = baseDir === oldDir ? 'Storage Cleaner Accounts' : 'Deckhand Accounts',
  desktopApp = 'Claude',
  terminal = 'Terminal',
} = {}) {
  const claudeJson = path.join(home, '.claude.json');
  const configJson = path.join(desktopDir, 'config.json');
  const codeDir = path.join(baseDir, 'code');
  const deskDir = path.join(baseDir, 'desktop');
  const backupDir = path.join(baseDir, 'backups');

  // One account change at a time.
  let chain = Promise.resolve();
  const locked = (fn) => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };

  // ---------- Keychain (secrets go over stdin, never argv) ----------

  const kc = {
    async get(service, account) {
      const r = await exec('security', ['find-generic-password', '-s', service, ...(account ? ['-a', account] : []), '-w']);
      if (r.code !== 0) return null;
      const out = r.stdout.replace(/\n$/, '');
      if (!out) return null;
      try { JSON.parse(out); return out; } catch {}
      return /^[0-9a-f]+$/i.test(out) ? Buffer.from(out, 'hex').toString('utf8') : out;   // hex when non-printable
    },
    async set(service, account, value) {
      const hex = Buffer.from(value).toString('hex');
      // `security -i` reads secrets from stdin but drops lines over ~3 KB. Larger values (Claude Code's item also holds
      // MCP tokens) go through -w instead; macOS only lets the same user read another process's arguments.
      if (hex.length <= 3000) await exec('security', ['-i'], { input: `add-generic-password -U -s ${dq(service)} -a ${dq(account)} -X ${hex}\n` });
      else await exec('security', ['add-generic-password', '-U', '-s', service, '-a', account, '-w', value]);
      if ((await kc.get(service, account)) !== value) throw new Error('Could not write to the Keychain. Allow access if macOS asked, then try again.');
    },
    async del(service, account) { await exec('security', ['delete-generic-password', '-s', service, '-a', account]); },
    async account(service) {
      const r = await exec('security', ['find-generic-password', '-s', service]);
      return /"acct"<blob>="([^"]*)"/.exec(r.stdout)?.[1] || os.userInfo().username;
    },
  };

  // ---------- profiles on disk ----------

  async function listMeta(dir, file) {
    const out = [];
    for (const n of await fs.readdir(dir).catch(() => [])) {
      const m = await readJson(file(n));
      if (m?.id) out.push(m);
    }
    return out.sort((a, b) => (a.label || a.email || '').localeCompare(b.label || b.email || ''));
  }
  const codeFile = (id) => path.join(codeDir, `${id}.json`);
  const deskProfile = (id) => path.join(deskDir, id);
  const listCode = () => listMeta(codeDir, (n) => (n.endsWith('.json') ? path.join(codeDir, n) : ''));
  const listDesktop = () => listMeta(deskDir, (n) => path.join(deskDir, n, 'meta.json'));
  const safeId = (id) => { if (!/^[0-9a-f]{12}$/.test(String(id))) throw new Error('Unknown account.'); return String(id); };

  async function ensureDirs() { for (const d of [codeDir, deskDir, backupDir]) await fs.mkdir(d, { recursive: true, mode: 0o700 }); }

  async function backupClaudeJson() {
    if (!existsSync(claudeJson)) return;
    const dest = path.join(backupDir, `claude.json.${Date.now()}`);
    await fs.copyFile(claudeJson, dest);
    await fs.chmod(dest, 0o600).catch(() => {});
    const old = (await fs.readdir(backupDir)).filter((n) => n.startsWith('claude.json.')).sort();
    for (const n of old.slice(0, -5)) await fs.rm(path.join(backupDir, n), { force: true });
  }

  // ---------- Claude Code ----------

  const planOf = (cred, oa) => PLANS[String(cred?.subscriptionType || '').toLowerCase()] || PLANS[String(oa?.organizationType || '').toLowerCase()] || '';
  const codeId = (oa) => sha(`${oa.accountUuid}:${oa.organizationUuid || ''}`);
  const codeIdentity = (oa, cred) => ({
    id: codeId(oa), accountUuid: oa.accountUuid, orgUuid: oa.organizationUuid || '', email: oa.emailAddress || '',
    name: oa.fullName || oa.displayName || '', org: oa.organizationName || '', plan: planOf(cred, oa),
  });

  async function readLiveCode() {
    const oa = (await readJson(claudeJson))?.oauthAccount;
    const raw = await kc.get(liveService);
    let cred = null;
    try { cred = JSON.parse(raw)?.claudeAiOauth || null; } catch {}
    if (!oa?.accountUuid || !cred?.accessToken) return null;
    return { oa, raw, cred };
  }

  // Store the live login (tokens refresh and rotate, so this is also how a saved login stays current).
  async function persistCode(live, label) {
    await ensureDirs();
    const ident = codeIdentity(live.oa, live.cred);
    const prev = await readJson(codeFile(ident.id));
    await kc.set(storeService, `code:${ident.id}`, JSON.stringify(live.cred));   // just the login; MCP tokens stay put
    await writeJson(codeFile(ident.id), { ...ident, label: label ?? prev?.label ?? '', savedAt: new Date().toISOString(), oauthAccount: live.oa });
    return ident;
  }

  async function switchCode(id) {
    const target = await readJson(codeFile(safeId(id)));
    if (!target) throw new Error('Unknown account.');
    const secret = await kc.get(storeService, `code:${id}`);
    if (!secret) throw new Error('The saved login is missing from the Keychain. Sign in to this account again and save it.');
    const live = await readLiveCode();
    if (live && codeId(live.oa) === id) return { ok: true, already: true };
    const liveBlob = (await kc.get(liveService)) || '';
    if (live) await persistCode(live);                      // keep the account we're leaving current and restorable
    await backupClaudeJson();
    const acct = await kc.account(liveService);
    let merged;
    try { merged = { ...(liveBlob ? JSON.parse(liveBlob) : {}), claudeAiOauth: JSON.parse(secret) }; } catch { throw new Error('The saved login is unreadable. Sign in to this account again and save it.'); }
    await kc.set(liveService, acct, JSON.stringify(merged));   // everything else in the item (MCP tokens) is kept
    const apply = async () => {
      const j = JSON.parse(await fs.readFile(claudeJson, 'utf8'));
      j.oauthAccount = target.oauthAccount;
      await writeJson(claudeJson, j);
    };
    try { await apply(); } catch (e) { if (liveBlob) await kc.set(liveService, acct, liveBlob).catch(() => {}); throw new Error('Could not update ~/.claude.json: ' + e.message); }
    // A running session can write its in-memory copy back; make sure ours stuck.
    await sleep(1500);
    if ((await readJson(claudeJson))?.oauthAccount?.accountUuid !== target.accountUuid) await apply();
    return { ok: true };
  }

  async function codeLogin() {
    const live = await readLiveCode();
    if (live) await persistCode(live);
    await ensureDirs();
    const f = path.join(baseDir, 'login.command');
    await fs.writeFile(f, '#!/bin/zsh\nexport PATH="$HOME/.local/bin:$HOME/.claude/local:/opt/homebrew/bin:/usr/local/bin:$PATH"\n'
      + 'echo "Sign in to the Claude account you want to add."\necho\nclaude auth login\n'
      + 'echo\necho "Done. Go back to Deckhand, open AI, refresh, and press Save login."\n', { mode: 0o755 });
    await fs.chmod(f, 0o755);
    const r = await exec('open', ['-a', terminal, f]);
    if (r.code) throw new Error('Could not open ' + terminal);
    return { ok: true };
  }

  // ---------- Claude Desktop ----------

  const deskId = (uuid) => sha(`desktop:${uuid}`);
  const isRunning = async () => (await exec('pgrep', ['-x', desktopApp])).code === 0;
  const identityCache = new Map();

  // Best effort: the signed-in user's email and name sit in claude.ai's IndexedDB next to the account uuid.
  async function scrapeIdentity(uuid) {
    if (identityCache.has(uuid)) return identityCache.get(uuid);
    let found = null;
    const dirs = [path.join(desktopDir, 'IndexedDB/https_claude.ai_0.indexeddb.leveldb'), path.join(desktopDir, 'Local Storage/leveldb')];
    outer: for (const d of dirs) {
      for (const n of await fs.readdir(d).catch(() => [])) {
        if (!/\.(log|ldb)$/.test(n)) continue;
        let buf;
        try { buf = await fs.readFile(path.join(d, n)); } catch { continue; }
        if (buf.length > 40e6) continue;
        const s = buf.toString('latin1');
        for (let i = s.indexOf(uuid); i !== -1; i = s.indexOf(uuid, i + 1)) {
          const w = s.slice(i, i + 700);
          const email = /email_address"[\s\S]{1,2}?([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/.exec(w)?.[1];
          if (!email) continue;
          const name = /full_name"[\s\S]{1,2}?([\x20-\x7e]{1,80}?)"/.exec(w)?.[1] || '';
          found = { email, name: /^[\x20-\x7e]+$/.test(name) ? name : '' };
          break outer;
        }
      }
    }
    if (found) identityCache.set(uuid, found);
    return found;
  }

  async function desktopIdentity(uuid) {
    const saved = (await listDesktop()).find((p) => p.accountUuid === uuid);
    if (saved?.email) return { email: saved.email, name: saved.name };
    const code = (await listCode()).find((p) => p.accountUuid === uuid);          // same account signed in to Claude Code
    if (code?.email) return { email: code.email, name: code.name };
    return (await scrapeIdentity(uuid)) || { email: '', name: '' };
  }

  async function readLiveDesktop() {
    const cfg = await readJson(configJson);
    const uuid = cfg?.lastKnownAccountUuid;
    if (!uuid || !(cfg['oauth:tokenCacheV2'] || cfg['oauth:tokenCache']) || !existsSync(path.join(desktopDir, 'Cookies'))) return null;
    return { uuid, cfg };
  }

  // ---------- local sessions ----------
  // A session is a record (local_<uuid>.json) under <root>/<account>/<org>/. The conversation itself is in
  // ~/.claude/projects, which every account shares, so copying the record is enough. Records are copied, not moved or
  // linked: the newest copy of each wins, and one you deleted under any account (deleted_<uuid>) stays deleted.
  // Only ever run while Claude is quit.

  const listStores = async (root) => {
    const base = path.join(desktopDir, root), out = [];
    for (const account of (await fs.readdir(base).catch(() => [])).filter((n) => UUID.test(n))) {
      for (const org of (await fs.readdir(path.join(base, account)).catch(() => [])).filter((n) => UUID.test(n))) {
        out.push({ account, org, dir: path.join(base, account, org) });
      }
    }
    return out;
  };

  // Which copy is newer: by last activity, then by when the record was written (renames, archiving).
  const newer = (a, b) => a.activity - b.activity || (Math.abs(a.mtime - b.mtime) > 2 ? a.mtime - b.mtime : 0);

  async function readSession(file) {
    const j = await readJson(file);
    if (!j) return null;
    const st = await fs.stat(file);
    return { file, activity: Number(j.lastActivityAt) || 0, mtime: st.mtimeMs, archived: !!j.isArchived };
  }

  // What the account's folders lack. Reads only.
  async function planSessions(root, accountUuid, orgUuid) {
    const stores = await listStores(root);
    const targets = stores.filter((s) => s.account === accountUuid);
    if (UUID.test(orgUuid || '') && !targets.some((s) => s.org === orgUuid)) {
      targets.push({ account: accountUuid, org: orgUuid, dir: path.join(desktopDir, root, accountUuid, orgUuid) });
    }
    const winners = new Map(), deleted = new Map();                       // session name → newest copy / tombstone
    for (const s of stores) {
      for (const n of await fs.readdir(s.dir).catch(() => [])) {
        const gone = /^deleted_(.+)$/.exec(n), rec = /^(local_.+)\.json$/.exec(n);
        if (gone) deleted.set(`local_${gone[1]}`, path.join(s.dir, n));
        else if (rec) {
          const c = await readSession(path.join(s.dir, n));
          if (c && (!winners.has(rec[1]) || newer(c, winners.get(rec[1])) > 0)) winners.set(rec[1], c);
        }
      }
    }
    const copy = [], drop = [];
    for (const t of targets) {
      for (const [name, w] of winners) {
        const to = path.join(t.dir, `${name}.json`);
        if (deleted.has(name)) { if (existsSync(to)) drop.push({ store: t, name, to, tombstone: deleted.get(name) }); continue; }
        const have = existsSync(to) ? await readSession(to) : null;
        if (!have || newer(w, have) > 0) copy.push({ store: t, name, to, from: w, isNew: !have });
      }
    }
    return { targets, copy, drop, orgUuid };
  }

  async function syncSessions(accountUuid, orgUuid) {
    if (!UUID.test(accountUuid || '')) return 0;
    const added = new Set();
    for (const root of SESSION_ROOTS) {
      const plan = await planSessions(root, accountUuid, orgUuid);
      for (const c of plan.copy) {
        await fs.mkdir(c.store.dir, { recursive: true, mode: 0o700 });
        // Cowork sessions also keep a folder next to the record (cloned, so it takes no extra space on APFS).
        const side = path.join(path.dirname(c.from.file), c.name), sideTo = path.join(c.store.dir, c.name);
        if (existsSync(side) && !existsSync(sideTo)) await fs.cp(side, sideTo, { recursive: true, preserveTimestamps: true, mode: fsConstants.COPYFILE_FICLONE });
        const tmp = `${c.to}.sc-tmp`;
        await fs.copyFile(c.from.file, tmp);
        await fs.chmod(tmp, 0o600);
        await fs.utimes(tmp, new Date(), new Date(c.from.mtime));          // keep its age, so "newest wins" stays true
        await fs.rename(tmp, c.to);
        if (c.isNew) added.add(c.name);
      }
      for (const d of plan.drop) {
        await fs.copyFile(d.tombstone, path.join(d.store.dir, path.basename(d.tombstone)));
        await fs.rm(d.to, { force: true });
      }
      // archived-sessions.idx tells Claude which records to leave out of the list: keep it in step.
      for (const t of plan.targets) {
        const changed = plan.copy.filter((c) => c.store === t);
        if (!changed.length) continue;
        const file = path.join(t.dir, 'archived-sessions.idx');
        const idx = (await readJson(file)) || { v: 1, archived: [] };
        if (idx.v !== 1 || !Array.isArray(idx.archived)) continue;
        const set = new Set(idx.archived);
        for (const c of changed) c.from.archived ? set.add(c.name) : set.delete(c.name);
        await writeJson(file, { v: 1, archived: [...set].sort() }, 0);
      }
    }
    return added.size;
  }

  // How many sessions the signed-in account can't see.
  async function hiddenSessions(accountUuid, orgUuid) {
    const hidden = new Set();
    for (const root of SESSION_ROOTS) {
      const plan = await planSessions(root, accountUuid, orgUuid);
      for (const c of plan.copy) if (c.isNew && (!UUID.test(orgUuid || '') || c.store.org === orgUuid)) hidden.add(c.name);
    }
    return hidden.size;
  }

  async function showSessions() {
    if (!(await readLiveDesktop())) throw new Error('Claude Desktop is not signed in.');
    const wasRunning = await quitDesktop();
    try {
      const live = await readLiveDesktop();
      if (!live) throw new Error('Claude Desktop is not signed in.');
      return { ok: true, sessions: await syncSessions(live.uuid, live.cfg.lastActiveOrgUuid) };
    } finally { if (wasRunning) await exec('open', ['-a', desktopApp]); }
  }

  async function persistDesktop(live, label) {
    await ensureDirs();
    const id = deskId(live.uuid);
    const dir = deskProfile(id);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const dest = path.join(dir, 'Cookies');
    await fs.rm(dest, { force: true });
    // SQLite's own backup gives a consistent copy even while the app is running.
    const r = await exec('sqlite3', [path.join(desktopDir, 'Cookies'), `.backup ${sq(dest)}`]);
    if (r.code !== 0 || !existsSync(dest)) { await fs.copyFile(path.join(desktopDir, 'Cookies'), dest); }
    await fs.chmod(dest, 0o600);
    const keys = Object.fromEntries(DESKTOP_KEYS.filter((k) => live.cfg[k] !== undefined).map((k) => [k, live.cfg[k]]));
    await writeJson(path.join(dir, 'keys.json'), keys);
    const prev = await readJson(path.join(dir, 'meta.json'));
    const ident = await desktopIdentity(live.uuid);
    await writeJson(path.join(dir, 'meta.json'), { id, accountUuid: live.uuid, email: ident.email || prev?.email || '',
      name: ident.name || prev?.name || '', orgUuid: live.cfg.lastActiveOrgUuid || prev?.orgUuid || '',
      label: label ?? prev?.label ?? '', savedAt: new Date().toISOString() });
    return id;
  }

  async function quitDesktop() {
    if (!(await isRunning())) return false;
    await exec('osascript', ['-e', `tell application ${dq(desktopApp)} to quit`]);
    for (let i = 0; i < 70; i++) { if (!(await isRunning())) return true; await sleep(300); }
    throw new Error(`${desktopApp} didn't quit (it may be asking to save something). Quit it yourself, then try again.`);
  }

  async function patchConfig(keys) {
    const cfg = (await readJson(configJson)) || {};
    for (const k of DESKTOP_KEYS) { if (keys && keys[k] !== undefined) cfg[k] = keys[k]; else delete cfg[k]; }
    await writeJson(configJson, cfg, 2);
  }
  const clearCookies = async () => { for (const n of [...DESKTOP_FILES, 'Cookies-journal']) await fs.rm(path.join(desktopDir, n), { force: true }); };

  async function switchDesktop(id) {
    safeId(id);
    const dir = deskProfile(id);
    const meta = await readJson(path.join(dir, 'meta.json'));
    const keys = await readJson(path.join(dir, 'keys.json'));
    if (!meta || !keys || !existsSync(path.join(dir, 'Cookies'))) throw new Error('Unknown account.');
    const before = await readLiveDesktop();
    if (before && deskId(before.uuid) === id) return { ok: true, already: true };
    const wasRunning = await quitDesktop();
    let sessions = 0, warning = '';
    try {
      const live = await readLiveDesktop();                // re-read after quit: the app flushes cookies and tokens on exit
      if (live) await persistDesktop(live);
      await clearCookies();
      await fs.copyFile(path.join(dir, 'Cookies'), path.join(desktopDir, 'Cookies'));
      await fs.chmod(path.join(desktopDir, 'Cookies'), 0o600);
      await patchConfig(keys);
      // The login is switched by now, so a problem here is reported, not thrown.
      try { sessions = await syncSessions(meta.accountUuid, meta.orgUuid); }
      catch (e) { warning = `Switched, but your local sessions could not be copied over: ${e.message}`; }
    } finally { if (wasRunning) await exec('open', ['-a', desktopApp]); }
    return { ok: true, relaunched: wasRunning, sessions, warning };
  }

  async function desktopSignOutLocal() {
    await quitDesktop();
    try {
      const live = await readLiveDesktop();
      if (live) await persistDesktop(live);
      await clearCookies();                                 // local only: nothing is revoked, so saved logins keep working
      await patchConfig(null);
    } finally { await exec('open', ['-a', desktopApp]); }   // reopens on the sign-in screen
    return { ok: true };
  }

  // ---------- views ----------

  async function view() {
    const [codeLive, codeSaved, deskLive, deskSaved] = await Promise.all([readLiveCode(), listCode(), readLiveDesktop(), listDesktop()]);
    const liveCodeId = codeLive ? codeId(codeLive.oa) : null;
    const liveDeskId = deskLive ? deskId(deskLive.uuid) : null;
    let dl = null;
    let hidden = 0;
    if (deskLive) {
      const i = await desktopIdentity(deskLive.uuid);
      dl = { id: liveDeskId, accountUuid: deskLive.uuid, ...i, saved: deskSaved.some((p) => p.id === liveDeskId) };
      hidden = await hiddenSessions(deskLive.uuid, deskLive.cfg.lastActiveOrgUuid).catch(() => 0);
    }
    // Desktop does not always store a name; the same person signed in to Claude Code has one.
    const nameFor = (email) => [codeLive && codeIdentity(codeLive.oa, codeLive.cred), ...codeSaved].find((p) => email && p?.email === email)?.name || '';
    const pick = (p, active) => ({ id: p.id, email: p.email, name: p.name || nameFor(p.email), org: p.org || '', plan: p.plan || '', label: p.label || '', savedAt: p.savedAt, active: p.id === active });
    return {
      code: {
        installed: existsSync(claudeJson),
        live: codeLive ? { ...codeIdentity(codeLive.oa, codeLive.cred), saved: codeSaved.some((p) => p.id === liveCodeId) } : null,
        items: codeSaved.map((p) => pick(p, liveCodeId)),
      },
      desktop: {
        installed: existsSync(configJson), running: await isRunning(), live: dl, hiddenSessions: hidden,
        items: deskSaved.map((p) => pick(p, liveDeskId)),
      },
    };
  }

  // ---------- routes ----------

  const target = (b) => { if (b.target !== 'code' && b.target !== 'desktop') throw new Error('Unknown target.'); return b.target; };

  async function handle(route, body) {
    switch (route) {
      case 'GET /api/accounts': return view();
      case 'POST /api/accounts/save': return locked(async () => {
        if (target(body) === 'code') {
          const live = await readLiveCode(); if (!live) throw new Error('Claude Code is not signed in.');
          await persistCode(live);
        } else {
          const live = await readLiveDesktop(); if (!live) throw new Error('Claude Desktop is not signed in.');
          await persistDesktop(live);
        }
        return { ok: true };
      });
      case 'POST /api/accounts/switch': return locked(() => (target(body) === 'code' ? switchCode(body.id) : switchDesktop(body.id)));
      case 'POST /api/accounts/sessions': return locked(showSessions);
      case 'POST /api/accounts/add': return locked(() => (target(body) === 'code' ? codeLogin() : desktopSignOutLocal()));
      case 'POST /api/accounts/rename': return locked(async () => {
        const id = safeId(body.id);
        const f = target(body) === 'code' ? codeFile(id) : path.join(deskProfile(id), 'meta.json');
        const m = await readJson(f); if (!m) throw new Error('Unknown account.');
        await writeJson(f, { ...m, label: String(body.label || '').slice(0, 60) });
        return { ok: true };
      });
      case 'POST /api/accounts/remove': return locked(async () => {
        const id = safeId(body.id);
        if (target(body) === 'code') { await kc.del(storeService, `code:${id}`); await fs.rm(codeFile(id), { force: true }); }
        else await fs.rm(deskProfile(id), { recursive: true, force: true });
        return { ok: true };
      });
    }
  }

  return { handle, view };
}
