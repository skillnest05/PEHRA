// A small bank with Pehra inside it. It keeps one customer's account, AutoPays, payment requests and clock.
// The same file runs in the server (saved in SQLite) and in the browser (saved in the browser), so both behave alike.
// All money and merchants are simulated.
(function (root) {
  const isNode = typeof module !== 'undefined';
  const E = isNode ? require('./engine.js') : root.Engine, T = isNode ? require('./terms.js') : root.Terms;
  const DAY = 24, EPOCH = Date.UTC(2026, 0, 1), rs = E.rs;
  const at = (y, m, d, h) => (Date.UTC(y, m - 1, d, h || 0) - EPOCH) / 3600000;
  const NOTICE_LEAD = 26, ANSWER_HOURS = 12, SHOPS = { quickrecharge: 'Quick Recharge World' };
  const CODES = { 'Permission': 'not_permitted', 'Card lock': 'card_locked', '24-hour notice': 'no_valid_notice', 'Price': 'price_above_agreed', 'Timing': 'too_early', 'Retries': 'too_many_tries' };
  class Refused extends Error {}
  const need = (ok, message) => { if (!ok) throw new Refused(message); };
  const isAmount = n => typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= 1000000;
  const text = (v, max) => String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

  function fresh() {
    const S = { v: 1, t: at(2027, 1, 5, 9), user: null, balance: 34000, salary: 62000, lastSalaryT: at(2027, 1, 1, 1), mandates: [], requests: [], ledger: [], notes: [], calls: [], extras: [], seq: 100, tries: 0, lockedUntil: 0, keptBefore: 0 };
    const add = (merchant, mcc, price, due, o = {}) => {
      const { amounts, past = 6, yesDaysAgo = 20, plan = {}, ...rest } = o, everyDays = rest.everyDays || 30, essential = Boolean(E.RULES.essentialCodes[mcc]);
      const m = { id: ++S.seq, ref: 'AP' + S.seq, merchantId: merchant.toLowerCase().replace(/[^a-z]/g, ''), merchant, mcc, verified: essential, kind: 'fixed', status: 'live', price, cap: price, everyDays, trial: null, rail: 'upi', card: null, offer: null, since: due - past * everyDays * DAY, confirmedT: essential ? null : S.t - yesDaysAgo * DAY, history: [], ...rest };
      if (!rest.history) for (let k = past; k > 0; k--) m.history.push({ t: due - k * everyDays * DAY, amount: price });
      m.plan = { dueT: due, amounts: amounts || [price], noticed: false, reqId: null, retryT: null, stubborn: false, pushy: false, ...plan };
      if (m.rail === 'card') m.card = { merchantId: m.merchantId, last4: '0' + (S.seq + 100) };
      S.mandates.push(m); return m;
    };
    add('Photo Magic', 5968, 199, at(2027, 1, 7, 10), { cap: 5000, amounts: [1999], since: at(2026, 12, 31, 9), yesDaysAgo: 5, trial: { price: 99, ends: at(2027, 1, 7, 9) }, history: [{ t: at(2026, 12, 31, 9), amount: 99 }], offer: 'Try Photo Magic for 7 days at ₹99, then ₹199 per month. AutoPay limit up to ₹5,000.', plan: { stubborn: true } });
    add('CityNet Broadband', 4814, 799, at(2027, 1, 9, 7), { cap: 1500 });
    add('Film Stream', 5968, 199, at(2027, 1, 11, 22), { cap: 500, amounts: [249] });
    const power = at(2027, 1, 13, 8);
    add('State Electricity Board', 4900, null, power, { kind: 'variable', cap: 8000, amounts: [1800, 6500, 1400], history: [980, 1040, 900, 1100, 1300, 1000].map((amount, i) => ({ t: power - (6 - i) * 30 * DAY, amount })) });
    add('Home Finance EMI', 6012, 25000, at(2027, 1, 15, 6));
    const cloud = add('Cloud Space', 5968, 210, at(2027, 1, 18, 14), { rail: 'card', cap: 1000 });
    add('Index Fund SIP', 6211, 3000, at(2027, 1, 20, 6));
    add('Gym Pass', 5968, 499, at(2027, 1, 22, 9), { past: 7, yesDaysAgo: 112, plan: { stubborn: true } });
    add('Design Pro', 5968, 3499, at(2027, 1, 31, 3), { past: 3, plan: { pushy: true } });
    add('Family Health Insurance', 6300, 18500, at(2027, 3, 2, 7), { everyDays: 365, past: 2 });
    S.extras.push({ t: at(2027, 1, 19, 2), ref: cloud.ref, amount: 149, merchantId: 'quickrecharge' });
    for (const m of S.mandates) for (const h of m.history) if (h.t > S.t - 45 * DAY) S.ledger.push({ id: ++S.seq, t: h.t, title: m.merchant, amount: -h.amount, mandateId: m.id, requestId: null });
    S.ledger.push({ id: ++S.seq, t: S.lastSalaryT, title: 'Salary', amount: S.salary, mandateId: null, requestId: null });
    S.ledger.sort((a, b) => a.t - b.t);
    return S;
  }

  // options: state, hash(pin, salt), salt(), now() in real milliseconds
  function createBank(options) {
    let S = options.state || fresh();
    const byId = id => { const m = S.mandates.find(x => x.id === id); need(m, 'That AutoPay was not found'); return m; };
    const reqById = id => { const r = S.requests.find(x => x.id === id); need(r, 'That payment was not found'); return r; };
    const essential = m => Boolean(E.RULES.essentialCodes[m.mcc] && m.verified);
    const pinAbove = m => ([6211, 6300].includes(m.mcc) && m.verified ? E.RULES.pinAboveHigh : E.RULES.pinAbove);
    const note = (kind, title, body, r) => { S.notes.push({ id: ++S.seq, t: S.t, kind, title, body, requestId: r ? r.id : null, seen: false }); if (S.notes.length > 200) S.notes.shift(); };
    const step = (r, what) => r.steps.push({ t: S.t, what });
    const shopName = (r, m) => (r.merchantId === m.merchantId ? m.merchant : SHOPS[r.merchantId] || 'Another shop');

    function checkPin(pin) {
      need(S.user, 'Set up Pehra first');
      need(options.now() >= S.lockedUntil, 'Too many wrong PINs. Try again in a minute');
      if (options.hash(String(pin || ''), S.user.salt) === S.user.pin) { S.tries = 0; return; }
      if (++S.tries >= 5) { S.tries = 0; S.lockedUntil = options.now() + 60000; }
      const e = new Refused('That PIN is not right'); e.save = true; throw e;
    }
    // A PIN is needed to go above a limit, above the RBI limit, or to overrule a block.
    const needsPin = (r, m) => r.status === 'stopped' || r.amount > m.cap || r.amount > pinAbove(m);
    const canOverrule = (r, m) => r.status === 'stopped' && m.status === 'live' && r.merchantId === m.merchantId;

    function question(r, m) { // what the engine is asked
      return { amount: r.amount, t: r.arrived ? S.t : r.dueT, attempt: r.attempt, lastFailT: r.lastFailT, merchantId: r.merchantId, salaryT: S.lastSalaryT, notice: r.noticeT === null ? null : { t: r.noticeT, amount: r.noticeAmount }, ...(r.approvedAmount ? { approvedAmount: r.approvedAmount } : {}) };
    }
    const newRequest = (m, amount, merchantId) => {
      const r = { id: ++S.seq, mandateId: m.id, amount, merchantId, shop: null, noticeT: null, noticeAmount: null, dueT: S.t, attempt: 1, lastFailT: null, arrived: false, status: 'new', decision: null, approvedAmount: null, overruled: false, deadlineT: null, moreTries: 0, t: S.t, steps: [] };
      r.shop = shopName(r, m); S.requests.push(r); if (S.requests.length > 400) S.requests.shift(); return r;
    };
    const reply = (status, code, message, r) => ({ status, code, message, request: r.id, attempt: r.attempt });

    // ---- What merchants can do
    function notice({ ref, amount, merchantId, dueT }) {
      const m = S.mandates.find(x => x.ref === ref); need(m, 'No AutoPay has that reference'); need(isAmount(amount), 'The amount must be between ₹1 and ₹10,00,000');
      const by = merchantId === undefined || merchantId === m.merchantId ? m.merchantId : 'quickrecharge';
      for (const old of S.requests) if (old.mandateId === m.id && old.merchantId === by && !old.arrived && ['noticed', 'asking', 'approved', 'stopped', 'refused'].includes(old.status)) { old.status = 'replaced'; step(old, 'The merchant sent a newer notice'); }
      const r = newRequest(m, amount, by); r.noticeT = S.t; r.noticeAmount = amount; r.dueT = Math.max(S.t + E.RULES.noticeHours, dueT || 0); step(r, 'Notice received for ' + rs(amount));
      const d = r.decision = E.decide(m, question(r, m), 'notice');
      if (d.verdict === 'ALLOW') { r.status = 'noticed'; step(r, 'Nothing unusual'); return reply('NOTED', 'ok', 'Notice accepted. Charge after 24 hours', r); }
      if (d.verdict === 'ASK') { r.status = 'asking'; r.deadlineT = r.dueT; step(r, 'Pehra asked you'); note('ask', r.shop + ' wants ' + rs(amount), d.reasons[0], r); return reply('NOTED', 'customer_asked', 'Notice accepted. The customer is being asked', r); }
      r.status = 'stopped'; step(r, 'Pehra stopped it'); note('stop', 'Stopped ' + rs(amount) + ' to ' + r.shop, d.reasons[0], r);
      return reply('DECLINED', codeOf(d), 'This payment will not be allowed', r);
    }
    const codeOf = d => { const c = d.checks.find(x => x.level === 'block'); return c ? CODES[c.name] || 'blocked' : 'blocked'; };

    function charge({ ref, amount, merchantId }) {
      const m = S.mandates.find(x => x.ref === ref); need(m, 'No AutoPay has that reference'); need(isAmount(amount), 'The amount must be between ₹1 and ₹10,00,000');
      const by = merchantId === undefined || merchantId === m.merchantId ? m.merchantId : 'quickrecharge';
      const open = S.requests.filter(x => x.mandateId === m.id && x.merchantId === by && ['noticed', 'approved', 'asking', 'stopped', 'refused', 'failed', 'unpaid'].includes(x.status)).pop();
      // A new try on something still being asked, or already refused, changes nothing.
      if (open && open.status === 'asking' && open.arrived) return reply('WAITING', 'customer_asked', 'Still waiting for the customer', open);
      if (open && ['stopped', 'refused'].includes(open.status) && !(m.status === 'live' && open.arrived && S.t - open.t > 20 * DAY)) {
        open.arrived = true; open.moreTries++; step(open, 'The merchant tried to charge ' + rs(amount) + ' and was turned away');
        return reply('DECLINED', open.status === 'refused' ? 'customer_refused' : codeOf(open.decision), 'The customer’s bank did not allow this', open);
      }
      const r = open && !['stopped', 'refused'].includes(open.status) ? open : newRequest(m, amount, by);
      const waited = r.status === 'asking', again = r.arrived;
      if (again) r.attempt++;
      r.arrived = true; r.amount = amount; step(r, 'Charge arrived for ' + rs(amount) + (r.attempt > 1 ? ', try ' + r.attempt : ''));
      if (r.approvedAmount && r.overruled && amount <= r.approvedAmount && m.status === 'live') return settle(r, m);
      const d = r.decision = E.decide(m, question(r, m), 'charge');
      if (d.verdict === 'ALLOW') return settle(r, m);
      if (d.verdict === 'BLOCK') { r.status = 'stopped'; step(r, 'Pehra stopped it'); note('stop', 'Stopped ' + rs(amount) + ' to ' + r.shop, d.reasons[0], r); return reply('DECLINED', codeOf(d), 'The customer’s bank did not allow this', r); }
      if (waited && S.t >= r.deadlineT) return silent(r, m); // asked a day ago and never answered
      if (waited) { step(r, 'You still have time to answer'); return reply('WAITING', 'customer_asked', 'The customer still has time to answer', r); }
      r.status = 'asking'; r.deadlineT = S.t + ANSWER_HOURS; step(r, 'Pehra asked you'); note('ask', r.shop + ' wants ' + rs(amount), d.reasons[0], r);
      return reply('WAITING', 'customer_asked', 'The customer is being asked', r);
    }

    // Nobody answered in time.
    function silent(r, m) {
      const what = r.decision.ifSilent;
      if (what === 'PAY') { step(r, 'No answer. Essential bill, so it is paid on time'); return settle(r, m); }
      if (what === 'REMIND') { r.status = 'asking'; r.deadlineT = S.t + DAY; step(r, 'No answer yet. Reminder sent'); note('ask', r.shop + ' is still waiting for your PIN', rs(r.amount) + ' is due. Above ' + rs(pinAbove(m)) + ' nobody can pay it for you', r); return reply('WAITING', 'customer_pin_needed', 'The customer must approve this with a PIN', r); }
      r.status = 'unpaid'; r.lastFailT = S.t; step(r, 'No answer, so the money stayed with you'); note('info', 'Not paid: ' + rs(r.amount) + ' to ' + r.shop, 'You did not answer, so the money stayed with you', r);
      if (m.plan && m.plan.pushy && m.plan.reqId === r.id && r.attempt <= 4) m.plan.retryT = S.t + 12;
      return reply('DECLINED', 'no_answer', 'The customer did not approve this', r);
    }

    function settle(r, m) {
      if (S.balance < r.amount) { r.status = 'failed'; r.lastFailT = S.t; step(r, 'Not enough balance'); note('fail', 'Not enough balance for ' + r.shop, rs(r.amount) + ' was due. They may try again', r); return reply('FAILED', 'insufficient_funds', 'Not enough balance', r); }
      S.balance -= r.amount; r.status = 'paid'; r.paidT = S.t; m.history.push({ t: S.t, amount: r.amount }); step(r, 'Paid ' + rs(r.amount));
      if (r.approvedAmount && m.kind === 'fixed') m.price = r.amount;
      S.ledger.push({ id: ++S.seq, t: S.t, title: r.shop, amount: -r.amount, mandateId: m.id, requestId: r.id });
      note('paid', 'Paid ' + rs(r.amount) + ' to ' + r.shop, r.approvedAmount ? 'You approved this' : r.decision.verdict === 'ALLOW' ? 'Everything matched what you agreed' : 'You did not answer. Essential bills are paid on time', r);
      return reply('PAID', 'ok', 'Payment complete', r);
    }

    // ---- The clock. Merchants follow their own plans; nothing moves unless the clock does.
    const nextSalary = () => { const d = new Date(EPOCH + S.lastSalaryT * 3600000); return at(d.getUTCFullYear(), d.getUTCMonth() + 2, 1, 1); };
    function events() {
      const out = [{ t: nextSalary(), label: 'Salary arrives', run() { S.lastSalaryT = S.t; S.balance += S.salary; S.ledger.push({ id: ++S.seq, t: S.t, title: 'Salary', amount: S.salary, mandateId: null, requestId: null }); note('salary', 'Salary received', rs(S.salary) + ' was added'); } }];
      for (const x of S.extras) out.push({ t: x.t, label: (SHOPS[x.merchantId] || 'Another shop') + ' charges a card', run() { S.extras = S.extras.filter(y => y !== x); log('POST /api/v1/charges', x, charge(x)); } });
      for (const m of S.mandates) {
        const p = m.plan; if (!p || (m.status === 'cancelled' && !p.stubborn)) continue;
        if (p.retryT !== null) out.push({ t: p.retryT, label: m.merchant + ' tries again', run() { p.retryT = null; const b = { ref: m.ref, amount: p.lastAmount }; const a = charge(b); log('POST /api/v1/charges', b, a); after(m, a); } });
        else if (!p.noticed) out.push({ t: p.dueT - NOTICE_LEAD, label: m.merchant + ' sends a notice', run() { p.noticed = true; const b = { ref: m.ref, amount: p.amounts[0], dueT: p.dueT }, a = notice(b); p.reqId = a.request; log('POST /api/v1/notices', { ref: b.ref, amount: b.amount }, a); } });
        else out.push({ t: p.dueT, label: m.merchant + ' charges', run() { const b = { ref: m.ref, amount: p.amounts[0] }; p.lastAmount = b.amount; const a = charge(b); p.reqId = a.request; log('POST /api/v1/charges', b, a); p.noticed = false; p.dueT += m.everyDays * DAY; if (p.amounts.length > 1) p.amounts.shift(); if (m.status === 'cancelled') p.stubborn = false; after(m, a); } });
      }
      for (const r of S.requests) if (r.status === 'asking' && r.arrived) out.push({ t: r.deadlineT, label: 'Time to answer ' + r.shop + ' runs out', run() { silent(r, byId(r.mandateId)); } });
      return out.sort((a, b) => a.t - b.t);
    }
    const after = (m, a) => { if (a.status === 'FAILED' && a.attempt <= 4) m.plan.retryT = S.t + DAY; };
    const log = (call, body, answer) => { S.calls.push({ id: ++S.seq, t: S.t, call, body, answer }); if (S.calls.length > 60) S.calls.shift(); };
    function runTo(end, stopWhen) {
      for (let guard = 0; guard < 5000; guard++) {
        const e = events()[0];
        if (!e || e.t > end) break;
        S.t = Math.max(S.t, e.t); e.run();
        if (stopWhen && stopWhen()) return;
      }
      if (Number.isFinite(end)) S.t = Math.max(S.t, end);
    }

    // ---- Everything the screens can ask for
    const actions = {
      setup({ name, pin }) {
        need(!S.user, 'Pehra is already set up'); const n = text(name, 30); need(n, 'Enter your name'); need(/^\d{4}$/.test(String(pin)), 'Choose a PIN of 4 digits');
        const salt = options.salt(); S.user = { name: n, salt, pin: options.hash(String(pin), salt) };
      },
      pay({ id, pin }) {
        const r = reqById(id), m = byId(r.mandateId); need(r.status === 'asking' || canOverrule(r, m), 'This payment can no longer be changed'); need(m.status === 'live', 'This AutoPay is not active');
        if (needsPin(r, m)) checkPin(pin);
        r.overruled = r.status === 'stopped'; r.approvedAmount = r.amount; if (r.amount > m.cap) { m.cap = r.amount; step(r, 'You raised the limit to ' + rs(r.amount)); }
        if (!essential(m)) m.confirmedT = S.t;
        step(r, 'You said yes'); if (r.arrived) settle(r, m); else r.status = 'approved';
        return { status: r.status };
      },
      refuse({ id, pin }) { const r = reqById(id); need(['asking', 'approved', 'noticed'].includes(r.status), 'This payment can no longer be changed'); if (r.status !== 'asking') checkPin(pin); // RBI clause 6(c): opting out of a payment needs a PIN
        r.status = 'refused'; step(r, 'You said no'); },
      cancel({ mandateId, pin }) {
        const m = byId(mandateId); need(m.status !== 'cancelled', 'Already cancelled'); checkPin(pin); m.status = 'cancelled'; m.cancelledT = S.t; if (m.plan) m.plan.retryT = null;
        for (const r of S.requests) if (r.mandateId === m.id && ['asking', 'approved', 'noticed'].includes(r.status)) { r.status = 'refused'; step(r, 'You cancelled this AutoPay'); }
      },
      pause({ mandateId, pin }) { const m = byId(mandateId); need(m.status !== 'cancelled', 'This AutoPay is cancelled'); checkPin(pin); m.status = m.status === 'paused' ? 'live' : 'paused'; },
      limit({ mandateId, cap, pin }) { const m = byId(mandateId); need(m.status !== 'cancelled', 'This AutoPay is cancelled'); need(isAmount(cap), 'Enter a limit between ₹1 and ₹10,00,000'); checkPin(pin); m.cap = cap; },
      keep({ mandateId }) { const m = byId(mandateId); need(m.status === 'live' && !essential(m), 'Nothing to confirm here'); m.confirmedT = S.t; },
      read({ offer }) { const s = text(offer, 600); need(s, 'Paste the offer first'); const lim = s.replace(/(\d),(?=\d)/g, '$1').match(/(?:up to|limit|maximum)\D{0,12}(\d+)/i); return { ...T.readOffer(s), asked: lim ? Number(lim[1]) : null }; },
      add({ merchant, offer, price, trialPrice, trialDays, everyDays, rail, asked, pin }) {
        const name = text(merchant, 40); need(name, 'Enter who you are paying'); need([30, 90, 365].includes(everyDays), 'Choose how often you pay');
        const hasTrial = trialPrice !== null && trialPrice !== undefined; need(price === null || isAmount(price), 'Enter a price between ₹1 and ₹10,00,000');
        if (hasTrial) { need(typeof trialPrice === 'number' && trialPrice >= 0 && trialPrice <= 1000000, 'Enter the trial price'); need(Number.isInteger(trialDays) && trialDays > 0 && trialDays <= 365, 'Enter the trial length in days'); }
        need(hasTrial || price !== null, 'Enter the price'); need(asked === null || asked === undefined || isAmount(asked), 'The limit is not a valid amount');
        checkPin(pin); const first = hasTrial ? trialPrice : price; need(S.balance >= first, 'Not enough balance for the first payment');
        const id = ++S.seq, merchantId = 'm' + id, card = rail === 'card', ends = S.t + (hasTrial ? trialDays : everyDays) * DAY;
        const story = STORIES[name], next = story || price || 999;
        const m = { id, ref: 'AP' + id, merchantId, merchant: name, mcc: 5968, verified: false, kind: 'fixed', status: 'live', price, everyDays, cap: card ? asked || Math.max(5000, price || 0) : price || asked || 5000, trial: hasTrial ? { price: trialPrice, ends: ends - 1 } : null, rail: card ? 'card' : 'upi', card: card ? { merchantId, last4: String(1000 + id % 9000) } : null, offer: text(offer, 600) || null, since: S.t, confirmedT: S.t, history: first > 0 || hasTrial ? [{ t: S.t, amount: first }] : [], plan: { dueT: ends, amounts: [next], noticed: false, reqId: null, retryT: null, stubborn: Boolean(story), pushy: false } };
        S.mandates.push(m);
        if (first > 0) { S.balance -= first; S.ledger.push({ id: ++S.seq, t: S.t, title: name, amount: -first, mandateId: id, requestId: null }); }
        return { mandateId: id };
      },
      seen() { for (const n of S.notes) n.seen = true; },
      // The desk: the clock, and the two calls a merchant can make
      clock({ go }) {
        if (go === 'hour') runTo(S.t + 1); else if (go === 'day') runTo(S.t + DAY); else if (go === 'event') { let done = false; runTo(Infinity, () => (done = true)); return { done }; }
        else if (go === 'alert') { const n = S.seq; runTo(S.t + 60 * DAY, () => S.notes.some(x => x.id > n && ['ask', 'stop', 'fail'].includes(x.kind))); } else need(false, 'Unknown step');
      },
      notice(b) { need(S.user, 'Set up the phone first'); const x = { ref: text(b.ref, 20), amount: b.amount, merchantId: b.merchantId }, a = notice(x); log('POST /api/v1/notices', x, a); return a; },
      charge(b) { need(S.user, 'Set up the phone first'); const x = { ref: text(b.ref, 20), amount: b.amount, merchantId: b.merchantId }, a = charge(x); log('POST /api/v1/charges', x, a); return a; },
      reset() { S = fresh(); },
    };

    function view() {
      const { user, plan, extras, tries, lockedUntil, ...rest } = S, next = events()[0];
      return JSON.parse(JSON.stringify({ ...rest, user: user ? { name: user.name } : null, next: next ? { t: Math.max(next.t, S.t), label: next.label } : null,
        mandates: S.mandates.map(({ plan: p, ...m }) => ({ ...m, essential: essential(m), kindName: E.RULES.essentialCodes[m.mcc] || null })),
        requests: S.requests.map(r => { const m = byId(r.mandateId); return { ...r, needsPin: needsPin(r, m), canOverrule: canOverrule(r, m), canAnswer: r.status === 'asking' }; }) }));
    }
    return {
      view, state: () => S,
      call(name, args) {
        if (!Object.prototype.hasOwnProperty.call(actions, name)) return { error: 'Unknown action' };
        const before = JSON.stringify(S);
        try { return { ok: true, result: actions[name](args && typeof args === 'object' ? args : {}) || null }; }
        catch (e) { if (!(e instanceof Refused)) { S = JSON.parse(before); throw e; } if (!e.save) S = JSON.parse(before); return { error: e.message }; }
      },
    };
  }
  // What these made-up shops really do when the trial ends. Any other shop charges the price it stated.
  const STORIES = { 'Study Notes AI': 1499, 'Recipe Box': 1299 };
  const api = { createBank, at, EPOCH, rs };
  if (isNode) module.exports = api; else root.Bank = api;
})(typeof self !== 'undefined' ? self : this);
