import { SAMPLE, previewCSV, buildICS } from './model.mjs';

const $ = id => document.getElementById(id);
const brief = (text, max) => text.length > max ? text.slice(0, max) + '…' : text;
let rows = null;
let revision = 0;
function resetReview(message = 'Preview dates to continue.') {
  revision++;
  rows = null;
  $('results').replaceChildren();
  $('counts').hidden = $('tableWrap').hidden = true;
  $('download').disabled = true;
  $('status').textContent = message;
  $('error').textContent = '';
}
function preview() {
  resetReview();
  try {
    rows = previewCSV($('csv').value, $('separator').value);
    const counts = { ready: 0, duplicate: 0, error: 0 };
    const body = document.createDocumentFragment();
    for (const row of rows) {
      counts[row.status]++;
      const tr = document.createElement('tr');
      for (const value of [row.line, brief(row.title, 120) || '—', brief(row.date, 14) || '—', row.problem || 'Ready']) {
        const td = document.createElement('td');
        td.textContent = value;
        tr.append(td);
      }
      body.append(tr);
    }
    $('results').replaceChildren(body);
    $('counts').replaceChildren(...Object.entries(counts).map(([outcome, count]) => {
      const pill = document.createElement('span');
      pill.className = 'pill ' + outcome;
      pill.textContent = count + ' ' + ({ready:'ready', duplicate:'duplicate', error:'invalid'})[outcome];
      return pill;
    }));
    $('tableWrap').hidden = $('counts').hidden = !rows.length;
    $('download').disabled = !counts.ready;
    $('status').textContent = rows.length ? `${counts.ready} of ${rows.length} event rows ready to export.` : 'The CSV has headers but no event rows.';
  } catch (error) {
    $('error').textContent = error.message;
  }
}
$('csv').addEventListener('input', () => resetReview('CSV changed. Preview the updated dates.'));
$('separator').addEventListener('change', () => resetReview('Separator changed. Preview the updated dates.'));
$('preview').addEventListener('click', preview);
$('sample').addEventListener('click', () => {
  $('file').value = '';
  $('separator').value = ',';
  $('csv').value = SAMPLE;
  preview();
});
$('file').addEventListener('change', async ({target}) => {
  const file = target.files[0];
  if (!file) return;
  target.value = '';
  resetReview('Reading file…');
  const current = revision;
  $('csv').value = '';
  try {
    if (file.size > 1_000_000) throw new Error('Choose a CSV smaller than 1 MB.');
    const contents = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    if (current !== revision) return;
    $('csv').value = contents;
    preview();
  } catch (error) {
    if (current !== revision) return;
    $('status').textContent = 'File could not be opened.';
    $('error').textContent = error instanceof TypeError ? 'Use a UTF-8 encoded CSV file.' : error.message;
  }
});
$('download').addEventListener('click', async () => {
  if (!rows) return;
  const current = revision;
  const existing = rows;
  $('download').disabled = true;
  try {
    const contents = await buildICS(existing, Number($('reminder').value));
    if (current !== revision) return;
    const url = URL.createObjectURL(new Blob([contents], { type: 'text/calendar;charset=utf-8' }));
    const anchor = Object.assign(document.createElement('a'), { href: url, download: 'calendar-events.ics' });
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    $('status').textContent = 'Calendar file prepared for download.';
  } catch (error) {
    if (current === revision) $('error').textContent = 'Could not create the file. Open this tool over HTTPS or localhost and try again.';
  } finally { if (current === revision) $('download').disabled = false; }
});
