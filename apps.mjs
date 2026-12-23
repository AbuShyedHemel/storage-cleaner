// App uninstaller: lists installed apps, finds the files each one keeps in ~/Library, and moves both to the Trash.
// A file only counts as an app's own if it is named after the app's exact bundle ID or name. Names that merely start with
// the ID (com.acme.App.helper) are offered too, but not ticked: they can belong to something else. The page sends an app id
// and the paths it showed, and anything that a new search does not find again is refused.

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Our own data, under the current and the earlier name. It holds saved logins, so it is never a leftover.
const OURS = /^(deckhand|storage cleaner|tech\.mevrik\.(deckhand|storagecleaner))$/i;
const BUNDLE_ID = /^[a-z0-9-]+(\.[a-z0-9_-]+)+$/i;

export function createApps({ run, pool, sizeBytes, moveToTrash, tilde, untilde, home, appDirs = ['/Applications', path.join(home, 'Applications')], systemDirs = ['/System/Applications', '/System/Applications/Utilities'] }) {
  const lib = path.join(home, 'Library');
  const ls = (d) => fs.readdir(d).catch(() => []);
  const plist = async (app, key) => { const r = await run('plutil', ['-extract', key, 'raw', path.join(app, 'Contents/Info.plist')]); return r.code ? '' : r.stdout.trim(); };

  // Apps in each folder, and one level down (/Applications/Some Suite/App.app).
  async function find() {
    const out = [];
    for (const dir of appDirs) for (const n of await ls(dir)) {
      if (n.endsWith('.app')) out.push(path.join(dir, n));
      else if (!n.startsWith('.')) for (const m of await ls(path.join(dir, n))) if (m.endsWith('.app')) out.push(path.join(dir, n, m));
    }
    const apps = await pool(out, 8, async (p) => {
      if ((await fs.lstat(p)).isSymbolicLink()) return null;             // Safari and others live in the system volume
      const [bundle, title, version] = await Promise.all([plist(p, 'CFBundleIdentifier'), plist(p, 'CFBundleName'), plist(p, 'CFBundleShortVersionString')]);
      return { id: crypto.createHash('sha1').update(p).digest('hex').slice(0, 12), path: p, name: path.basename(p, '.app'), bundle, title, version };
    });
    return apps.filter((a) => a && !/^com\.apple\./i.test(a.bundle) && !OURS.test(a.bundle) && !OURS.test(a.name));
  }

  const processes = async () => (await run('ps', ['-axo', 'comm='])).stdout.split('\n');
  const isRunning = (app, ps) => ps.some((c) => c.startsWith(app.path + '/'));

  async function scan() {
    const [apps, ps] = await Promise.all([find(), processes()]);
    const out = await pool(apps, 6, async (a) => {
      const [size, used] = await Promise.all([sizeBytes(a.path), run('mdls', ['-raw', '-name', 'kMDItemLastUsedDate', a.path])]);
      const at = new Date(used.stdout.trim().replace(/^(\S+) (\S+) \+0000$/, '$1T$2Z'));
      return { id: a.id, name: a.name, version: a.version, path: tilde(a.path), size, running: isRunning(a, ps), used: isNaN(at) ? null : at.toISOString() };
    });
    return out.sort((a, b) => b.size - a.size);
  }

  async function filesOf(app, apps) {
    const others = apps.filter((a) => a.id !== app.id), lower = (s) => s.toLowerCase();
    const taken = new Set([...others.flatMap((a) => [a.name, a.title]), ...(await Promise.all(systemDirs.map(ls))).flat().map((n) => n.replace(/\.app$/, ''))].map(lower));
    const names = new Set([app.name, app.title].filter((n) => n && n.length > 2 && !taken.has(lower(n)) && !OURS.test(n)).map(lower));
    // With a second copy of the same app installed, the files are still in use.
    const id = BUNDLE_ID.test(app.bundle) && !others.some((a) => lower(a.bundle) === lower(app.bundle)) ? lower(app.bundle) : null;
    const longer = others.map((a) => lower(a.bundle)).filter((b) => id && b.startsWith(id + '.'));
    const isId = (n) => id && (n === id || (n.startsWith(id + '.') && !longer.some((b) => n === b || n.startsWith(b + '.'))));
    const byId = (n) => isId(n), byName = (n) => names.has(n) || isId(n), bare = (ext) => (n) => n.endsWith(ext) && isId(n.slice(0, -ext.length));
    const places = {
      'Application Support': byName, Caches: byName, Logs: byName, Containers: byId, 'Application Scripts': byId, WebKit: byId, HTTPStorages: byId,
      Preferences: bare('.plist'), 'Saved Application State': bare('.savedstate'), LaunchAgents: bare('.plist'), Cookies: bare('.binarycookies'),
      'Group Containers': (n) => isId(n.replace(/^([a-z0-9]{10}|group)\./, '')),
    };
    const exact = (n) => n.replace(/^([a-z0-9]{10}|group)\.(?=.*\..*\.)/, '').replace(/\.(plist|savedstate|binarycookies)$/, '') === id;
    const hits = [];
    for (const [dir, match] of Object.entries(places)) for (const n of await ls(path.join(lib, dir))) {
      const p = path.join(lib, dir, n);
      if (match(lower(n)) && !OURS.test(n) && !(await fs.lstat(p)).isSymbolicLink()) hits.push({ path: p, sure: names.has(lower(n)) || exact(lower(n)) });
    }
    return (await pool(hits, 6, async (f) => ({ ...f, size: await sizeBytes(f.path) }))).sort((a, b) => b.size - a.size);
  }

  async function lookup(id) {
    const apps = await find(), app = apps.find((a) => a.id === id);
    if (!app) throw new Error('That app is no longer installed.');
    return { app, files: await filesOf(app, apps) };
  }

  async function uninstall(id, wanted) {
    const { app, files } = await lookup(id);
    if (isRunning(app, await processes())) throw new Error(`Quit ${app.name} first.`);
    const known = new Set(files.map((f) => f.path)), paths = (Array.isArray(wanted) ? wanted : []).map((p) => untilde(String(p)));
    if (paths.some((p) => !known.has(p))) throw new Error('The list of files has changed. Try again.');
    await moveToTrash(app.path);                                         // first, so a refusal leaves everything in place
    const kept = [];
    for (const p of paths) if (existsSync(p)) try { await moveToTrash(p); } catch { kept.push(tilde(p)); }
    return { ok: true, kept };
  }

  return { scan, uninstall, async files(id) { return (await lookup(id)).files.map((f) => ({ ...f, path: tilde(f.path) })); } };
}
