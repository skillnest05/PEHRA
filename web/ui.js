// Small helpers shared by both screens. Text always goes in as text, never as HTML.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) { if (v === null || v === undefined || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k.toLowerCase()] = v; else if (k in e && k !== 'list' && k !== 'form') e[k] = v; else e.setAttribute(k, v); }
    e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '')); return e;
  }
  const PATHS = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', list: 'M5 7h14M5 12h14M5 17h9', plus: 'M12 5v14M5 12h14', clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', erase: 'M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4', yes: 'M5 12l5 5 9-10', next: 'M9 5l7 7-7 7' };
  function icon(name, size) { const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', size || 24); s.setAttribute('height', size || 24); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icon'); p.setAttribute('d', PATHS[name]); s.append(p); return s; }
  const rs = Bank.rs, date = t => new Date(Bank.EPOCH + t * 3600000), M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const day = t => date(t).getUTCDate() + ' ' + M[date(t).getUTCMonth()];
  const hour = t => { const n = date(t).getUTCHours(); return (n % 12 || 12) + (n < 12 ? ' am' : ' pm'); };
  const full = t => D[date(t).getUTCDay()] + ' ' + day(t);
  const near = (t, now) => { const a = Math.floor(t / 24), b = Math.floor(now / 24); return a === b ? 'today' : a === b + 1 ? 'tomorrow' : a === b - 1 ? 'yesterday' : day(t); };
  const every = d => ({ 30: 'a month', 90: 'every 3 months', 365: 'a year' }[d]);
  // A redraw must not close what the person has opened.
  const opened = box => [...box.querySelectorAll('details')].map(d => d.open && d.firstChild.textContent).filter(Boolean);
  const reopen = (box, names) => { for (const d of box.querySelectorAll('details')) if (names.includes(d.firstChild.textContent)) d.open = true; };
  window.UI = { opened, reopen, h, icon, rs, date, day, hour, full, near, every };
})();
