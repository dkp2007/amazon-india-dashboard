// Build the self-contained dashboard: inline Chart.js, the logo and the data into the template.
const fs = require('fs');
const os = require('os');
const path = require('path');

const tpl = fs.readFileSync('src/template.html', 'utf8');
const chartjs = fs.readFileSync(path.join(os.tmpdir(), 'dashbuild', 'chart.umd.js'), 'utf8');
const data = fs.readFileSync('data/orders.json', 'utf8');
const logo = 'data:image/png;base64,' + fs.readFileSync('src/logo.png').toString('base64');

const out = tpl
  .replace('__CHARTJS__', () => chartjs)
  .replace('__LOGO__', () => logo)
  .replace('__DATA__', () => data);
fs.writeFileSync('amazon-india-dashboard.html', out);
console.log('built amazon-india-dashboard.html', (Buffer.byteLength(out) / 1024).toFixed(0) + ' KB');
