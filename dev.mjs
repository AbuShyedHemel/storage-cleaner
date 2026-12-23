// Developer tools for Deckhand: what is listening on which port. Same rules
// as server.mjs: actions only touch things a scan found (a listening pid), never
// an arbitrary path or command from the page.

import { existsSync } from 'node:fs';
import path from 'node:path';

// Editors, desktop apps and AI agents also run inside project folders. They are not that project's server.
const AGENT = /^(?:\S*\/)?(?:(?:node|bun|deno|python[\d.]*)\s+(?:\S*\/)?)?(?:claude|codex|gemini|copilot|cursor-agent|opencode|qwen|aider|goose|amp|crush|droid)(?:\s|$)/i;

export function createDev({ run, tilde, home }) {
  // The folder a process runs in names it: the nearest one up with a package.json or .git.
  function projectOf(dir) {
    if (dir.startsWith(home + '/.')) return null;                 // a tool's own folder, not a project
    for (let d = dir; d.startsWith(home + '/'); d = path.dirname(d)) {
      if (existsSync(path.join(d, 'package.json')) || existsSync(path.join(d, '.git'))) return path.basename(d);
    }
    return null;
  }

  // ---------- ports ----------

  async function listPorts() {
    const r = await run('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN', '-Fpcn'], { timeout: 15_000 });
    const byPid = new Map();
    let cur = null;
    for (const line of r.stdout.split('\n')) {
      const t = line[0], v = line.slice(1);
      if (t === 'p') { cur = byPid.get(+v) || { pid: +v, command: '', ports: new Set(), local: true }; byPid.set(+v, cur); }
      else if (t === 'c' && cur) cur.command = v;
      else if (t === 'n' && cur) {
        const port = +v.slice(v.lastIndexOf(':') + 1);
        if (port) cur.ports.add(port);
        if (!/^(127\.0\.0\.1|\[::1\]|localhost)/.test(v)) cur.local = false;
      }
    }
    const pids = [...byPid.keys()];
    if (!pids.length) return [];
    const [ps, exe, cwd] = await Promise.all([
      run('ps', ['-o', 'pid=,rss=,etime=,command=', '-p', pids.join(',')]),
      run('ps', ['-o', 'pid=,comm=', '-p', pids.join(',')]),
      run('lsof', ['-a', '-p', pids.join(','), '-d', 'cwd', '-Fpn']),
    ]);
    const cwds = new Map(); let cp = 0;
    for (const line of cwd.stdout.split('\n')) { if (line[0] === 'p') cp = +line.slice(1); else if (line[0] === 'n') cwds.set(cp, line.slice(1)); }
    const info = new Map();
    for (const line of ps.stdout.split('\n')) {
      const m = line.trim().match(/^(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/);
      if (m) info.set(+m[1], { rss: +m[2] * 1024, uptime: m[3], cmdline: m[4] });
    }
    const exes = new Map(exe.stdout.split('\n').map((l) => l.trim().match(/^(\d+)\s+(.*)$/)).filter(Boolean).map((m) => [+m[1], m[2]]));
    const isTool = (pid, command, cmdline) => AGENT.test(command) || AGENT.test(cmdline)
      || ['/Applications/', '/System/', `${home}/Applications/`].some((d) => (exes.get(pid) || '').startsWith(d));
    return [...byPid.values()].filter((p) => p.pid !== process.pid).map((p) => {
      const i = info.get(p.pid) || {};
      const dir = cwds.get(p.pid) || '';
      const isDev = dir.startsWith(home + '/') && !isTool(p.pid, p.command, i.cmdline || '');
      return {
        pid: p.pid, command: p.command, ports: [...p.ports].sort((a, b) => a - b), local: p.local,
        rss: i.rss || 0, uptime: i.uptime || '', cmdline: (i.cmdline || '').replaceAll(home, '~').slice(0, 300),
        cwd: dir ? tilde(dir) : '', project: isDev ? projectOf(dir) : null,
        group: isDev ? 'dev' : 'other',
        self: /Deckhand\.app\/Contents\/Resources\/server\.mjs/.test(i.cmdline || ''),
      };
    }).sort((a, b) => (a.group === b.group ? a.ports[0] - b.ports[0] : a.group === 'dev' ? -1 : 1));
  }

  async function stopPort(pid, force) {
    const live = await listPorts();
    const target = live.find((p) => p.pid === pid);
    if (!target) throw new Error('That process is no longer listening. Refresh and try again.');
    if (target.self) throw new Error('That is Deckhand itself. Use Quit instead.');
    process.kill(pid, force ? 'SIGKILL' : 'SIGTERM');
    await new Promise((r) => setTimeout(r, 1200));
    try { process.kill(pid, 0); return { ok: true, stillRunning: true }; } catch { return { ok: true, stillRunning: false }; }
  }

  // ---------- routes ----------

  async function handle(route, url, body) {
    switch (route) {
      case 'GET /api/dev/ports': return listPorts();
      case 'POST /api/dev/ports/stop': return stopPort(Number(body.pid), !!body.force);
      case 'POST /api/dev/open': {
        // Only local URLs.
        if (!/^http:\/\/(localhost|127\.0\.0\.1|\[::1\]):\d+(\/[^\s]*)?$/.test(String(body.url))) throw new Error('Only local URLs can be opened.');
        await run('open', [body.url]);
        return { ok: true };
      }
      default: return undefined;
    }
  }

  return { handle };
}
