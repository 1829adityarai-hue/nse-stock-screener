'use strict';
const el = id => document.getElementById(id);
let exchange = 'NSE';
let snapshot = window.reports.NSE;
el('exchange').onchange = event => { exchange = event.target.value; snapshot = window.reports[exchange]; showSession(); };
let matches = [];
const fields = [['price',1], ['change',2], ['maxChange',2], ['vol',3], ['turn',4], ['del',5]];
const format = new Intl.NumberFormat('en-IN', {maximumFractionDigits:2});
function render() {
  const search = el('symbol').value.trim().toUpperCase();
  const active = fields.filter(([id]) => el(id).value !== '');
  const sort = Number(el('sort').value);
  const col = Math.abs(sort);
  matches = (snapshot?.rows || []).filter(row => row[0].toUpperCase().includes(search) && active.every(([id,index]) => {
    const bound = el(id).valueAsNumber;
    return row[index] !== null && (id === 'maxChange' ? row[index] <= bound : row[index] >= bound);
  })).sort((a,b) => {
    if (a[col] === null || b[col] === null) return Number(a[col] === null) - Number(b[col] === null);
    return (sort < 0 ? a[col]-b[col] : b[col]-a[col]) || a[0].localeCompare(b[0]);
  });
  const fragment = document.createDocumentFragment();
  for (const row of matches) {
    const tr = document.createElement('tr');
    row.forEach((v,i) => {
      const td = tr.insertCell();
      td.textContent = i === 0 ? v : v === null ? '—' : format.format(v);
      if (i === 2) td.className = v > 0 ? 'up' : v < 0 ? 'down' : '';
    });
    fragment.append(tr);
  }
  el('body').replaceChildren(fragment);
  el('count').textContent = snapshot ? format.format(matches.length) + ' matches' : 'Results';
  el('empty').textContent = !snapshot ? 'Import the NSE Full Bhavcopy and Security Deliverable CSV to start screening.' : matches.length ? '' : 'No securities match these filters.';
  el('save').disabled = !matches.length;
}
function showSession() {
  el('status').textContent = snapshot ? 'Trading session · ' + snapshot.date + ' · ' + format.format(snapshot.rows.length) + ' ' + exchange + ' securities' : 'Waiting for the first market snapshot.';
  el('source').href = snapshot?.source || 'https://www.nseindia.com/all-reports';
  el('source').textContent = snapshot?.source ? 'Download source report ↗' : 'NSE reports ↗';
  render();
}
function csvLine(line) {
  const cells = [];
  let cell = '', quoted = false;
  for (let i=0; i<line.length; i++) {
    const ch = line[i];
    if (ch === '"' && quoted && line[i+1] === '"') { cell += '"'; i++; }
    else if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) { cells.push(cell.trim()); cell=''; }
    else cell += ch;
  }
  if (quoted) throw Error('Incomplete CSV field.');
  return [...cells,cell.trim()];
}
function importReport(text) {
  const lines = text.trim().split(/\r?\n/);
  const header = csvLine(lines.shift());
  const cols = 'SYMBOL SERIES DATE1 CLOSE_PRICE PREV_CLOSE TTL_TRD_QNTY TURNOVER_LACS DELIV_PER'.split(' ').map(k => header.indexOf(k));
  if (cols.includes(-1)) throw Error('Choose the NSE full bhavcopy with delivery columns.');
  const rows = [], seen = new Set();
  let date;
  for (const line of lines.filter(line => line.trim())) {
    const cells = csvLine(line);
    const [symbol,series,day,...metrics] = cols.map(i => cells[i]);
    if (series !== 'EQ') continue;
    if (!day || !symbol || (date && date !== day) || seen.has(symbol)) throw Error('Check the session date and duplicate symbols.');
    const [close,prev,vol,turn,delivery] = metrics.map(v => {
      if (v === '-' || v === '') return null;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0) throw Error('Invalid numeric field.');
      return n;
    });
    if ([close,vol,turn].includes(null)) throw Error('Missing price or activity.');
    rows.push([symbol,close,prev ? (close-prev)/prev*100 : null,vol,turn/100,delivery]);
    date = day; seen.add(symbol);
  }
  if (!rows.length) throw Error('No EQ securities found.');
  return {date,rows};
}
el('filters').oninput = render;
el('sort').onchange = render;
el('reset').onclick = () => { document.querySelectorAll('#filters input').forEach(input => input.value=''); render(); };
el('file').onchange = async event => {
  try {
    if (!event.target.files.length) return;
    const report = importReport(await event.target.files[0].text());
    window.reports.NSE = report;
    el('exchange').value = exchange = 'NSE';
    snapshot = report;
    showSession();
  } catch (error) { showSession(); el('status').textContent += ' Import failed. ' + error.message; }
  finally { event.target.value = ''; }
};
el('save').onclick = () => {
  const lines = ['Symbol,Close_INR,Change_pct,Volume_shares,Turnover_INR_crore,Delivery_pct'];
  for (const [symbol,...metrics] of matches) {
    const safe = (/^[=+@-]/.test(symbol) ? "'" : '') + symbol;
    lines.push(['"' + safe.replaceAll('"','""') + '"', ...metrics].join(','));
  }
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'text/csv'}));
  const link = document.createElement('a');
  link.href = url; link.download = exchange + '-screen-' + snapshot.date + '.csv'; link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
};
showSession();
