// Ports: what is listening, your dev servers first. Refreshes while the screen is visible.

const ports = { query: '', open: new Set(), others: false };

// ps prints [[days-]hours:]minutes:seconds
function uptime(s) {
  const m = /^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$/.exec(s || '');
  if (!m) return '';
  const [d, h, min] = [+m[1] || 0, +m[2] || 0, +m[3]];
  return d ? `${d}d ${h}h` : h ? `${h}h ${min}m` : min ? `${min}m` : 'under a minute';
}

function portRow(p) {
  const q = ports.query.replace(/^:/, ''), first = p.ports.find((n) => q && String(n).startsWith(q)) || p.ports[0];
  const rest = p.ports.filter((n) => n !== first), open = ports.open.has(p.pid), up = uptime(p.uptime);
  const facts = [p.project && esc(p.command), up && `running ${up}`, fmt(p.rss)].filter(Boolean).join(', ');
  return `<div class="row"><button class="hit" ${attrs('port-open', p.pid)} aria-expanded="${open}"><span class="port">:${first}</span>
    ${text(esc(p.project || p.command), facts, rest.length && `Also on ${rest.map((n) => `:${n}`).join(', ')}`, !p.local && '<span class="warn">Open to your network</span>',
      open && `<span class="path">PID ${p.pid}${p.cwd && p.cwd !== '/' ? `<br>${esc(p.cwd)}` : ''}<br>${esc(p.cmdline)}</span>`)}</button>
    ${p.group === 'dev' ? button('Open', 'port-visit', first) : ''}${p.self ? '<span class="tag">This app</span>' : button('Stop', 'port-stop', p.pid)}</div>`;
}

screens.ports = {
  title: 'Ports', needs: ['ports'],
  view() {
    const all = data.ports.value, q = ports.query.trim().toLowerCase();
    const list = (all || []).filter((p) => !q || [p.command, p.project, p.cwd, ...p.ports.map((n) => `:${n}`)].some((s) => String(s || '').toLowerCase().includes(q)));
    const mine = list.filter((p) => p.group === 'dev'), other = list.filter((p) => p.group !== 'dev'), open = ports.others || !!q;
    const names = [...new Set(other.map((p) => p.command))];
    return `<label class="field">${I.search}<input type="search" id="port-search" data-act="port-search" placeholder="Port, project or process" aria-label="Filter ports" autocomplete="off" spellcheck="false" value="${esc(ports.query)}"></label>`
      + failed("Couldn't read the open ports", 'ports')
      + (!all ? (data.ports.error ? '' : card(skeleton(3))) : q && !list.length ? empty(`Nothing is using "${esc(ports.query.trim())}"`, 'That port is free, or the process belongs to another user.')
        : (mine.length || !q ? head('Your projects', mine.length || '') + card(mine.length ? mine.map(portRow).join('') : empty('No dev servers running', 'Start one and it shows up here.')) : '')
        + (other.length ? card(`<div class="row"><button class="hit" ${attrs('port-others', '')} aria-expanded="${open}">${text('Apps and system', esc(names.slice(0, 3).join(', ')) + (names.length > 3 ? ` and ${names.length - 3} more` : ''))}<span class="size">${other.length}</span>${I.chev}</button></div>${open ? other.map(portRow).join('') : ''}`) : ''));
  },
};

Object.assign(actions, {
  'port-search'(_, el) { ports.query = el.value; render(); },
  'port-open'(pid) { toggle(ports.open, +pid); render(); },
  'port-others'() { ports.others = !ports.others; render(); },
  'port-visit': (port) => attempt(() => api('/api/dev/open', { url: `http://localhost:${port}` })),
  async 'port-stop'(pid) {
    const p = data.ports.value.find((x) => x.pid === +pid);
    if (!p) return;
    const on = `<b>${p.ports.map((n) => `:${n}`).join(', ')}</b>`;
    if (!await ask({ title: `Stop ${p.project || p.command}?`, yes: 'Stop', danger: p.group !== 'dev',
      body: `<p>Asks <b>${esc(p.command)}</b> (PID ${p.pid}) to quit and frees ${on}.</p>${p.group === 'dev' ? '' : '<p class="bad">This is an app or system process, not one of your projects. It may lose unsaved work or start again on its own.</p>'}` })) return;
    await attempt(async () => {
      let r = await api('/api/dev/ports/stop', { pid: p.pid });
      if (r.stillRunning && await ask({ title: `${p.command} didn't quit`, yes: 'Force quit', danger: true, body: '<p>Force it to quit? Any unsaved work in it is lost.</p>' })) r = await api('/api/dev/ports/stop', { pid: p.pid, force: true });
      toast(r.stillRunning ? `${p.command} is still running.` : `Stopped ${p.project || p.command}.`);
    });
    load('ports');
  },
});
