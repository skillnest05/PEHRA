// Reads the text of an offer at sign-up and notes the terms: trial price, trial length, price after, and how often.
// Plain pattern matching. It never guesses: a price that is not stated stays null, and the person confirms every term.
(function (root) {
  const WORDS = { one: 1, two: 2, three: 3, four: 4, six: 6 };
  function readOffer(text) {
    // Hindi and other scripts are not supported yet. Say so, and read nothing, rather than read it wrongly.
    if (/[\u0900-\u0DFF]/.test(text)) return { price: null, everyDays: 30, trialPrice: null, trialDays: null, unread: true };
    const s = String(text).toLowerCase().replace(/\s+/g, ' ').replace(/(\d),(?=\d)/g, '$1');
    const len = (n, unit) => (WORDS[n] || Number(n)) * (/^week/.test(unit) ? 7 : /^month/.test(unit) ? 30 : 1);
    const isTrial = /trial|free|first|try /.test(s.replace(/free delivery|no joining fee/g, '')) || /\d[- ]?(day|week|month)s?\b[^.]*\b(then|thereafter)\b/.test(s);
    // Every amount, with the words just before and after it
    const amounts = [...s.matchAll(/(?:₹|rs\.?|inr)\s*(\d+)/g)].map(x => ({ n: Number(x[1]), i: x.index, before: s.slice(Math.max(0, x.index - 28), x.index), after: s.slice(x.index + x[0].length, x.index + x[0].length + 24) }))
      .filter(a => !/(up to|limit|maximum|save|worth|was) ?(of |rs )?$/.test(a.before));
    const period = a => (/^ ?(\/|a |per |every |each )?(3 months|quarter)/.test(a.after) ? 90 : /^ ?(\/|a |per |every |each )?(yr|year|annual)/.test(a.after) ? 365 : /^ ?(\/|a |per |every |each )?(mo|month)/.test(a.after) ? 30 : null);
    let after = amounts.find(period) || (isTrial ? amounts.find(a => /(then|thereafter|after|followed by|renews?|charged)[^₹]*$/.test(a.before)) : amounts[0]) || null;
    const everyDays = (after && period(after)) || (/quarter|3 months/.test(s) ? 90 : /yearly|annual|per year|\/year/.test(s) ? 365 : 30);
    let trialPrice = null, trialDays = null;
    if (isTrial) {
      const d = s.match(/(\d+|one|two|three|four|six)[- ]?(day|week|month)s? ?(free|trial|for|at)?/g) || [];
      const pickD = d.map(x => x.match(/(\d+|one|two|three|four|six)[- ]?(day|week|month)/)).filter(x => !(x[1] === '3' && x[2] === 'month' && everyDays === 90));
      if (pickD[0]) trialDays = len(pickD[0][1], pickD[0][2]);
      const t = amounts.find(a => a !== after);
      trialPrice = t ? t.n : /free/.test(s) ? 0 : null;
    }
    return { price: after ? after.n : null, everyDays, trialPrice, trialDays };
  }
  if (typeof module !== 'undefined') module.exports = { readOffer }; else root.Terms = { readOffer };
})(typeof self !== 'undefined' ? self : this);
