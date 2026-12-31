// node server.js           opens on http://localhost:4100, for this computer only
// node server.js --lan     also lets a phone on the same Wi-Fi open it, using the private link printed below
// Needs Node 22.5 or newer. Nothing to install. Data is saved in pehra.db.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
process.removeAllListeners('warning'); // Node calls its built-in SQLite experimental on every start
const { DatabaseSync } = require('node:sqlite'), { createBank } = require('./core/bank.js');

const FILES = { '/': 'web/index.html', '/style.css': 'web/style.css', '/engine.js': 'core/engine.js', '/terms.js': 'core/terms.js', '/bank.js': 'core/bank.js', '/simulator.js': 'tests/simulator.js', '/score.js': 'tests/score.js', '/host.js': 'web/host.js', '/ui.js': 'web/ui.js', '/phone.js': 'web/phone.js', '/desk.js': 'web/desk.js' };
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const LOOK = /^\/api\/v1\/(notices|charges)$/;

function start({ port = 4100, lan = false, file = path.join(__dirname, 'pehra.db'), quiet = false } = {}) {
  const db = new DatabaseSync(file);
  db.exec('CREATE TABLE IF NOT EXISTS bank (id INTEGER PRIMARY KEY CHECK (id = 1), state TEXT NOT NULL); CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, outcome TEXT NOT NULL)');
  const row = db.prepare('SELECT state FROM bank WHERE id = 1').get();
  const bank = createBank({ state: row ? JSON.parse(row.state) : null, hash: (pin, salt) => crypto.scryptSync(pin, salt, 32).toString('hex'), salt: () => crypto.randomBytes(16).toString('hex'), now: () => Date.now() });
  const keep = db.prepare('INSERT INTO bank (id, state) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET state = excluded.state'), audit = db.prepare('INSERT INTO audit (at, action, detail, outcome) VALUES (?, ?, ?, ?)');
  const key = lan ? crypto.randomBytes(12).toString('hex') : null, screens = new Set();

  function act(name, args) {
    const out = bank.call(name, args), { pin, ...safe } = args || {}; // a PIN is never written down
    db.exec('BEGIN');
    try { keep.run(JSON.stringify(bank.state())); audit.run(new Date().toISOString(), name, JSON.stringify(safe).slice(0, 2000), out.error || 'ok'); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    const data = 'data: ' + JSON.stringify(bank.view()) + '\n\n'; for (const s of screens) s.write(data);
    return out;
  }
  const local = a => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
  const server = http.createServer((req, res) => {
    const send = (code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'no-referrer' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
    const url = new URL(req.url, 'http://x'), here = local(req.socket.remoteAddress), hostName = (req.headers.host || '').replace(/:\d+$/, '');
    // Another website open in this browser must not be able to reach the bank.
    if (here && !['localhost', '127.0.0.1', '[::1]'].includes(hostName) && !(lan && addresses().includes(hostName))) return send(403, { error: 'Open this with localhost' });
    if (!here) {
      if (url.pathname === '/open' && key && url.searchParams.get('key') === key) { res.writeHead(302, { 'Set-Cookie': 'key=' + key + '; HttpOnly; SameSite=Strict; Path=/', Location: '/#phone' }); return res.end(); }
      if (!key || !(req.headers.cookie || '').split(/; */).includes('key=' + key)) return send(403, { error: 'Open the private link shown where the server was started' });
    }
    if (req.method === 'GET' && Object.hasOwn(FILES, url.pathname)) return send(200, fs.readFileSync(path.join(__dirname, FILES[url.pathname])), TYPES[path.extname(FILES[url.pathname])]);
    if (req.method === 'GET' && url.pathname === '/api/state') return send(200, bank.view());
    if (req.method === 'GET' && url.pathname === '/api/live') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' }); res.write('data: ' + JSON.stringify(bank.view()) + '\n\n');
      screens.add(res); req.on('close', () => screens.delete(res)); return;
    }
    const m = url.pathname.match(/^\/api\/do\/([a-z]+)$/), merchant = url.pathname.match(LOOK);
    if (req.method !== 'POST' || !(m || merchant)) return send(404, { error: 'Not found' });
    if (!/^application\/json/.test(req.headers['content-type'] || '')) return send(415, { error: 'Send JSON' });
    let body = '', over = false;
    req.on('data', c => { body += c; if (body.length > 10000 && !over) { over = true; send(413, { error: 'Too long' }); } });
    req.on('end', () => {
      if (over) return;
      let args; try { args = JSON.parse(body || '{}'); } catch (e) { return send(400, { error: 'That is not valid JSON' }); }
      if (!args || typeof args !== 'object' || Array.isArray(args)) return send(400, { error: 'Send a JSON object' });
      try {
        const out = act(m ? m[1] : merchant[1] === 'notices' ? 'notice' : 'charge', args);
        if (out.error) return send(422, out);
        send(m ? 200 : { PAID: 200, NOTED: 200, WAITING: 202, FAILED: 402, DECLINED: 403 }[out.result.status], m ? out : out.result);
      } catch (e) { console.error(e); send(500, { error: 'Something went wrong. Nothing was changed' }); }
    });
  });
  const beat = setInterval(() => { for (const s of screens) s.write(': still here\n\n'); }, 25000); beat.unref();
  const addresses = () => Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
  server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Port ' + port + ' is busy. Is Pehra already running?' : e.message); process.exitCode = 1; });
  server.listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
    if (quiet) return;
    console.log('Pehra is running. Open http://localhost:' + server.address().port);
    if (lan) for (const a of addresses()) console.log('On a phone on the same Wi-Fi: http://' + a + ':' + server.address().port + '/open?key=' + key);
  });
  server.on('close', () => { clearInterval(beat); db.close(); });
  return server;
}
module.exports = { start };
if (require.main === module) start({ lan: process.argv.includes('--lan'), port: Number(process.env.PORT) || 4100 });
