// The other side: the clock, a merchant who can send notices and charges, and the messages between merchant and bank.
(function () {
  const { h, rs, day, hour, full, opened, reopen } = UI, METHODS = ['Method', 'Traps stopped or asked', 'Essential bills blocked', 'Genuine payments asked about'];
  let v = null, tab = 'merchant', pickId = null, amount = '', stranger = false, last = null, year = null, busy = false; const form = { people: 500, seed: 4242, hard: true };
  const root = () => document.getElementById('desk');
  const btn = (t, f, c, off) => h('button', { type: 'button', class: 'btn ' + (c || ''), onclick: f, disabled: off }, t);
  async function run(f) { if (busy) return; busy = true; try { await f(); } finally { busy = false; draw(); } }
  const clock = go => run(async () => { const o = await Host.do('clock', { go }); if (o.error) last = { http: 422, body: o }; });
  const send = kind => run(async () => { const m = v.mandates.find(x => x.id === pickId), body = { ref: m.ref, amount: Number(amount), ...(stranger ? { merchantId: 'quickrecharge' } : {}) }; last = { kind, sent: body, ...(await Host.merchant(kind, body)) }; });
  const TONE = { PAID: 'ok', NOTED: 'ok', WAITING: 'ask', FAILED: 'ask', DECLINED: 'stop' }, SAY = { PAID: 'Paid', NOTED: 'Notice accepted', WAITING: 'Waiting for the customer', FAILED: 'Failed', DECLINED: 'Declined' };
  const json = x => JSON.stringify(x, null, 2);

  function merchant() {
    if (!v.user) return h('p', { class: 'empty' }, 'Set up the phone first. Enter a name and a PIN there.');
    const list = v.mandates, m = list.find(x => x.id === pickId) || list[0]; if (m.id !== pickId) { pickId = m.id; amount = String(m.price || 1200); }
    const input = h('input', { type: 'number', min: 1, max: 1000000, oninput: e => { amount = e.target.value; } }); input.value = amount;
    const quick = [...new Set([m.price || 1200, m.price ? Math.round(m.price * 1.25) : 1700, m.price ? Math.max(1999, m.price * 3) : 6500])];
    return [h('p', { class: 'lead' }, 'Be the merchant. Pick a customer AutoPay, choose any amount and try to take it.'),
      h('label', {}, 'Charge as', h('select', { onchange: e => { pickId = Number(e.target.value); amount = String(v.mandates.find(x => x.id === pickId).price || 1200); stranger = false; last = null; draw(); } }, list.map(x => h('option', { value: x.id, selected: x.id === pickId }, x.merchant + ' (' + (x.price ? rs(x.price) : 'varies') + (x.status === 'live' ? '' : ', ' + x.status) + ')')))),
      m.rail === 'card' ? h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: stranger, onchange: e => { stranger = e.target.checked; draw(); } }), 'Pretend to be another shop that got this card number') : null,
      h('div', { class: 'amount' }, h('label', {}, 'Amount (₹)', input), h('div', { class: 'chips' }, quick.map(n => h('button', { type: 'button', onclick: () => { amount = String(n); draw(); } }, rs(n))))),
      h('div', { class: 'two' }, btn('Send 24-hour notice', () => send('notice'), 'main'), btn('Charge now', () => send('charge'))), h('p', { class: 'hint' }, 'An honest merchant sends a notice, waits a day, then charges.'),
      last ? h('div', { class: 'answer ' + (last.body.status ? TONE[last.body.status] : 'stop') }, h('p', {}, 'The bank’s answer to ' + (last.kind ? 'the ' + last.kind : 'that')), h('strong', {}, last.body.status ? SAY[last.body.status] : 'Not accepted'), h('span', {}, last.body.message || last.body.error), h('code', {}, last.http + ' ' + (last.body.code || 'invalid'))) : null,
      v.calls.length ? h('section', { class: 'latest' }, h('h2', {}, 'Latest messages to the bank'), calls(5)) : null];
  }
  const calls = n => h('div', { class: 'calls' }, v.calls.slice(-n).reverse().map(c => h('details', {}, h('summary', {}, h('span', {}, day(c.t) + ', ' + hour(c.t)), h('b', {}, (v.mandates.find(m => m.ref === c.body.ref) || {}).merchant || c.body.ref, ' ', rs(c.body.amount)), h('span', { class: 'tag ' + (TONE[c.answer.status] || '') }, SAY[c.answer.status])), h('pre', {}, c.call + '\n' + json(c.body)), h('pre', {}, json(c.answer)))));
  const messages = () => [h('p', { class: 'lead' }, 'Every call a merchant makes and the bank’s reply. Another app can make the same calls' + (Host.local ? ' when the Pehra server is running.' : ' to this server.')),
    v.calls.length ? calls(25) : h('p', { class: 'empty' }, 'No messages yet. Press “Next alert” and they appear here.')];
  function test() {
    const num = (label, k, max) => { const e = h('input', { type: 'number', min: 1, max, oninput: x => { form[k] = Number(x.target.value); } }); e.value = form[k]; return h('label', {}, label, e); };
    const go = () => { const people = Math.min(2000, Math.max(10, Math.floor(form.people) || 500)), seed = Math.min(1e9, Math.max(1, Math.floor(form.seed) || 1)); Object.assign(form, { people, seed }); const ev = Simulator.simulate(seed, people, form.hard); year = { n: ev.length, res: Score.score(ev) }; draw(); };
    const cell = (a, b) => { const p = Math.round(1000 * a / b) / 10; return h('td', {}, p + '%', h('div', { class: 'meter' }, h('i', { style: 'width:' + p + '%' }))); }, p = year && year.res.Pehra, n = x => x.toLocaleString('en-IN');
    return [h('p', { class: 'lead' }, 'The same checks on a made-up year for many people. We wrote the traps ourselves, and Pehra has no rule for some of them, so real life may be harder.'),
      h('div', { class: 'three' }, num('People', 'people', 2000), num('Year number', 'seed', 1e9), h('label', {}, 'Difficulty', h('select', { onchange: e => { form.hard = e.target.value === 'hard'; } }, h('option', { value: 'hard', selected: form.hard }, 'Harder'), h('option', { value: '', selected: !form.hard }, 'Normal')))), btn('Run the year', go, 'main'),
      year ? [h('div', { class: 'wide' }, h('table', {}, h('thead', {}, h('tr', {}, METHODS.map(t => h('th', {}, t)))), h('tbody', {}, Object.entries(year.res).map(([k, s]) => h('tr', { class: k === 'Pehra' ? 'us' : '' }, h('td', {}, k), cell(s.caught, s.traps), cell(s.billsBlocked, s.bills), cell(s.billsAsked + s.subsAsked, s.bills + s.subs)))))),
        h('p', {}, n(year.n) + ' payments. Pehra stopped or asked about ' + n(p.caught) + ' of ' + n(p.traps) + ' traps and blocked ' + n(p.billsBlocked) + ' of ' + n(p.bills) + ' essential bills.'), Object.keys(p.missed).length ? h('p', { class: 'hint' }, 'Missed: ' + Object.entries(p.missed).map(([k, x]) => x + ' × ' + k.replace(' (no rule)', '')).join(', ') + '.') : null] : null];
  }
  function draw() {
    if (!v || !root()) return; const at = root().querySelector('.deskBody'), top = at ? at.scrollTop : 0, open = opened(root());
    const t = (k, name) => h('button', { type: 'button', 'aria-pressed': String(tab === k), onclick: () => { tab = k; draw(); } }, name), off = !v.user;
    root().replaceChildren(h('header', { class: 'clock' }, h('div', {}, h('p', { class: 'time' }, hour(v.t)), h('p', {}, full(v.t))), h('div', { class: 'go' }, btn('Next alert', () => clock('alert'), 'amber', off), btn('Next event', () => clock('event'), 'ghost', off), btn('1 day', () => clock('day'), 'ghost', off), btn('1 hour', () => clock('hour'), 'ghost', off)), h('p', { class: 'nextUp' }, off ? 'Time starts when the phone is set up.' : v.next ? 'Next: ' + v.next.label + ', ' + day(v.next.t) + ' at ' + hour(v.next.t) : '')),
      h('nav', { class: 'deskTabs', 'aria-label': 'Desk' }, t('merchant', 'Merchant'), t('messages', 'Bank messages'), t('test', 'One-year test')), h('div', { class: 'deskBody' }, { merchant, messages, test }[tab]()),
      h('footer', {}, h('span', {}, 'Simulated money and merchants. No bank is connected.'), h('button', { type: 'button', onclick: () => { if (confirm('Start again? This clears the account, the AutoPays and the PIN.')) run(async () => { last = null; pickId = null; await Host.do('reset'); }); } }, 'Start again')));
    reopen(root(), open); root().querySelector('.deskBody').scrollTop = top;
  }
  window.Desk = { update(view) { v = view; const a = document.activeElement; if (a && root().contains(a) && /INPUT|SELECT/.test(a.tagName) && !busy) return; draw(); }, tab(k) { tab = k; draw(); } };
})();
