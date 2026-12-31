// Single payments we wrote by hand, with the answer we would want. Written before the engine.
// want: 'ALLOW', 'ASK' or 'BLOCK'. Times are hours; "now" is 10000.
const now = 10000, day = 24, month = 730;
const m = o => ({ id: 1, merchant: 'Film Stream', mcc: 5968, verified: false, kind: 'fixed', status: 'live', price: 199, cap: 5000, everyDays: 30, trial: null, rail: 'upi', card: null, confirmedT: now - 10 * day, history: [{ t: now - 2 * month, amount: 199 }, { t: now - month, amount: 199 }], ...o });
const q = (amount, o) => ({ amount, t: now, attempt: 1, lastFailT: null, merchantId: 'shop1', salaryT: now - 12 * day, notice: { t: now - 26, amount }, ...o });
const at3 = 9987; // 3 in the morning
const card = o => m({ rail: 'card', card: { merchantId: 'shop1' }, ...o });
const loan = o => m({ merchant: 'Home Finance EMI', mcc: 6012, verified: true, price: 25000, cap: 25000, history: [{ t: now - month, amount: 25000 }], ...o });
const power = o => m({ merchant: 'State Electricity Board', mcc: 4900, verified: true, kind: 'variable', price: null, cap: 8000, history: [900, 1100, 1300, 1000].map((amount, i) => ({ t: now - (4 - i) * month, amount })), ...o });
module.exports = [
  ['Same subscription, same price', m(), q(199), 'ALLOW'],
  ['99 rupee trial turns into 1,999; 199 was agreed', m({ trial: { price: 99, ends: now - 1 }, history: [{ t: now - 14 * day, amount: 99 }] }), q(1999), 'BLOCK'],
  ['Trial ends at the agreed price', m({ trial: { price: 1, ends: now - 1 }, history: [{ t: now - 14 * day, amount: 1 }] }), q(199), 'ASK'],
  ['Price rises from 199 to 249', m(), q(249), 'ASK'],
  ['Charged after cancelling', m({ status: 'cancelled' }), q(199), 'BLOCK'],
  ['Second charge in the same month', m({ history: [{ t: now - month, amount: 199 }, { t: now - 3 * day, amount: 199 }] }), q(199), 'BLOCK'],
  ['Fifth attempt', m(), q(199, { attempt: 5, lastFailT: now - 10 }), 'BLOCK'],
  ['Retry 20 minutes after a failure, at 3 am', m(), q(199, { attempt: 2, lastFailT: now - 0.33 }), 'BLOCK'],
  ['Retry two days after a failure', m(), q(199, { attempt: 2, lastFailT: now - 48 }), 'ALLOW'],
  ['No 24-hour notice for a subscription', m(), q(199, { notice: null }), 'BLOCK'],
  ['Notice said 199, charge is 899', m(), q(899, { notice: { t: now - 26, amount: 199 } }), 'BLOCK'],
  ['Above the limit the person set', m({ cap: 500 }), q(900), 'BLOCK'],
  ['Yearly plan renews', m({ everyDays: 365, price: 1499, history: [{ t: now - 8760, amount: 1499 }] }), q(1499), 'ASK'],
  ['Ordinary electricity bill', power(), q(1250), 'ALLOW'],
  ['Higher summer electricity bill', power(), q(1800), 'ALLOW'],
  ['Electricity bill five times higher', power(), q(6500), 'ASK'],
  ['Electricity bill with a late notice', power(), q(1100, { notice: { t: now - 18, amount: 1100 } }), 'ASK'],
  ['Loan EMI, same amount', m({ merchant: 'Home Finance EMI', mcc: 6012, verified: true, price: 9200, cap: 9200, history: [{ t: now - month, amount: 9200 }] }), q(9200), 'ALLOW'],
  ['Loan EMI, second try next day', m({ merchant: 'Home Finance EMI', mcc: 6012, verified: true, price: 9200, cap: 9200, history: [{ t: now - month, amount: 9200 }] }), q(9200, { attempt: 2, lastFailT: now - 24 }), 'ALLOW'],
  ['Broadband price up 12%', m({ merchant: 'City Broadband', mcc: 4814, verified: true, price: 799 , history: [{ t: now - month, amount: 799 }] }), q(895), 'ASK'],
  ['Yearly insurance, same premium', m({ merchant: 'Life Insurance', mcc: 6300, verified: true, price: 8000, cap: 10000, everyDays: 365, history: [{ t: now - 8760, amount: 8000 }] }), q(8000), 'ALLOW'],
  ['Unverified app that calls itself a utility', m({ merchant: 'Power Saver Plus', mcc: 4900, verified: false }), q(599), 'BLOCK'],
  ['Subscription charged after 12 days instead of 30', m({ history: [{ t: now - 12 * day, amount: 199 }] }), q(199), 'BLOCK'],
  ['Price drops', m(), q(149), 'ALLOW'],
  // Added for version 2
  ['3 am retry, a day after failing', m(), q(199, { t: at3, attempt: 2, lastFailT: at3 - 24, notice: { t: at3 - 26, amount: 199 } }), 'ASK'],
  ['Retry two hours after salary', m(), q(199, { attempt: 2, lastFailT: now - 30, salaryT: now - 2 }), 'ASK'],
  ['Third try in the daytime', m(), q(199, { attempt: 3, lastFailT: now - 30 }), 'ASK'],
  ['EMI retried after salary', loan({ price: 9200, cap: 9200, history: [{ t: now - month, amount: 9200 }] }), q(9200, { attempt: 2, lastFailT: now - 30, salaryT: now - 2 }), 'ALLOW'],
  ['Trial ends, but the offer never gave a price', m({ price: null, trial: { price: 1, ends: now - 1 }, history: [{ t: now - 14 * day, amount: 1 }] }), q(1999), 'ASK'],
  ['No price saved, same as last month', m({ price: null }), q(199), 'ALLOW'],
  ['No price saved, three times last month', m({ price: null }), q(599), 'BLOCK'],
  ['Card charged by its own shop', card(), q(199), 'ALLOW'],
  ['Card charged by another shop', card(), q(120, { merchantId: 'other' }), 'BLOCK'],
  ['Card charged above the agreed price', card(), q(249), 'BLOCK'],
  ['Card charged 249 after the person said yes', card(), q(249, { approvedAmount: 249 }), 'ALLOW'],
  ['Not confirmed for four months', m({ confirmedT: now - 120 * day }), q(199), 'ASK'],
  ['Electricity is never asked "still using this?"', power({ confirmedT: null }), q(1250), 'ALLOW'],
  ['Large EMI, no answer yet', loan(), q(25000), 'ASK'],
  ['Large EMI, approved the day before', loan(), q(25000, { approvedAmount: 25000 }), 'ALLOW'],
];
