// Scores Pehra and three simple alternatives on the same simulated year.
(function (root) {
  const E = typeof module !== 'undefined' ? require('../core/engine.js') : root.Engine;
  const last = m => (m.history.length ? m.history[m.history.length - 1].amount : null);
  const methods = {
    'Alert after payment': () => 'ALLOW',
    'Block all AutoPay': () => 'BLOCK',
    'Block any rise over 20%': (m, q) => (last(m) !== null && q.amount > last(m) * 1.2 ? 'BLOCK' : 'ALLOW'),
    'Pehra': (m, q) => E.judge(m, q).verdict,
  };
  function score(events) {
    const out = {};
    for (const [name, f] of Object.entries(methods)) {
      const s = { traps: 0, caught: 0, trapBlocked: 0, bills: 0, billsBlocked: 0, billsAsked: 0, subs: 0, subsBlocked: 0, subsAsked: 0, lost: 0, atRisk: 0, missed: {} };
      for (const e of events) {
        const v = f(e.mandate, e.request);
        if (e.truth === 'trap') { s.traps++; s.atRisk += e.request.amount; if (v !== 'ALLOW') { s.caught++; if (v === 'BLOCK') s.trapBlocked++; } else { s.lost += e.request.amount; s.missed[e.story] = (s.missed[e.story] || 0) + 1; } }
        else if (e.truth === 'bill') { s.bills++; if (v === 'BLOCK') s.billsBlocked++; if (v === 'ASK') s.billsAsked++; }
        else { s.subs++; if (v === 'BLOCK') s.subsBlocked++; if (v === 'ASK') s.subsAsked++; }
      }
      out[name] = s;
    }
    return out;
  }
  if (typeof module !== 'undefined') module.exports = { score }; else root.Score = { score };
})(typeof self !== 'undefined' ? self : this);
