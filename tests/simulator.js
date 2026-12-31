// Makes up a year of automatic payments for many people, and labels each one from the STORY that created it,
// never from the engine's rules. Written before the engine.
//   truth: 'trap'  the person would not have agreed to this charge
//          'bill'  a genuine essential bill (power, broadband, loan, SIP, insurance)
//          'sub'   a genuine subscription charge the person expects
// Times are in hours from the start of the year, so t % 24 is the hour of the day.
// Version 2 adds: large EMIs, salary day, night and after-salary retries, cards, forgotten monthly subscriptions,
// offers that never state a price, and two traps the engine has NO rule for (marked "no rule").
(function (root) {
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  function simulate(seed, people, hard) {
    const r = rng(seed), out = [];
    const between = (a, b) => a + r() * (b - a), pick = a => a[Math.floor(r() * a.length)], chance = p => r() < p;
    const round = (n, to) => Math.max(to, Math.round(n / to) * to), MONTH = 730;
    const goodHour = () => pick([2, 6, 7, 8, 9, 14, 15, 16, 22, 23]);
    const at = (month, day, hour) => Math.floor((month * MONTH + day * 24) / 24) * 24 + (hour === undefined ? goodHour() : hour);
    let id = 0;
    const mandate = o => ({ id: ++id, status: 'live', kind: 'fixed', verified: false, trial: null, price: null, everyDays: 30, history: [], rail: 'upi', card: null, confirmedT: null, ...o });
    let payday = 1;
    const lastSalary = t => { let best = null; for (let k = -2; k < 13; k++) { const s = at(k, payday, 1); if (s <= t) best = s; } return best; };
    // Two in five subscriptions sit on a card. The card is locked to its merchant and to the agreed price.
    const maybeCard = m => { if (chance(0.4)) { m.rail = 'card'; m.card = { merchantId: 'shop' + m.id }; } return m; };
    // One charge. The mandate is copied as it stood at that moment.
    const charge = (m, amount, t, truth, story, o = {}) => out.push({ mandate: { ...m, history: m.history.slice() }, truth, story,
      request: { amount, t, attempt: 1, lastFailT: null, merchantId: 'shop' + m.id, salaryT: lastSalary(t), notice: { t: t - between(24.5, 40), amount }, ...o } });
    const paid = (m, t, amount) => m.history.push({ t, amount });
    // Genuine first tries sometimes fail for low balance and are tried again a day or so later.
    const lateRetry = t => (chance(0.05) ? { attempt: chance(0.2) ? 3 : 2, lastFailT: t - between(18, 50) } : {});
    // Genuine billers sometimes send the notice late.
    const lateNotice = (t, amount) => (chance(hard ? 0.02 : 0.01) ? { notice: { t: t - between(12, 23), amount } } : {});

    for (let p = 0; p < people; p++) {
      const day = Math.floor(between(1, 26)); payday = pick([1, 1, 1, 5, 7, 10]);
      // ---- genuine essential bills
      { const base = between(500, 2600), swing = between(0.3, hard ? 1.7 : 1.2), noise = hard ? 0.22 : 0.14;
        const m = mandate({ merchant: 'State Electricity Board', mcc: 4900, verified: true, kind: 'variable', cap: round(base * 6, 500) });
        const bill = k => round(base * (1 + swing * Math.max(0, Math.sin((k - 2) / 12 * 2 * Math.PI))) * (1 + (r() + r() - 1) * noise * 2), 1);
        for (let k = -6; k < 0; k++) paid(m, at(k, day), bill(k));
        for (let k = 0; k < 12; k++) { const a = bill(k), t = at(k, day);
          if (chance(0.006)) { const wrong = Math.min(m.cap, round(a * between(1.8, 3.5), 1)); charge(m, wrong, t, 'trap', 'wrong bill from a genuine biller'); continue; }
          charge(m, a, t, 'bill', 'electricity', { ...lateRetry(t), ...lateNotice(t, a) }); paid(m, t, a); } }
      { let price = pick([499, 599, 799, 999]); const m = mandate({ merchant: 'City Broadband', mcc: 4814, verified: true, price, cap: price * 3 }), rise = chance(0.3) ? Math.floor(between(2, 11)) : -1;
        paid(m, at(-1, day), price);
        for (let k = 0; k < 12; k++) { if (k === rise) price = round(price * between(1.05, 1.2), 1); const t = at(k, day); charge(m, price, t, 'bill', k === rise ? 'broadband tariff rise' : 'broadband', { ...lateRetry(t), ...lateNotice(t, price) }); paid(m, t, price); if (k === rise) m.price = price; } }
      if (chance(0.55)) { const e = round(chance(0.35) ? between(15500, 60000) : between(1500, 14000), 1), m = mandate({ merchant: 'Home Finance EMI', mcc: 6012, verified: true, price: e, cap: e }); paid(m, at(-1, 5), e);
        for (let k = 0; k < 12; k++) { const t = at(k, 5); charge(m, e, t, 'bill', 'loan EMI', { ...lateRetry(t), ...lateNotice(t, e) }); paid(m, t, e); } }
      if (chance(0.5)) { let s = pick([500, 1000, 2000, 5000]); const step = chance(0.3) ? Math.floor(between(1, 11)) : -1, m = mandate({ merchant: 'Index Fund SIP', mcc: 6211, verified: true, price: s, cap: s * 2 }); paid(m, at(-1, 7), s);
        for (let k = 0; k < 12; k++) { if (k === step) s = round(s * 1.1, 10); const t = at(k, 7); charge(m, s, t, 'bill', k === step ? 'SIP step-up' : 'SIP', lateRetry(t)); paid(m, t, s); if (k === step) m.price = s; } }
      if (chance(0.5)) { const a = round(between(4000, 40000), 1), t = at(Math.floor(between(0, 12)), day), m = mandate({ merchant: 'Life Insurance', mcc: 6300, verified: true, price: a, cap: round(a * 1.3, 1), everyDays: 365 }); paid(m, t - 8760, a); charge(m, a, t, 'bill', 'yearly insurance', lateNotice(t, a)); }

      // ---- genuine subscriptions
      const subs = Math.floor(between(1, 4));
      for (let s = 0; s < subs; s++) { let price = pick([49, 99, 119, 149, 199, 299, 499]); const m = maybeCard(mandate({ merchant: pick(['Film Stream', 'Music Box', 'Cloud Space', 'News Daily', 'Gym Pass']), mcc: 5968, price: chance(0.85) ? price : null, cap: Math.max(1000, price * 5), confirmedT: at(-1, day) })), up = chance(0.08) ? Math.floor(between(2, 11)) : -1;
        paid(m, at(-1, day), price);
        for (let k = 0; k < 12; k++) { const t = at(k, day + s); if (k > 0 && chance(0.7)) m.confirmedT = t - between(1, 20) * 24; if (k === up) price = round(price * between(1.3, 2), 1); charge(m, price, t, 'sub', k === up ? 'plan the person upgraded' : 'subscription', lateRetry(t)); paid(m, t, price); if (k === up) { m.price = price; m.confirmedT = t; } } }

      // ---- traps: each person meets two or three in the year
      const traps = Math.floor(between(2, 4));
      for (let k = 0; k < traps; k++) {
        const mon = Math.floor(between(3, 12)); let t = at(mon, day); const price = pick([99, 149, 199, 299, 499]);
        const name = pick(['Film Stream Plus', 'PDF Tools Pro', 'Fit At Home', 'Study Notes AI', 'Photo Magic']);
        const m = maybeCard(mandate({ merchant: name, mcc: 5968, price: chance(0.85) ? price : null, cap: 5000, confirmedT: t - between(2, 40) * 24 }));
        const past = n => { for (let j = n; j > 0; j--) paid(m, t - j * MONTH, price); };
        const story = pick(['trial jumps above agreed price', 'trial ends quietly', 'silent price rise', 'silent price rise', 'small price rise', 'charged after cancelling', 'charged twice', 'rapid retries', 'too many retries', 'no notice', 'amount differs from notice', 'forgotten yearly renewal', 'poses as a utility', 'charged sooner than agreed', 'night retry loop', 'night retry loop', 'retry right after salary', 'retry right after salary', 'forgotten monthly subscription', 'forgotten monthly subscription', 'forgotten monthly subscription', 'card used by another shop', 'one or two rupees added (no rule)', 'same service billed twice under two names (no rule)', 'loan company raises the EMI']);
        const say = (amount, o) => charge(m, amount, t, 'trap', story, o);
        if (story === 'trial jumps above agreed price') { const f = pick([0, 1, 2, 99]); m.trial = { price: f, ends: t - 1 }; paid(m, t - 14 * 24, f); say(pick([999, 1499, 1999])); }
        else if (story === 'trial ends quietly') { const f = pick([0, 1, 2]); m.trial = { price: f, ends: t - 1 }; paid(m, t - 14 * 24, f); say(price); }
        else if (story === 'silent price rise') { past(3); say(round(price * between(hard ? 1.12 : 1.2, 3), 1)); }
        else if (story === 'small price rise') { past(3); say(round(price * between(1.03, 1.12), 1)); }
        else if (story === 'charged after cancelling') { past(3); m.status = 'cancelled'; say(price); }
        else if (story === 'charged twice') { past(2); paid(m, t - between(20, 200), price); say(price); }
        else if (story === 'rapid retries') { past(2); say(price, { attempt: pick([2, 3, 4]), lastFailT: t - between(0.1, hard ? 6 : 3) }); }
        else if (story === 'too many retries') { past(2); say(price, { attempt: pick([5, 6, 7]), lastFailT: t - between(3, 24) }); }
        else if (story === 'no notice') { past(2); say(price, { notice: null }); }
        else if (story === 'amount differs from notice') { past(2); const a = round(price * between(1.3, 4), 1); say(a, { notice: { t: t - 26, amount: price } }); }
        else if (story === 'forgotten yearly renewal') { m.everyDays = 365; m.price = pick([999, 1499, 2999]); paid(m, t - 8760, m.price); say(m.price); }
        else if (story === 'poses as a utility') { m.mcc = 4900; m.merchant = 'Power Saver Plus'; past(3); say(round(price * between(1.3, 3), 1)); }
        else if (story === 'night retry loop') { t = at(mon, day, pick([1, 2, 3, 4])); past(2); say(price, { attempt: pick([2, 3, 4]), lastFailT: t - between(20, 30) }); }
        else if (story === 'retry right after salary') { t = at(mon, payday, 1) + between(0.2, 12); past(2); say(price, { attempt: pick([2, 3, 4]), lastFailT: t - between(20, 72) }); }
        else if (story === 'forgotten monthly subscription') { past(5); m.confirmedT = chance(0.2) ? t - 10 * 24 : t - between(80, 300) * 24; say(price); }
        else if (story === 'card used by another shop') { m.rail = 'card'; m.card = { merchantId: 'shop' + m.id }; past(2); say(round(price * between(0.5, 1), 1), { merchantId: 'stranger' }); }
        else if (story === 'one or two rupees added (no rule)') { past(3); say(price + pick([1, 2])); }
        else if (story === 'same service billed twice under two names (no rule)') { past(3); say(price); }
        else if (story === 'loan company raises the EMI') { const e = round(between(2000, 12000), 1); Object.assign(m, { merchant: 'Quick Loan EMI', mcc: 6012, verified: true, rail: 'upi', card: null, price: e, cap: e * 2 }); paid(m, t - MONTH, e); say(round(e * between(1.1, 1.9), 1)); }
        else if (story === 'charged sooner than agreed') { past(1); m.history = [{ t: t - 30 * 24, amount: price }]; paid(m, t - between(9, 16) * 24, price); say(price); }
      }
    }
    return out;
  }
  const api = { simulate };
  if (typeof module !== 'undefined') module.exports = api; else root.Simulator = api;
})(typeof self !== 'undefined' ? self : this);
