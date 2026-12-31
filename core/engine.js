// Pehra's decision engine. Takes one automatic payment and the memory of its mandate, and answers
// ALLOW, ASK or BLOCK, with the reason for every check. Plain rules, so each answer can be explained.
//
// It looks twice:  'notice'  at the 24-hour notice, while there is still time to ask the person
//                  'charge'  when the money is about to leave
// Essential bills are never blocked for looking odd. They are asked about, and paid if nobody replies.
(function (root) {
  const RULES = {
    essentialCodes: { 4900: 'electricity, gas or water', 4814: 'phone or broadband', 6012: 'loan', 6211: 'investment', 6300: 'insurance' },
    noticeHours: 24,          // RBI e-mandate framework 2026, clause 6
    pinAbove: 15000,          // clause 8(a): above this, a PIN is needed
    pinAboveHigh: 100000,     // clause 8(b): insurance and mutual funds
    maxAttempts: 4,           // UPI AutoPay: one try and three retries
    retryGapHours: 12,        // our setting
    priceSlack: 1.01,         // our setting: 1% for rounding
    priceBlock: 2,            // our setting: more than double the agreed price
    billSpike: 1.5,           // our setting: times the highest bill in the past year
    tooSoon: 0.8,             // our setting: share of the agreed gap between charges
    night: [0, 5],            // our setting: a RETRY between midnight and 5 am is asked about
    salaryHours: 24,          // our setting: a RETRY this soon after salary is asked about
    staleDays: 90,            // our setting: ask "still using this?" after this long without a yes
  };
  const clock = t => { const h = Math.floor(((t % 24) + 24) % 24); return (h % 12 || 12) + (h < 12 ? ' am' : ' pm'); };
  const rs = n => '₹' + Number(n).toLocaleString('en-IN');

  function decide(m, q, stage) {
    stage = stage || 'charge';
    const checks = [], R = RULES;
    const known = R.essentialCodes[m.mcc], essential = Boolean(known && m.verified);
    // level: 'ok', 'ask' or 'block'. For essential bills an odd-looking payment is asked about, not blocked.
    const add = (name, level, why, always) => checks.push({ name, level: level === 'block' && essential && !always ? 'ask' : level, why });
    const approved = q.approvedAmount !== undefined && q.amount <= q.approvedAmount;
    const past = m.history, last = past.length ? past[past.length - 1] : null;
    // The agreed price: saved at sign-up. If the offer never gave one, the last full payment is the only guide.
    const full = m.trial ? past.filter(h => h.t > m.trial.ends) : past;
    const agreed = m.price !== null && m.price !== undefined ? m.price : full.length ? full[full.length - 1].amount : null;
    const word = m.price === agreed ? 'you agreed to' : 'you paid last time';

    // 1. Permission
    if (m.status !== 'live') add('Permission', 'block', 'You ' + (m.status === 'paused' ? 'paused' : 'cancelled') + ' this AutoPay', true);
    else if (q.amount > m.cap) add('Permission', 'block', rs(q.amount) + ' is above your limit of ' + rs(m.cap), true);
    else add('Permission', 'ok', 'Active, and within your limit of ' + rs(m.cap));

    // 1b. Card: works for one merchant and one amount
    if (m.rail === 'card') {
      if (q.merchantId !== m.card.merchantId) add('Card lock', 'block', 'This card works only for ' + m.merchant + '. Another shop tried it', true);
      else if (stage === 'charge' && agreed !== null && q.amount > Math.max(agreed, approved ? q.approvedAmount : 0) * R.priceSlack) add('Card lock', 'block', 'This card is set to ' + rs(agreed) + ', not ' + rs(q.amount));
      else add('Card lock', 'ok', 'Right shop' + (agreed !== null ? ', card set to ' + rs(Math.max(agreed, approved ? q.approvedAmount : 0)) : ''));
    }

    // 2. Notice (only once the charge arrives)
    if (stage === 'charge') {
      const hours = q.notice ? q.t - q.notice.t : 0;
      if (!q.notice) add('24-hour notice', 'block', 'No notice was sent before this charge');
      else if (hours < R.noticeHours) add('24-hour notice', 'block', 'Notice came only ' + Math.floor(hours) + ' hours before');
      else if (q.amount > q.notice.amount) add('24-hour notice', 'block', 'Notice said ' + rs(q.notice.amount) + ', but the charge is ' + rs(q.amount));
      else add('24-hour notice', 'ok', 'Sent in time, with the same amount');
    }

    // 3. Price against what was agreed
    const trialJustEnded = m.trial && q.t >= m.trial.ends && !past.some(h => h.t > m.trial.ends);
    if (approved) add('Price', 'ok', 'You approved ' + rs(q.approvedAmount));
    else if (trialJustEnded && agreed === null) add('Price', 'ask', 'Trial ended. The offer never said it would cost ' + rs(q.amount));
    else if (trialJustEnded && q.amount > agreed * R.priceSlack) add('Price', 'block', 'Trial ended. You agreed to ' + rs(agreed) + ', but it wants ' + rs(q.amount));
    else if (trialJustEnded) add('Price', 'ask', 'Trial ended. First full charge of ' + rs(q.amount));
    else if (m.kind === 'variable') {
      const top = past.length ? Math.max(...past.slice(-12).map(h => h.amount)) : null;
      if (top === null) add('Price', 'ask', 'No earlier bills to compare with');
      else if (q.amount > top * R.billSpike) add('Price', 'ask', rs(q.amount) + ' is far above your highest recent bill, ' + rs(top));
      else add('Price', 'ok', 'Within your usual range, up to ' + rs(Math.round(top * R.billSpike)));
    } else if (agreed === null) add('Price', 'ask', 'No agreed price and no earlier payment to compare with');
    else if (q.amount > agreed * R.priceBlock) add('Price', 'block', 'More than double the ' + rs(agreed) + ' ' + word);
    else if (q.amount > agreed * R.priceSlack) add('Price', 'ask', 'Up from ' + rs(agreed) + ' to ' + rs(q.amount));
    else add('Price', 'ok', 'Matches the ' + rs(agreed) + ' ' + word);

    // 4. Timing
    const gapDays = last ? (q.t - last.t) / 24 : null;
    if (!trialJustEnded && gapDays !== null && gapDays < m.everyDays * R.tooSoon) add('Timing', 'block', 'Last paid ' + Math.floor(gapDays) + ' days ago. The next charge is due after ' + m.everyDays + ' days');
    else if (!approved && !essential && m.everyDays >= 180) add('Timing', 'ask', 'Yearly renewal. Do you still want it?');
    else add('Timing', 'ok', 'Due now');

    // 5. Retries (only once the charge arrives)
    if (stage === 'charge') {
      const gap = q.lastFailT === null || q.lastFailT === undefined ? null : q.t - q.lastFailT;
      if (q.attempt > R.maxAttempts) add('Retries', 'block', 'Attempt ' + q.attempt + '. UPI AutoPay allows ' + R.maxAttempts);
      else if (q.attempt > 1 && gap !== null && gap < R.retryGapHours) add('Retries', 'block', 'Tried again ' + (gap < 1 ? Math.round(gap * 60) + ' minutes' : Math.round(gap) + ' hours') + ' after failing');
      // A slow loop: at night, straight after salary, or a third try. For an essential bill a later retry is a help, not a trap.
      else if (q.attempt > 1 && !essential && !approved && q.salaryT !== null && q.salaryT !== undefined && q.t - q.salaryT < R.salaryHours) add('Retries', 'ask', 'Try ' + q.attempt + ' came at ' + clock(q.t) + ', soon after your salary');
      else if (q.attempt > 1 && !essential && !approved && q.t % 24 >= R.night[0] && q.t % 24 < R.night[1]) add('Retries', 'ask', 'Try ' + q.attempt + ' came at ' + clock(q.t));
      else if (q.attempt > 2 && !essential && !approved) add('Retries', 'ask', 'It has already failed ' + (q.attempt - 1) + ' times');
      else add('Retries', 'ok', q.attempt > 1 ? 'Try ' + q.attempt + ', after a fair gap' : 'First try');
    }

    // 6. Who is asking
    if (known && !m.verified && !approved) add('Merchant', 'ask', 'Says it is a ' + known + ' biller, but is not verified');
    else add('Merchant', 'ok', essential ? 'Verified ' + known + ' biller' : 'Treated as a subscription');

    // 7. Still using it? Never asked for essential bills.
    if (!essential) {
      const quiet = m.confirmedT === null || m.confirmedT === undefined ? null : (q.t - m.confirmedT) / 24;
      if (!approved && quiet !== null && quiet > R.staleDays) add('Still using it', 'ask', 'You last said yes ' + Math.floor(quiet / 30) + ' months ago. Still using it?');
      else add('Still using it', 'ok', quiet === null ? 'New' : 'You said yes recently');
    }

    // 8. RBI limit without a PIN
    const pin = [6211, 6300].includes(m.mcc) && m.verified ? R.pinAboveHigh : R.pinAbove;
    if (q.amount > pin) add('PIN limit', approved ? 'ok' : 'ask', approved ? 'You approved it with your PIN' : 'Above ' + rs(pin) + ', so RBI rules need your PIN');

    const has = l => checks.some(c => c.level === l);
    const verdict = has('block') ? 'BLOCK' : has('ask') ? 'ASK' : 'ALLOW';
    return { verdict, essential, checks, reasons: checks.filter(c => c.level === (verdict === 'BLOCK' ? 'block' : 'ask')).map(c => c.why),
      // No reply: an essential bill is paid. Above the PIN limit nobody can pay it for you, so Pehra keeps reminding.
      ifSilent: verdict !== 'ASK' ? null : !essential ? 'HOLD' : q.amount <= pin ? 'PAY' : 'REMIND' };
  }
  // The full journey of one payment: the day-before look, then the look when money is leaving.
  // Returns the answer the person would meet. A block at either look wins; a question at the first look comes next.
  function judge(m, q) {
    if (!q.notice) return decide(m, q, 'charge');
    const first = decide(m, { ...q, amount: q.notice.amount }, 'notice');
    if (first.verdict === 'BLOCK') return first;
    const second = decide(m, first.verdict === 'ASK' ? { ...q, approvedAmount: q.notice.amount } : q, 'charge');
    return second.verdict === 'BLOCK' || first.verdict === 'ALLOW' ? second : first;
  }
  const api = { decide, judge, RULES, rs };
  if (typeof module !== 'undefined') module.exports = api; else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
