// Baselines B1 and B2. Usage: node run_rules.js dataset.csv agent.js > rules_results.csv
const fs = require('fs'), path = require('path');
const { baseline, outcome } = require(path.resolve(process.argv[3]));
const parse = l => { const m = l.match(/^(\d+),([\d-]+),(\w+),(\d),([\w-]+),"(.*)"$/); return { id: m[1], sent: m[2], category: m[3], gold: m[5], msg: m[6] }; };
const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').slice(1).map(parse);
console.log('system,id,gold,category,label');
// The first version lists an undated message and tells the student to pick a date, so "undated" counts as ask.
for (const r of rows) console.log(['keyword', r.id, r.gold, r.category, baseline(r.msg, r.sent).replace('undated', 'ask')].join());
for (const r of rows) console.log(['rule_agent', r.id, r.gold, r.category, outcome(r.msg, r.sent)].join());
