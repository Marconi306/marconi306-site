// Chi arriva con un link a una sezione (per esempio /#spiagge) ci resta anche mentre le foto si caricano e allungano la pagina.
// Si ferma appena la persona tocca, scorre o usa la tastiera.
(() => {
  const target = /^#[\w-]+$/.test(location.hash) && document.querySelector(`section${location.hash}`);
  if (!target) return;
  const events = ['touchstart', 'pointerdown', 'wheel', 'keydown'];
  const align = () => target.scrollIntoView({ behavior: 'instant', block: 'start' });
  const watcher = new ResizeObserver(align);
  const stop = () => { watcher.disconnect(); events.forEach(name => removeEventListener(name, stop)); };
  events.forEach(name => addEventListener(name, stop, { passive: true }));
  watcher.observe(document.body);
  align();
  addEventListener('load', () => { align(); setTimeout(stop, 8000); });
})();
