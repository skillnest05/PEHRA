// The customer's phone.
(function () {
  const { h, icon, rs, day, hour, full, near, every, date, opened, reopen } = UI, DAY = 24;
  let v = null, tab = 'home', sheet = null, pin = null, toast = null, lastNote = 0, filter = 'all', online = true, timer = null, late = false, busy = false;
  const root = () => document.getElementById('phone'), cap = s => s[0].toUpperCase() + s.slice(1);
  const mandate = id => v.mandates.find(m => m.id === id), request = id => v.requests.find(r => r.id === id);
  const go = s => { sheet = s; toast = null; draw(true); };
  const months = m => Math.floor((v.t - m.confirmedT) / DAY / 30);
  const btn = (label, f, cls) => h('button', { type: 'button', class: 'btn ' + (cls || ''), onclick: f }, label);
  const face = name => h('span', { class: 'face f' + ([...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 5), 'aria-hidden': 'true' }, name[0]);

  async function act(name, args, then) {
    if (busy) return; busy = true; const out = await Host.do(name, args); busy = false;
    if (out.error) { if (pin) { pin.typed = ''; pin.error = out.error; } else say({ title: out.error }); return draw(); }
    pin = null; if (then) then(out.result); draw(true);
  }
  // Asks for the PIN, then does the action.
  const withPin = (title, name, args, then) => { toast = null; pin = { title, typed: '', error: null, done: p => act(name, { ...args, pin: p }, then) }; draw(true); };
  function say(t) { toast = t; clearTimeout(timer); timer = setTimeout(() => { toast = null; draw(); }, 6000); draw(); }

  // ---- What the person sees for one payment
  const LABEL = { noticed: 'Expected', asking: 'Needs your answer', approved: 'You said yes', stopped: 'Stopped', refused: 'You said no', unpaid: 'Not paid', failed: 'Not enough balance', paid: 'Paid' };
  const TONE = { noticed: 'calm', asking: 'ask', approved: 'ok', stopped: 'stop', refused: 'stop', unpaid: 'calm', failed: 'ask', paid: 'ok' };
  const lead = r => { const bad = r.decision && r.decision.checks.filter(c => c.level === (r.decision.verdict === 'BLOCK' ? 'block' : 'ask')); return bad && bad.length ? bad[0] : null; };
  // Two bars at true scale: what was agreed, and what is being asked.
  function scale(a, aText, b, bText) { const top = Math.max(a, b), bar = (n, t, c) => h('div', { class: 'bar ' + c }, h('i', { style: 'width:' + Math.max(2, 100 * n / top) + '%' }), h('span', {}, t), h('b', {}, rs(n))); return h('div', { class: 'scale' }, bar(a, aText, 'was'), bar(b, bText, 'now')); }
  function tries(r) {
    const all = r.steps, rows = all.map((s, i) => ({ s, end: all[i + 1] })).filter(x => /^Charge arrived/.test(x.s.what)).map(({ s, end }, i) => ({ t: s.t, what: (i ? 'Tried again' : 'First try') + (end && end.what === 'Not enough balance' ? ', not enough balance' : ''), hot: false })); if (rows.length) rows[rows.length - 1].hot = true;
    if (rows.length && v.lastSalaryT > rows[0].t) rows.push({ t: v.lastSalaryT, what: 'Your salary arrived', money: true }); rows.sort((a, b) => a.t - b.t);
    return h('ol', { class: 'tries' }, rows.map(x => h('li', { class: x.hot ? 'hot' : x.money ? 'money' : '' }, h('time', {}, day(x.t) + ', ' + hour(x.t)), h('span', {}, x.what))));
  }
  function evidence(r, m) {
    const c = lead(r); if (!c) return null; const past = m.history;
    if (c.name === 'Card lock' && r.merchantId !== m.merchantId) return h('dl', { class: 'pair' }, h('dt', {}, 'Card made for'), h('dd', {}, m.merchant), h('dt', {}, 'Tried by'), h('dd', {}, r.shop));
    if (c.name === 'Price' || (c.name === 'Permission' && m.status === 'live') || c.name === 'Card lock') { if (m.kind === 'variable') { const top = Math.max(...past.slice(-12).map(x => x.amount)); return scale(top, 'Highest bill so far', r.amount, 'This bill'); } const was = m.price || (past.length ? past[past.length - 1].amount : 0); return was && !(r.status === 'paid') ? scale(was, 'You agreed', r.amount, 'They want') : null; }
    if (c.name === '24-hour notice' && r.noticeAmount && r.noticeAmount !== r.amount) return scale(r.noticeAmount, 'Notice said', r.amount, 'They charged');
    if (c.name === 'Retries') return tries(r);
    if (c.name === 'Still using it') return h('dl', { class: 'pair' }, h('dt', {}, 'Last time you said yes'), h('dd', {}, day(m.confirmedT)), h('dt', {}, 'Paid to them so far'), h('dd', {}, rs(past.reduce((s, x) => s + x.amount, 0))));
    return null;
  }
  const silence = r => ({ PAY: 'If you don’t answer, it will be paid, because a missed bill can cost more.', HOLD: 'If you don’t answer, the money stays with you.', REMIND: 'Nobody can pay this for you. Pehra keeps reminding you.' }[r.decision.ifSilent]);
  function answers(r, m) {
    if (r.canAnswer) return [
      btn('Pay ' + rs(r.amount), () => (r.needsPin ? withPin('Pay ' + rs(r.amount) + ' to ' + r.shop, 'pay', { id: r.id }) : act('pay', { id: r.id })), 'main'),
      btn('Don’t pay this time', () => act('refuse', { id: r.id })),
      m.essential ? null : btn('Cancel this AutoPay', () => stopIt(m), 'text')];
    if (r.canOverrule) return [btn('Keep it stopped', () => go(null), 'main'), btn(r.amount > m.cap ? 'Raise limit to ' + rs(r.amount) + ' and pay' : 'Pay it anyway', () => withPin('Pay ' + rs(r.amount) + ' to ' + r.shop, 'pay', { id: r.id })), m.essential ? null : btn('Cancel this AutoPay', () => stopIt(m), 'text')];
    if (['noticed', 'approved'].includes(r.status)) return [btn('Don’t pay this one', () => withPin('Stop ' + rs(r.amount) + ' to ' + r.shop, 'refuse', { id: r.id }))];
    return [];
  }
  const stopIt = m => withPin('Cancel ' + m.merchant, 'cancel', { mandateId: m.id }, () => { sheet = { kind: 'letter', id: m.id }; });

  // ---- Main screens
  function alertCard(r) {
    const m = mandate(r.mandateId), c = lead(r);
    return h('article', { class: 'alert ' + TONE[r.status] }, h('button', { type: 'button', class: 'alertTop', onclick: () => go({ kind: 'payment', id: r.id }) }, h('strong', {}, r.shop + ' wants ' + rs(r.amount)), h('span', {}, c ? c.why : LABEL[r.status])), evidence(r, m),
      h('div', { class: 'two' }, btn('Pay', () => (r.needsPin ? withPin('Pay ' + rs(r.amount) + ' to ' + r.shop, 'pay', { id: r.id }) : act('pay', { id: r.id })), 'main'), btn('See why', () => go({ kind: 'payment', id: r.id }))));
  }
  function coming() {
    const out = [];
    for (const m of v.mandates) {
      if (m.status !== 'live') continue;
      const r = v.requests.filter(x => x.mandateId === m.id && !x.arrived && ['noticed', 'approved', 'asking', 'stopped', 'refused'].includes(x.status)).pop(), last = m.history[m.history.length - 1];
      if (r) out.push({ t: r.dueT, m, r }); else { const t = m.trial && last && last.t < m.trial.ends ? m.trial.ends : last ? last.t + m.everyDays * DAY : null; if (t !== null && t > v.t - DAY && t < v.t + 35 * DAY) out.push({ t: Math.max(t, v.t), m, r: null }); }
    }
    return out.sort((a, b) => a.t - b.t);
  }
  function rowOf({ t, m, r }) {
    const usual = m.kind === 'variable' && m.history.length ? 'usually ' + rs(Math.min(...m.history.slice(-6).map(x => x.amount))) + ' to ' + rs(Math.max(...m.history.slice(-6).map(x => x.amount))) : null;
    const said = r ? { noticed: 'Notice matches, nothing to do', approved: 'You said yes', asking: 'Needs your answer', stopped: 'Pehra will not let this through', refused: 'You said no' }[r.status] : m.trial && !m.history.some(x => x.t > m.trial.ends) ? 'Trial ends' : usual || 'No notice yet';
    return h('button', { type: 'button', class: 'row', onclick: () => go(r ? { kind: 'payment', id: r.id } : { kind: 'autopay', id: m.id }) }, h('time', {}, h('b', {}, String(date(t).getUTCDate())), day(t).split(' ')[1]), h('span', { class: 'grow' }, h('b', {}, m.merchant), h('small', { class: r ? 'tone-' + TONE[r.status] : '' }, said)), h('span', { class: 'sum' + (r && ['stopped', 'refused'].includes(r.status) ? ' struck' : '') }, r ? rs(r.amount) : m.price ? rs(m.price) : ''));
  }
  function home() {
    const ask = v.requests.filter(r => r.canAnswer), stopped = v.requests.filter(r => r.status === 'stopped' && v.t - r.t < 3 * DAY).slice(-1), list = coming(), live = v.mandates.filter(m => m.status === 'live').length;
    const kept = v.requests.filter(r => ['stopped', 'refused', 'unpaid'].includes(r.status)).reduce((s, r) => s + r.amount, 0), stale = v.mandates.filter(m => m.status === 'live' && !m.essential && v.t - m.confirmedT > 60 * DAY);
    return [h('header', { class: 'top' }, h('p', {}, 'Hello, ' + v.user.name), h('p', { class: 'money' }, rs(v.balance)), h('p', { class: 'watch' }, 'Watching ' + live + ' AutoPays', kept ? h('b', {}, rs(kept) + ' kept with you') : null)),
      ask.length ? h('section', {}, h('h2', {}, ask.length === 1 ? 'One payment needs your answer' : ask.length + ' payments need your answer'), ask.map(alertCard)) : null,
      stopped.map(r => h('button', { type: 'button', class: 'alert stop line', onclick: () => go({ kind: 'payment', id: r.id }) }, h('strong', {}, 'Stopped ' + rs(r.amount) + ' to ' + r.shop), h('span', {}, lead(r) ? lead(r).why : ''))),
      stale.length ? h('button', { type: 'button', class: 'alert calm line', onclick: () => go({ kind: 'check' }) }, h('strong', {}, 'Still using ' + (stale.length === 1 ? stale[0].merchant : 'these ' + stale.length + ' subscriptions') + '?'), h('span', {}, 'A quick monthly check. It takes a few seconds.')) : null,
      h('section', {}, h('h2', {}, 'Coming up'), list.length ? list.slice(0, 7).map(rowOf) : h('p', { class: 'empty' }, 'Nothing is due in the next month.'))];
  }
  function autopays() {
    const group = (title, list) => (list.length ? h('section', {}, h('h2', {}, title), list.map(m => h('button', { type: 'button', class: 'row', onclick: () => go({ kind: 'autopay', id: m.id }) }, face(m.merchant), h('span', { class: 'grow' }, h('b', {}, m.merchant), h('small', { class: m.status === 'live' ? '' : 'tone-stop' }, m.status !== 'live' ? cap(m.status) : m.rail === 'card' ? 'Pehra card ending ' + m.card.last4 : 'UPI AutoPay')), h('span', { class: 'sum' }, m.price ? rs(m.price) : 'Varies', h('small', {}, every(m.everyDays)))))) : null);
    const on = v.mandates.filter(m => m.status !== 'cancelled');
    return [h('header', { class: 'plain' }, h('h1', {}, 'AutoPays')), group('Subscriptions', on.filter(m => !m.essential)), group('Bills, loans and savings', on.filter(m => m.essential)), group('Cancelled', v.mandates.filter(m => m.status === 'cancelled'))];
  }
  function activity() {
    const known = new Set(v.requests.map(r => r.id)), all = [...v.requests.filter(r => !['replaced', 'noticed', 'approved'].includes(r.status)).map(r => ({ t: r.steps[r.steps.length - 1].t, r })), ...v.ledger.filter(x => !known.has(x.requestId)).map(x => ({ t: x.t, x }))].sort((a, b) => b.t - a.t);
    const list = all.filter(e => filter === 'all' || (filter === 'paid' ? (e.r ? e.r.status === 'paid' : e.x.amount < 0) : e.r && ['stopped', 'refused', 'unpaid'].includes(e.r.status)));
    return [h('header', { class: 'plain' }, h('h1', {}, 'Activity'), h('div', { class: 'chips' }, [['all', 'All'], ['paid', 'Paid'], ['kept', 'Not paid']].map(([k, t]) => h('button', { type: 'button', 'aria-pressed': String(filter === k), onclick: () => { filter = k; draw(true); } }, t)))),
      h('section', {}, list.length ? list.slice(0, 60).map(({ t, r, x }) => h(r ? 'button' : 'div', { class: 'row', type: r ? 'button' : null, onclick: r ? () => go({ kind: 'payment', id: r.id }) : null }, face(r ? r.shop : x.title), h('span', { class: 'grow' }, h('b', {}, r ? r.shop : x.title), h('small', { class: r ? 'tone-' + TONE[r.status] : '' }, (r ? LABEL[r.status] : x.amount > 0 ? 'Received' : 'Paid') + ', ' + near(t, v.t))), h('span', { class: 'sum' + (r && r.status !== 'paid' ? ' struck' : '') }, (x && x.amount > 0 ? '+' : '') + rs(r ? r.amount : Math.abs(x.amount))))) : h('p', { class: 'empty' }, 'Nothing here yet.'))];
  }

  // ---- Sheets that open over a screen
  const head = title => h('header', { class: 'sheetTop' }, h('button', { type: 'button', class: 'round', 'aria-label': 'Close', onclick: () => go(null) }, icon('close')), h('h1', { id: 'sheetTitle' }, title));
  const SHEETS = {
    payment({ id }) {
      const r = request(id); if (!r) return null; const m = mandate(r.mandateId), d = r.decision, c = lead(r);
      const title = { stopped: 'Pehra stopped this payment', asking: 'Do you want to pay this?', paid: 'Paid', refused: 'You said no', unpaid: 'Not paid', failed: 'Not enough balance', approved: 'You said yes', noticed: 'Nothing unusual' }[r.status] || 'Replaced by a newer notice';
      const when = r.status === 'paid' ? 'Paid on ' + day(r.paidT) + ', ' + hour(r.paidT) : r.arrived ? 'Tried on ' + day(r.steps.filter(s => /^Charge|merchant tried/.test(s.what)).pop().t) : 'Due ' + near(r.dueT, v.t) + ', ' + hour(r.dueT);
      return [head(title), h('div', { class: 'hero ' + (TONE[r.status] || 'calm') }, h('p', {}, r.shop), h('p', { class: 'money' }, rs(r.amount)), h('p', {}, when)),
        c && r.status !== 'paid' ? h('div', { class: 'why' }, d.checks.filter(x => x.level === (d.verdict === 'BLOCK' ? 'block' : 'ask')).slice(0, r.merchantId === m.merchantId ? 9 : 1).map((x, i) => h('p', { class: i ? '' : 'first' }, x.why))) : null, evidence(r, m),
        r.canAnswer ? h('p', { class: 'hint' }, silence(r)) : null, h('div', { class: 'stack' }, answers(r, m)),
        d ? h('details', {}, h('summary', {}, 'What Pehra checked'), h('ul', { class: 'checks' }, d.checks.map(x => h('li', { class: x.level }, h('i', { 'aria-label': { ok: 'Fine', ask: 'Unsure', block: 'Not allowed' }[x.level] }, { ok: '✓', ask: '?', block: '✕' }[x.level]), h('b', {}, x.name), h('span', {}, x.why))))) : null,
        h('details', {}, h('summary', {}, 'What happened, step by step'), h('ol', { class: 'steps' }, r.steps.map(s => h('li', {}, h('time', {}, day(s.t) + ', ' + hour(s.t)), h('span', {}, s.what))))),
        h('button', { type: 'button', class: 'row link', onclick: () => go({ kind: 'autopay', id: m.id }) }, face(m.merchant), h('span', { class: 'grow' }, h('b', {}, 'See this AutoPay'), h('small', {}, m.merchant)), icon('next', 20))];
    },
    autopay({ id }) {
      const m = mandate(id), past = m.history.slice(-6), top = Math.max(1, ...past.map(x => x.amount)), live = m.status === 'live';
      return [head(m.merchant), m.rail === 'card' ? h('div', { class: 'card' + (live ? '' : ' off') }, h('span', {}, 'Pehra card'), h('b', { class: 'num' }, '••••  ••••  ••••  ' + m.card.last4), h('span', {}, 'Works only for ' + m.merchant), h('span', {}, m.price ? 'Set to ' + rs(m.price) + ' ' + every(m.everyDays) : 'Price not stated')) : null,
        h('dl', { class: 'pair' }, h('dt', {}, 'You agreed to'), h('dd', {}, m.price ? rs(m.price) + ' ' + every(m.everyDays) : m.kind === 'variable' ? 'The bill each month' : 'Price was not stated'), m.trial ? [h('dt', {}, 'Trial'), h('dd', {}, (m.trial.price ? rs(m.trial.price) : 'Free') + ' until ' + day(m.trial.ends))] : null, m.rail === 'card' && m.price ? null : [h('dt', {}, 'Your limit'), h('dd', {}, rs(m.cap))], h('dt', {}, 'Started'), h('dd', {}, day(m.since) + ' ' + date(m.since).getUTCFullYear()), h('dt', {}, 'Status'), h('dd', {}, live ? 'Active' : cap(m.status)), m.essential ? [h('dt', {}, 'Type'), h('dd', {}, 'Verified ' + m.kindName + ' biller')] : null),
        m.offer ? h('blockquote', {}, h('p', {}, m.offer), h('footer', {}, 'The offer you saved')) : null,
        past.length ? h('section', { class: 'inner' }, h('h2', {}, 'Past payments'), h('div', { class: 'bars', role: 'img', 'aria-label': past.map(x => day(x.t) + ' ' + rs(x.amount)).join(', ') }, past.map(x => h('div', {}, h('span', {}, rs(x.amount)), h('i', { style: 'height:' + Math.max(4, 70 * x.amount / top) + 'px' }), h('span', {}, day(x.t)))))) : null,
        m.status === 'cancelled' ? btn('Message to send them', () => go({ kind: 'letter', id: m.id })) : h('div', { class: 'stack' }, live && !m.essential && months(m) >= 1 ? btn('I’m still using this', () => act('keep', { mandateId: m.id }, () => say({ title: 'Noted. ' + m.merchant + ' stays' })), 'main') : null, m.rail === 'card' && m.price ? null : btn('Change limit', () => go({ kind: 'limit', id: m.id, cap: String(m.cap) })), btn(live ? 'Pause' : 'Start again', () => withPin((live ? 'Pause ' : 'Restart ') + m.merchant, 'pause', { mandateId: m.id })), btn('Cancel this AutoPay', () => stopIt(m), 'danger'))];
    },
    limit(s) { const m = mandate(s.id); return [head('Change limit'), h('p', { class: 'hint' }, 'Nothing above this can be taken by ' + m.merchant + '.' + (m.price ? ' You agreed to ' + rs(m.price) + '.' : '')), h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); withPin('Set limit to ' + rs(Number(s.cap)), 'limit', { mandateId: m.id, cap: Number(s.cap) }, () => { sheet = { kind: 'autopay', id: m.id }; }); } }, field('Limit for each payment (₹)', s, 'cap', { type: 'number', min: 1, max: 1000000, required: true }), h('button', { class: 'btn main' }, 'Save limit'))]; },
    check() {
      const list = v.mandates.filter(m => m.status === 'live' && !m.essential), old = list.filter(m => v.t - m.confirmedT > 60 * DAY), rest = list.filter(m => !old.includes(m));
      const line = m => h('div', { class: 'ask1' }, face(m.merchant), h('span', { class: 'grow' }, h('b', {}, m.merchant + (m.price ? ', ' + rs(m.price) : '')), h('small', {}, rs(m.history.reduce((a, x) => a + x.amount, 0)) + ' paid so far. ' + (months(m) >= 1 ? 'You last said yes ' + months(m) + (months(m) === 1 ? ' month ago' : ' months ago') : 'You said yes recently'))), h('div', { class: 'two' }, btn('Still using', () => act('keep', { mandateId: m.id })), btn('Cancel', () => stopIt(m), 'danger')));
      return [head('Still using these?'), old.length ? old.map(line) : h('p', { class: 'hint' }, 'All done. You have confirmed every subscription recently.'), rest.length ? [h('h2', {}, 'Confirmed recently'), rest.map(line)] : null, h('p', { class: 'hint' }, 'Bills, loans, SIPs and insurance are never on this list.')];
    },
    letter({ id }) {
      const m = mandate(id), text = 'To ' + m.merchant + ',\n\nPlease end my subscription from ' + day(m.cancelledT || v.t) + '. I have withdrawn my payment permission (reference ' + m.ref + '), so please do not charge me again.\n\nKindly confirm in writing.\n\n' + v.user.name, area = h('textarea', { rows: 10, readOnly: true, 'aria-label': 'Message to ' + m.merchant }); area.value = text;
      return [head(m.merchant + ' is cancelled'), h('p', { class: 'hint' }, 'They can’t charge you any more. Stopping the payment may not end the contract, so send them this message too.'), area, btn('Copy message', e => { area.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { ok = false; } e.target.textContent = ok ? 'Copied' : 'Press and hold the text to copy it'; }, 'main'), btn('Done', () => go(null))];
    },
    add(s) { return s.step === 2 ? addTerms(s) : [head('Add a subscription'), h('p', { class: 'hint' }, 'Pick an offer, or paste the text from the app you are signing up to. Pehra notes the price so every later charge can be compared with it.'), OFFERS.map(([n, t]) => h('button', { type: 'button', class: 'offer', onclick: () => readIt({ kind: 'add', merchant: n, offer: t }) }, h('b', {}, n), h('span', {}, t))), h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); readIt(s); } }, h('h2', {}, 'Your own offer'), field('Who are you paying?', s, 'merchant', { maxLength: 40, required: true, autocomplete: 'off' }), field('Offer text', s, 'offer', { rows: 3, maxLength: 600, required: true }, 'textarea'), h('button', { class: 'btn main' }, 'Read this offer'))]; },
  };
  const OFFERS = [['Study Notes AI', 'Unlock all lessons for 3 days at ₹5, then ₹149 per month. AutoPay limit up to ₹15,000.'], ['Recipe Box', 'Start your 7-day free trial. Auto-renews. Mandate amount up to ₹5,000.'], ['Chess Club', '₹120 per month. Cancel anytime.']];
  function field(label, s, key, { after, ...props }, tag) { const e = h(tag || 'input', { ...props, oninput: x => { s[key] = x.target.value; if (after) after(); } }); e.value = s[key] === null || s[key] === undefined ? '' : s[key]; return h('label', {}, label, e); }
  async function readIt(s) { const out = await Host.do('read', { offer: s.offer }); if (out.error) return say({ title: out.error }); const t = out.result; sheet = { ...s, kind: 'add', step: 2, ...t, trial: t.trialPrice !== null, rail: 'upi' }; draw(true); }
  function addTerms(s) {
    const n = x => (x === '' || x === null || x === undefined ? null : Number(x)), warn = h('div', { class: 'stack' });
    // Kept up to date while the person types
    const tell = () => { const price = n(s.price); warn.replaceChildren(...[s.unread ? h('p', { class: 'alert ask line' }, 'Pehra can’t read this language yet. Please fill in the terms.') : !price ? h('p', { class: 'alert stop line' }, h('strong', {}, 'The offer doesn’t say what you will pay later'), h('span', {}, 'Pehra will ask you before the first full charge.')) : null,
      s.asked ? h('p', { class: 'alert ask line' }, h('strong', {}, 'They ask for a limit of ' + rs(s.asked)), h('span', {}, !price ? 'That is a lot for a price they have not told you.' : s.rail === 'card' ? 'The card will open only for ' + rs(price) + '.' : 'Pehra will set it to ' + rs(price) + '.')) : null].filter(Boolean)); };
    tell();
    const pick = (k, t, sub) => h('button', { type: 'button', class: 'pick', 'aria-pressed': String(s.rail === k), onclick: () => { s.rail = k; draw(); } }, h('b', {}, t), h('small', {}, sub));
    return [head('Check the terms'), h('blockquote', {}, h('p', {}, s.offer), h('footer', {}, s.merchant)), h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); const first = s.trial ? n(s.trialPrice) : n(s.price); withPin(first ? 'Pay ' + rs(first) + ' now and save' : 'Save this agreement', 'add', { merchant: s.merchant, offer: s.offer, price: n(s.price), trialPrice: s.trial ? n(s.trialPrice) || 0 : null, trialDays: s.trial ? n(s.trialDays) : null, everyDays: Number(s.everyDays), rail: s.rail, asked: s.asked }, out => { sheet = { kind: 'autopay', id: out.mandateId }; tab = 'autopays'; say({ title: 'Saved. Pehra will compare every charge with this' }); }); } },
        h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: s.trial, onchange: e => { s.trial = e.target.checked; draw(); } }), 'It starts with a trial'),
        s.trial ? h('div', { class: 'two' }, field('Trial price (₹)', s, 'trialPrice', { type: 'number', min: 0, max: 1000000 }), field('Days', s, 'trialDays', { type: 'number', min: 1, max: 365, required: true })) : null,
        h('div', { class: 'two' }, field(s.trial ? 'Price after that (₹)' : 'Price (₹)', s, 'price', { type: 'number', min: 1, max: 1000000, required: !s.trial, after: tell }), h('label', {}, 'How often', h('select', { onchange: e => { s.everyDays = Number(e.target.value); } }, [[30, 'Every month'], [90, 'Every 3 months'], [365, 'Every year']].map(([d, t]) => h('option', { value: d, selected: d === Number(s.everyDays) }, t))))),
        warn,
        h('div', { class: 'two' }, pick('upi', 'UPI AutoPay', 'From your account'), pick('card', 'Pehra card', 'Works for this shop only')), h('button', { class: 'btn main' }, 'Save with PIN'))];
  }
  function pinPad() {
    const press = k => { if (busy) return; if (k === 'x') pin.typed = pin.typed.slice(0, -1); else if (pin.typed.length < 4) pin.typed += k; pin.error = null; draw(); if (pin.typed.length === 4) pin.done(pin.typed); };
    return h('div', { class: 'pin', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pinTitle', tabIndex: -1, onkeydown: e => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('x'); else if (e.key === 'Escape') { pin = null; draw(); } else return; e.preventDefault(); } },
      h('button', { type: 'button', class: 'round', 'aria-label': 'Go back', onclick: () => { pin = null; draw(); } }, icon('back')), h('h1', { id: 'pinTitle' }, pin.title), h('p', {}, 'Enter your PIN'), h('div', { class: 'dots', role: 'img', 'aria-label': pin.typed.length + ' of 4 digits entered' }, [0, 1, 2, 3].map(i => h('i', { class: i < pin.typed.length ? 'on' : '' }))), h('p', { class: 'wrong', role: 'alert' }, pin.error || ''),
      h('div', { class: 'keys' }, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'x'].map(k => (k === '' ? h('span') : h('button', { type: 'button', onclick: () => press(k), 'aria-label': k === 'x' ? 'Delete' : k }, k === 'x' ? icon('erase') : k)))));
  }
  const start = { name: '', pin: '' };
  const welcome = () => h('div', { class: 'welcome' }, h('div', {}, h('p', { class: 'mark', lang: 'hi' }, 'पहरा'), h('h1', {}, 'Pehra checks every AutoPay before the money leaves'), h('p', {}, 'This is a demo with a made-up bank account. No real money moves.')),
    h('form', { class: 'stack', onsubmit: e => { e.preventDefault(); act('setup', start, () => { start.pin = ''; tab = 'home'; }); } }, field('Your name', start, 'name', { maxLength: 30, required: true, autocomplete: 'off' }), field('Choose a 4-digit PIN', start, 'pin', { type: 'password', inputMode: 'numeric', pattern: '[0-9]{4}', maxLength: 4, required: true, autocomplete: 'off', title: '4 digits' }), h('small', {}, 'Don’t use your real UPI PIN.'), h('button', { class: 'btn main' }, 'Start')));

  function draw(fresh) {
    const el = root(); if (!el || !v) return;
    const old = el.querySelector('.scroll'), at = old && !fresh ? old.scrollTop : 0, open = fresh ? [] : opened(el), night = v.t % 24 < 6 || v.t % 24 >= 20;
    late = false; el.className = 'phone' + (night ? ' night' : '');
    const body = !v.user ? welcome() : sheet ? h('div', { class: 'sheet', 'data-tone': sheet.kind === 'payment' ? TONE[request(sheet.id).status] : null, role: 'dialog', 'aria-labelledby': 'sheetTitle' }, SHEETS[sheet.kind](sheet)) : h('div', { class: 'page' }, { home, autopays, activity }[tab]());
    const item = (k, name, i) => h('button', { type: 'button', 'aria-current': tab === k && !sheet ? 'page' : null, onclick: () => { tab = k; go(null); } }, icon(i), name);
    el.replaceChildren(h('div', { class: 'status' }, h('span', {}, hour(v.t)), h('span', {}, full(v.t))), online ? '' : h('p', { class: 'offline', role: 'alert' }, 'Not connected. Trying again…'), h('div', { class: 'scroll' }, body),
      v.user && !sheet ? h('nav', { class: 'tabs', 'aria-label': 'Main' }, item('home', 'Home', 'home'), item('autopays', 'AutoPays', 'list'), h('button', { type: 'button', onclick: () => go({ kind: 'add', merchant: '', offer: '' }) }, icon('plus'), 'Add'), item('activity', 'Activity', 'clock')) : '',
      pin ? pinPad() : '', h('div', { class: 'toastBox', role: 'status' }, toast ? h('button', { type: 'button', class: 'toast ' + (toast.tone || ''), onclick: () => { const id = toast.requestId; toast = null; if (id) { pin = null; go({ kind: 'payment', id }); } else draw(); } }, h('b', {}, toast.title), toast.body ? h('span', {}, toast.body) : null) : null));
    reopen(el, open); el.querySelector('.scroll').scrollTop = at; if (pin) el.querySelector('.pin').focus({ preventScroll: true });
  }
  window.Phone = {
    update(view) {
      const first = v === null, reset = v && v.user && !view.user; v = view; if (reset) { sheet = pin = toast = null; tab = 'home'; lastNote = 0; }
      if (sheet && ((sheet.kind === 'payment' && !request(sheet.id)) || (['autopay', 'limit', 'letter'].includes(sheet.kind) && !v.mandates.some(m => m.id === sheet.id)))) sheet = null;
      const fresh = v.notes.filter(n => n.id > lastNote), n = fresh.filter(x => x.kind !== 'info').pop() || fresh[fresh.length - 1]; if (v.notes.length) lastNote = v.notes[v.notes.length - 1].id;
      const typing = document.activeElement && root().contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if (n && !first && !typing) return say({ title: n.title, body: n.body, requestId: n.requestId, tone: { ask: 'ask', stop: 'stop', fail: 'ask' }[n.kind] });
      if (typing && !reset) { late = true; return; } draw();
    },
    link(ok) { if (ok !== online) { online = ok; draw(); } },
    open(kind, id) { pin = null; go({ kind, id }); },
  };
  document.addEventListener('focusout', () => setTimeout(() => { if (late && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) draw(); }, 300));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sheet && !pin && root().contains(document.activeElement)) go(null); });
})();
