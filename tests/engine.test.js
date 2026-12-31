// node tests/engine.test.js              hand-written cases and the practice year
// node tests/engine.test.js --held-out   a new, harder year and new offers, kept aside until version 2 was finished
const { decide, judge } = require('../core/engine.js'), { simulate } = require('./simulator.js'), { score } = require('./score.js');
let bad = 0; const cases = require('./cases.js');
for (const [name, m, q, want] of cases) { const d = decide(m, q); if (d.verdict !== want) { bad++; console.log('WRONG', name, 'want', want, 'got', d.verdict, d.reasons); } }
console.log(`Hand-written cases: ${cases.length - bad} of ${cases.length} right`);
const { readOffer } = require('../core/terms.js'), offers = require('./offers.js');
const held = process.argv.includes('--held-out'), people = 500, ev = held ? simulate(4242, people, true) : simulate(1, people, false);
const set = held ? offers.heldOut : offers.practice; let okOffers = 0;
for (const o of set) { const got = readOffer(o.text); if (JSON.stringify(got, Object.keys(o.want)) === JSON.stringify(o.want)) okOffers++; else console.log('OFFER', o.text, '\n   got', JSON.stringify(got), '\n   want', JSON.stringify(o.want)); }
console.log(`Offers read fully right: ${okOffers} of ${set.length}`);
console.log(`${held ? 'Held-out' : 'Practice'} year: ${people} people, ${ev.length} payments`);
const pct = (a, b) => (100 * a / b).toFixed(1) + '%';
for (const [n, s] of Object.entries(score(ev))) console.log(n.padEnd(24), `traps stopped or asked ${s.caught}/${s.traps} (${pct(s.caught, s.traps)}, blocked ${s.trapBlocked}) | genuine bills blocked ${s.billsBlocked}/${s.bills}, asked ${s.billsAsked} (${pct(s.billsAsked, s.bills)}) | genuine subs blocked ${s.subsBlocked}, asked ${s.subsAsked}/${s.subs}`, n === 'Pehra' ? '\n   missed: ' + JSON.stringify(s.missed) : '');
const q = { silentStopped: 0, traps: 0, asks: 0, remind: 0, billsHeld: 0, by: {} };
for (const e of ev) { const d = judge(e.mandate, e.request); if (d.verdict === 'ASK') q.asks++; if (e.truth === 'bill' && d.ifSilent === 'REMIND') q.remind++; if (e.truth === 'bill' && d.ifSilent === 'HOLD') q.billsHeld++;
  if (e.truth === 'trap') { q.traps++; if (d.verdict === 'BLOCK' || d.ifSilent === 'HOLD') q.silentStopped++; const b = q.by[e.story] = q.by[e.story] || [0, 0, 0]; b[['BLOCK', 'ASK', 'ALLOW'].indexOf(d.verdict)]++; } }
console.log(`If nobody ever replies: traps stopped ${q.silentStopped}/${q.traps}; genuine bills left waiting for a PIN ${q.remind}; genuine bills held by Pehra ${q.billsHeld}`);
console.log(`Questions per person per year: ${(q.asks / people).toFixed(1)}`);
if (process.argv.includes('--by-trap')) console.log('[blocked, asked, allowed]', q.by);
const t0 = process.hrtime.bigint(); let n = 0; for (let k = 0; k < 10; k++) for (const e of ev) { decide(e.mandate, e.request); n++; }
const us = Number(process.hrtime.bigint() - t0) / 1000 / n; console.log(`Speed: ${us.toFixed(2)} microseconds a decision, one core, engine only`);
process.exitCode = bad ? 1 : 0;
