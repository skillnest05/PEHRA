// Connects the screens to the bank. With the server running it uses the server. Opened as a single file, the same bank
// runs inside the browser and saves there. Two open tabs stay in step either way.
(function () {
  const local = location.protocol === 'file:' || Boolean(window.PEHRA_ONE_FILE);
  let bank, tell = () => {}, link = () => {};
  const SPOT = 'pehra-bank-1', news = local && 'BroadcastChannel' in window ? new BroadcastChannel(SPOT) : null;
  // Only keeps the demo PIN from being readable at a glance. The server uses scrypt.
  const hash = (pin, salt) => { let a = 2166136261; for (let k = 0; k < 2000; k++) for (const c of salt + pin) { a ^= c.charCodeAt(0); a = Math.imul(a, 16777619); } return (a >>> 0).toString(16); };
  function open() { let state = null; try { state = JSON.parse(localStorage.getItem(SPOT)); } catch (e) { state = null; } bank = Bank.createBank({ state: state && state.v === 1 ? state : null, hash, salt: () => Math.random().toString(36).slice(2), now: () => Date.now() }); }
  async function send(path, body) {
    try { const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }); return { http: r.status, body: await r.json() }; }
    catch (e) { return { http: 0, body: { error: 'The Pehra server is not answering. Start it again, then retry' } }; }
  }
  window.Host = {
    local,
    start(onView, onLink) {
      tell = onView; link = onLink || link;
      if (local) { open(); if (news) news.onmessage = () => { open(); tell(bank.view()); }; link(true); return tell(bank.view()); }
      const live = new EventSource('/api/live'); live.onmessage = e => { link(true); tell(JSON.parse(e.data)); }; live.onerror = () => link(false);
    },
    async do(name, args) {
      if (!local) return (await send('/api/do/' + name, args)).body;
      const out = bank.call(name, args); try { localStorage.setItem(SPOT, JSON.stringify(bank.state())); } catch (e) { /* private window: works, but is not saved */ }
      if (news) news.postMessage(1); tell(bank.view()); return out;
    },
    // The two calls a merchant makes. Returns the status code and body a merchant would get.
    async merchant(kind, body) {
      if (!local) return send('/api/v1/' + kind + 's', body);
      const out = await this.do(kind, body); return out.error ? { http: 422, body: out } : { http: { PAID: 200, NOTED: 200, WAITING: 202, FAILED: 402, DECLINED: 403 }[out.result.status], body: out.result };
    },
  };
})();
