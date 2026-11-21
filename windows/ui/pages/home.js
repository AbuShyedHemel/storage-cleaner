// Home: health at a glance, every tool as a tile, and what to do next.

let homeData = null;

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

// One live line per tool, shown on its tile.
function catHint(id, o) {
  if (!o) return '';
  switch (id) {
    case 'storage': return `${fmt(o.disk.free)} free on ${o.disk.drive}`;
    case 'booster': return `${o.startup.enabled} startup app${o.startup.enabled === 1 ? '' : 's'} on`;
    case 'running': { const t = o.topApps.find((g) => !g.self); return `Memory ${o.mem.load}%${t ? ` · ${t.title || t.name} ${fmt(t.ws)}` : ''}`; }
    case 'fixers': return `${FIXES.length} fixes ready`;
    default: return 'Coming soon';
  }
}

function renderCats(o) {
  return `<div class="cats">${CATS.map((c) => `
    <button class="cat${c.soon ? ' soon' : ''}" data-cat="${c.id}">
      <div class="top">${chip(c, 'lg')}${c.soon ? '<span class="badge info">Soon</span>' : ''}</div>
      <div><b>${esc(c.name)}</b></div>
      <p>${esc(c.desc)}</p>
      <div class="hint" id="hint-${c.id}">${esc(catHint(c.id, o))}</div>
    </button>`).join('')}</div>`;
}

async function loadHome() {
  const el = $('#p-home');
  el.innerHTML = `<div class="hello"><h1>${greeting()}</h1><p class="lede">Checking your PC…</p></div>
    <div class="card loading"><span class="spin"></span>Checking memory, storage, startup apps and settings…</div>
    <h2>Tools</h2>${renderCats(null)}`;
  bindCats(el);
  try {
    const o = homeData = await api('overview');
    setAdmin(o.isAdmin);
    navBadge('booster', String(o.startup.enabled));
    const score = o.score, col = score >= 80 ? 'var(--good)' : score >= 55 ? '#f7b500' : 'var(--bad)';
    const verdict = score >= 80 ? 'Your PC is in good shape' : score >= 55 ? 'Your PC could run smoother' : 'Your PC needs attention';
    const top = o.advice.find((a) => a.level !== 'good');
    const C = 2 * Math.PI * 56;
    el.innerHTML = `
      <div class="hello"><h1>${greeting()}</h1><p class="lede">${esc(o.system.os)} · ${esc(o.system.cpu)} · up ${dur(o.system.uptime)}</p></div>
      <div class="card hero compact">
        <div class="ring"><svg viewBox="0 0 132 132"><circle class="track" cx="66" cy="66" r="56"/><circle class="val" cx="66" cy="66" r="56" stroke="${col}" stroke-dasharray="${C}" stroke-dashoffset="${C}" id="ring-val"/></svg>
          <div class="num"><div><b>${score}</b><span>Health</span></div></div></div>
        <div><h3>${verdict}</h3><p>${top ? esc(top.title) + '. ' + esc(top.detail) : 'Nothing urgent. Boost frees memory and clears temporary files whenever you like.'}</p>
          <div class="acts"><button class="btn primary big" id="boost">${ICON.bolt}Boost now</button><button class="btn big" id="home-refresh">${ICON.refresh}Check again</button></div></div>
      </div>
      <h2>Tools<span class="sub">Press <kbd>Ctrl</kbd> <kbd>K</kbd> to search everything</span></h2>
      ${renderCats(o)}
      <h2>Recommendations</h2>
      <div class="card advice">${o.advice.map((a) => `<div class="adv ${a.level}"><div class="ic">${LEVEL_ICON[a.level]}</div><div><b>${esc(a.title)}</b><span>${esc(a.detail)}</span></div>${a.go ? `<button class="btn sm" data-go="${esc(a.go)}">Open</button>` : ''}</div>`).join('')}</div>`;
    requestAnimationFrame(() => requestAnimationFrame(() => { $('#ring-val').style.strokeDashoffset = C * (1 - score / 100); }));
    bindCats(el);
    $$('[data-go]', el).forEach((b) => (b.onclick = () => go(b.dataset.go)));
    $('#home-refresh').onclick = loadHome;
    $('#boost').onclick = (e) => boost(e.currentTarget);
  } catch (e) { el.innerHTML = `<h1>Home</h1><div class="card err">${esc(e.message)}</div>`; }
}

function bindCats(el) { $$('[data-cat]', el).forEach((b) => (b.onclick = () => go(b.dataset.cat))); }

liveHooks.push((s) => {
  const h = $('#hint-running');
  if (h && homeData) { const t = homeData.topApps.find((g) => !g.self); h.textContent = `Memory ${s.mem.load}%${t ? ` · ${t.title || t.name} ${fmt(t.ws)}` : ''}`; }
});

PAGES.home = { load: loadHome };
addCommands([
  { group: 'Go to', name: 'Home', note: 'Health, tools and recommendations', icon: ICON.home, keys: 'overview dashboard health score', run: () => go('home') },
  ...CATS.map((c) => ({ group: 'Go to', name: c.name, note: c.soon ? 'Coming soon' : c.desc, icon: c.icon, color: c.color, run: () => go(c.id) })),
]);
