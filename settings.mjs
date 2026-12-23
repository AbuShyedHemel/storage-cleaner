// Settings, kept in ~/Library/Application Support/Deckhand/settings.json. They live here and not in the page because
// the app uses a new port on every launch, and browser storage belongs to a port.

import fs from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ALERTS = [0, 5, 10, 20, 50];                                       // GB, 0 is off

export function createSettings({ home, tilde, untilde, envFolders }) {
  const file = path.join(home, 'Library/Application Support/Deckhand/settings.json');
  const usual = ['Documents', 'Projects', 'Developer', 'code', 'dev', 'src'].map((d) => path.join(home, d));
  // People who write code get Ports and AI ticked on the welcome screen.
  const codes = () => ['.gitconfig', '.npm', '.docker', '.cargo', '.claude', '.vscode'].some((d) => existsSync(path.join(home, d)));

  let saved = {};
  try { saved = JSON.parse(readFileSync(file, 'utf8')) || {}; } catch {}

  const folders = () => envFolders || (Array.isArray(saved.folders) ? saved.folders.map(untilde) : usual);

  // Reading this file needs Full Disk Access, so it tells us whether we have it.
  async function fullAccess() {
    try { await (await fs.open(path.join(home, 'Library/Application Support/com.apple.TCC/TCC.db'))).close(); return true; } catch { return false; }
  }

  async function get() {
    return {
      welcomed: !!saved.welcomed, ports: saved.ports ?? codes(), ai: saved.ai ?? codes(), alert: saved.alert ?? 0, alerts: ALERTS,
      folders: folders().filter(existsSync).map(tilde), foldersLocked: !!envFolders, fullAccess: await fullAccess(),
    };
  }

  // Build folders inside these can be deleted, so only accept real folders inside the home folder.
  function checkFolder(f) {
    const p = path.resolve(untilde(String(f)));
    const rel = path.relative(home, p);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Choose a folder inside your home folder.');
    if (/^(Library|\.Trash)(\/|$)/.test(rel)) throw new Error('That folder belongs to macOS. Choose another one.');
    if (!existsSync(p) || !statSync(p).isDirectory()) throw new Error('That folder does not exist.');
    return tilde(p);
  }

  async function update(patch) {
    const next = { ...saved };
    for (const k of ['welcomed', 'ports', 'ai']) if (typeof patch[k] === 'boolean') next[k] = patch[k];
    if (ALERTS.includes(patch.alert)) next.alert = patch.alert;
    if (Array.isArray(patch.folders)) next.folders = [...new Set(patch.folders.map(checkFolder))];
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(next, null, 2) + '\n');
    await fs.rename(`${file}.tmp`, file);
    saved = next;
    return get();
  }

  return { get, update, folders, alertBelow: () => (saved.alert || 0) * 1e9 };
}
