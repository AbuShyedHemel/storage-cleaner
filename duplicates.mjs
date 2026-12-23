// Duplicate finder: files with exactly the same content, found by size, then by a sample, then by hashing the whole
// file. Copies are only ever moved to the Trash, and one copy of each file always stays.

import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MIN_MB = 5, SAMPLE = 64 * 1024;
const SKIP = ['.*', 'node_modules', 'Pods', 'venv', 'target', '*.app', '*.framework', '*.bundle', '*.sparsebundle', '*.photoslibrary', '*.photolibrary',
  '*.musiclibrary', '*.tvlibrary', '*.imovielibrary', '*.fcpbundle', '*.logicx', '*.band'];   // hidden folders, build output, and folders that apps treat as one file

export function createDuplicates({ run, pool, moveToTrash, tilde, untilde, home }) {
  let groups = [];                                                       // the last scan: only these files can be moved

  const groupBy = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); m.has(k) ? m.get(k).push(x) : m.set(k, [x]); } return [...m.values()].filter((g) => g.length > 1); };

  async function sample(f) {
    const h = crypto.createHash('sha256'), fd = await fs.open(f.path);
    try { for (const at of [0, Math.max(0, f.size - SAMPLE)]) { const { buffer, bytesRead } = await fd.read(Buffer.alloc(SAMPLE), 0, SAMPLE, at); h.update(buffer.subarray(0, bytesRead)); } }
    finally { await fd.close(); }
    return h.digest('hex');
  }
  async function whole(f) { const h = crypto.createHash('sha256'); for await (const c of createReadStream(f.path, { highWaterMark: 1 << 20 })) h.update(c); return h.digest('hex'); }

  // Split groups further by a hash. A file that cannot be read drops out.
  async function refine(list, hash) {
    const files = list.flat();
    await pool(files, 4, async (f) => { try { f.hash = await hash(f); } catch { f.hash = null; } });
    return list.flatMap((g) => groupBy(g.filter((f) => f.hash), (f) => f.hash));
  }

  async function scan() {
    const r = await run('find', [home, '-mindepth', '1', '(', '-path', path.join(home, 'Library'), ...SKIP.flatMap((n) => ['-o', '-name', n]), ')', '-prune', '-o', '-type', 'f', '-size', `+${MIN_MB}M`, '-print0']);
    const seen = new Set(), files = [];
    for (const p of r.stdout.split('\0').filter(Boolean)) {
      const st = await fs.lstat(p).catch(() => null);
      // No blocks means the content is only in iCloud, and reading it would download it. Hard links share their space.
      if (!st || !st.blocks || seen.has(`${st.dev}:${st.ino}`)) continue;
      seen.add(`${st.dev}:${st.ino}`);
      files.push({ path: p, size: st.size, mtime: st.mtimeMs, born: st.birthtimeMs });
    }
    let found = groupBy(files, (f) => f.size);
    found = await refine(found, sample);
    found = await refine(found, whole);
    for (const g of found) g.sort((a, b) => a.born - b.born || a.path.length - b.path.length);   // the likely original first
    groups = found.sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1));
    return { minMB: MIN_MB, groups: view() };
  }
  const view = () => groups.map((g) => ({ id: g[0].hash.slice(0, 16), size: g[0].size, files: g.map((f) => ({ path: tilde(f.path), created: new Date(f.born).toISOString() })) }));

  const same = async (f) => { const st = await fs.lstat(f.path).catch(() => null); return !!st && st.isFile() && st.size === f.size && st.mtimeMs === f.mtime; };

  async function trash(paths) {
    const want = new Set((Array.isArray(paths) ? paths : []).map((p) => untilde(String(p)))), known = new Set(groups.flat().map((f) => f.path));
    if (!want.size || [...want].some((p) => !known.has(p))) throw new Error('The list of files has changed. Scan again.');
    const moved = [], failed = [];
    for (const g of groups) {
      const go = g.filter((f) => want.has(f.path));
      if (!go.length) continue;
      const stay = await Promise.all(g.filter((f) => !want.has(f.path)).map(same));
      for (const f of go) {
        const why = !stay.some(Boolean) ? 'No unchanged copy would be left.' : !(await same(f)) ? 'It changed since the scan.' : '';
        try { if (why) throw new Error(why); await moveToTrash(f.path); moved.push(f.path); } catch (e) { failed.push({ path: tilde(f.path), error: e.message }); }
      }
    }
    groups = groups.map((g) => g.filter((f) => !moved.includes(f.path))).filter((g) => g.length > 1);
    return { moved: moved.length, failed, groups: view() };
  }

  return { scan, trash };
}
