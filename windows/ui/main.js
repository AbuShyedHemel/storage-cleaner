// Vela: start-up. Loaded after core.js and every page.

buildNav();
initPalette();
initDock();
$('#elevate').onclick = elevate;
$('#home-brand').onclick = () => go('home');
setInterval(() => { if (!document.hidden) live(); }, 2000);
live();
route_();
