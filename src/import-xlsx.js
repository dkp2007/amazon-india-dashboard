// Import Sheet1 of the workbook directly into data/orders.json (compact rows for the dashboard).
const fs = require('fs');
const XLSX = require('xlsx');

const SRC = 'data/Amazon_Sales_Data_India.xlsx';
const wb = XLSX.readFile(SRC, { cellDates: true });
const ws = wb.Sheets['Sheet1'] || wb.Sheets[wb.SheetNames[0]];
const table = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });

const header = table[0].map((h) => String(h).trim());
const col = (name) => {
  const i = header.indexOf(name);
  if (i < 0) throw new Error('Missing column: ' + name);
  return i;
};
const C = {
  date: col('Order_Date'), cat: col('Category'), prod: col('Product'), qty: col('Quantity'),
  price: col('Unit_Price_INR'), disc: col('Discount_Pct'), sales: col('Total_Sales_INR'),
  profit: col('Profit_INR'), pay: col('Payment_Method'), ful: col('Fulfillment'),
  status: col('Order_Status'), state: col('Ship_State'), id: col('Order_ID'),
};

const cats = [], prods = [], pays = [], fuls = [], states = [], stats = [];
const idx = (arr, v) => { let i = arr.indexOf(v); if (i < 0) { arr.push(v); i = arr.length - 1; } return i; };
const base = Date.UTC(2024, 0, 1);
const rows = [];
const ids = new Set();
let skipped = 0, dup = 0, nulls = 0;

const iso = (v) => {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).trim().slice(0, 10);
};

for (let r = 1; r < table.length; r++) {
  const row = table[r];
  if (!row || row.every((v) => v === null || v === '')) { skipped++; continue; }
  if (Object.values(C).some((i) => row[i] === null || row[i] === '')) { nulls++; continue; }
  const id = String(row[C.id]).trim();
  if (ids.has(id)) { dup++; continue; }
  ids.add(id);
  const date = iso(row[C.date]);
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) { skipped++; continue; }
  const day = Math.round((Date.UTC(y, m - 1, d) - base) / 86400000);
  const num = (v) => Math.round(Number(v) * 100) / 100;
  rows.push([
    day, idx(cats, String(row[C.cat]).trim()), idx(prods, String(row[C.prod]).trim()),
    Number(row[C.qty]), num(row[C.price]), Number(row[C.disc]),
    num(row[C.sales]), num(row[C.profit]),
    idx(pays, String(row[C.pay]).trim()), idx(fuls, String(row[C.ful]).trim()),
    idx(states, String(row[C.state]).trim()), idx(stats, String(row[C.status]).trim()),
  ]);
}

const meta = {
  categories: cats.map((name, i) => ({ i, name, products: prods.filter((_, pi) => rows.some((r) => r[2] === pi && r[1] === i)) })),
  products: prods, payments: pays, fulfillments: fuls, states, statuses: stats,
  base: '2024-01-01',
  sourceRows: rows.length,
  skippedLines: skipped,
  source: 'Amazon_Sales_Data_India.xlsx — Sheet1 (' + rows.length.toLocaleString('en-IN') + ' rows)',
};

fs.writeFileSync('data/orders.json', JSON.stringify({ meta, rows }));

// ---- reconciliation ----
const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
const tally = rows.length;
console.log('file', SRC, '| sheet rows', table.length - 1);
console.log('imported', tally, '| skipped', skipped, '| duplicates', dup, '| null rows', nulls);
console.log('sales ', sum(6).toFixed(2));
console.log('profit', sum(7).toFixed(2));
console.log('orders', tally, 'units', sum(3));
console.log('aov   ', (sum(6) / tally).toFixed(2), 'margin', (sum(7) / sum(6) * 100).toFixed(2) + '%');

const by = (k, names) => {
  const m = new Map();
  for (const r of rows) { const o = m.get(r[k]) || { s: 0, n: 0 }; o.s += r[6]; o.n++; m.set(r[k], o); }
  return [...m.entries()].map(([i, o]) => [names[i], o.n, +o.s.toFixed(2)]);
};
let ok = true;
for (const [label, arr] of [['category', by(1, cats)], ['payment', by(8, pays)], ['fulfillment', by(9, fuls)], ['state', by(10, states)], ['status', by(11, stats)]]) {
  const t = arr.reduce((a, x) => a + x[2], 0);
  const counts = arr.reduce((a, x) => a + x[1], 0);
  const match = Math.abs(t - sum(6)) < 1 && counts === tally;
  if (!match) ok = false;
  console.log(label.padEnd(12), match ? 'OK' : 'MISMATCH', t.toFixed(2), 'orders', counts);
}
const ret = rows.filter((r) => stats[r[11]] === 'Returned');
const can = rows.filter((r) => stats[r[11]] === 'Cancelled');
console.log('returned', ret.length, (ret.length / tally * 100).toFixed(2) + '%', 'lost', ret.reduce((a, r) => a + r[6], 0).toFixed(2));
console.log('cancelled', can.length, (can.length / tally * 100).toFixed(2) + '%', 'lost', can.reduce((a, r) => a + r[6], 0).toFixed(2));
console.log('lost total', (ret.reduce((a, r) => a + r[6], 0) + can.reduce((a, r) => a + r[6], 0)).toFixed(2));
console.log('months', new Set(rows.map((r) => new Date(base + r[0] * 86400000).toISOString().slice(0, 7))).size);
console.log('categories', cats.length, 'products', prods.length, 'payments', pays.length, 'fulfillments', fuls.length, 'states', states.length, 'statuses', stats.length);
console.log(ok ? 'ALL BREAKDOWNS RECONCILE' : 'CHECK BREAKDOWNS');
console.log('json KB', (fs.statSync('data/orders.json').size / 1024).toFixed(0));
