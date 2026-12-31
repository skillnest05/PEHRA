// node build.js [file]   Joins the app into pehra-prototype.html, one file that opens in any browser with nothing to install.
const fs = require('fs'), path = require('path'), at = f => path.join(__dirname, f), read = f => fs.readFileSync(at(f), 'utf8');
const from = f => ({ 'engine.js': 'core/', 'terms.js': 'core/', 'bank.js': 'core/', 'simulator.js': 'tests/', 'score.js': 'tests/' }[f] || 'web/') + f;
const page = read('web/index.html').replace('<link rel="stylesheet" href="/style.css">', () => '<style>\n' + read('web/style.css') + '</style>\n<script>window.PEHRA_ONE_FILE = true;</script>').replace(/<script src="\/([\w.]+)"><\/script>/g, (_, f) => '<script>\n' + read(from(f)) + '</script>');
if (/(src|href)="\//.test(page)) throw new Error('A file was left out of the page');
const out = at(process.argv[2] || 'pehra-prototype.html');
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, page);
