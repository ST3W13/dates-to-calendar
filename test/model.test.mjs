import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCSV, previewCSV, validDate, buildICS, foldLine, SAMPLE } from '../model.mjs';

test('CSV supports separators, BOM, quoted commas and newlines', () => {
  const csv = '\ufefftitle;description;date\r\n"Team ""A""";"Hello, world\r\nnext line";2028-02-29\r\n\r\nSecond;;2027-01-30';
  assert.deepEqual(parseCSV(csv, ';').map(row => row.line), [1,2,5]);
  assert.deepEqual(previewCSV(csv, ';')[0], {line:2,title:'Team "A"',date:'2028-02-29',description:'Hello, world\nnext line',status:'ready'});
});
test('rejects invalid CSV and incomplete headers', () => {
  assert.throws(() => parseCSV('title,date\n"open'), /Unclosed/);
  assert.throws(() => parseCSV('title,date\n"x"bad'), /Invalid/);
  assert.throws(() => parseCSV('x'.repeat(1_000_001)), /too large/);
  assert.throws(() => previewCSV('event,date\na,2027-03-03'), /headers/);
  assert.throws(() => previewCSV('title,date,title\na,2027-03-03,b'), /headers/);
  assert.throws(() => previewCSV('title,date\n' + 'a,2027-03-03\n'.repeat(1001)), /1,000/);
});
test('dates are strict calendar dates', () => {
  for (const date of ['2027-02-29','2027-04-31','2027-1-02','08/01/2027','0000-01-01','2027-01-01T10:00']) assert.equal(validDate(date), false);
  assert.equal(validDate('2028-02-29'), true);
});
test('preview distinguishes invalid, duplicate, and ready rows', () => {
  assert.deepEqual(previewCSV(SAMPLE).map(row => row.status), ['ready','ready','ready','ready','duplicate','error']);
  const rows = previewCSV('title,date,description\n,2027-03-04,a\nx,2027-03-04\na,2027-03-04,b\na,2027-03-04,c\na,2027-03-04,b\nx\x07,2027-03-04,\n');
  assert.deepEqual(rows.map(row => row.status), ['error','error','ready','ready','duplicate','error']);
});
test('calendar uses CRLF, date-only events, escaping, repeatable UIDs and relative display alarm', async () => {
  const rows = previewCSV('title,date,description\n"Blue, green; red",2027-04-05,"one\\two\nEND:VEVENT"\n"Blue, green; red",2027-04-05,"one\\two\nEND:VEVENT"');
  const output = await buildICS(rows, 7, new Date('2027-01-01T12:00:00Z'));
  const unfolded = output.replace(/\r\n /g, '');
  assert.equal((unfolded.match(/^BEGIN:VEVENT$/gm) || []).length, 1);
  assert.match(unfolded, /DTSTAMP:20270101T120000Z\r\nDTSTART;VALUE=DATE:20270405/);
  assert.ok(unfolded.includes('SUMMARY:Blue\\, green\\; red'));
  assert.ok(unfolded.includes('DESCRIPTION:one\\\\two\\nEND:VEVENT\r\n'));
  assert.ok(unfolded.includes('TRIGGER:-P7D\r\nACTION:DISPLAY'));
  assert.equal(unfolded.match(/UID:([^\r]+)/)[1], (await buildICS(rows)).replace(/\r\n /g, '').match(/UID:([^\r]+)/)[1]);
});
test('long UTF-8 lines fold safely to RFC 5545 byte limit', () => {
  const original = 'DESCRIPTION:' + '🎉perché '.repeat(50);
  const folded = foldLine(original);
  for (const line of folded.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.equal(folded.replace(/\r\n /g, ''), original);
});
