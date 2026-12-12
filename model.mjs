const encoder = new TextEncoder();
const blank = record => record.values.every(value => !value.trim());
export const SAMPLE = `title,date,description
Volunteer orientation,2027-01-18,Bring your welcome pack
2027 planning review,2027-01-25,"Budget, room and volunteers"
First aid kit check,2027-02-01,
Duplicate demo,2027-02-08,Saturday event
Duplicate demo,2027-02-08,Saturday event
Ambiguous date example,08/02/2027,Use YYYY-MM-DD instead`;

export function parseCSV(raw, separator = ',') {
  if (![';', ','].includes(separator)) throw new Error('Unsupported separator.');
  const input = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (input.length > 1_000_000) throw new Error('Input is too large (maximum 1 million characters).');
  const records = [];
  let row = [], value = '', line = 1, start = 1, state = 'start';
  const commit = () => { row.push(value); value = ''; state = 'start'; };
  const emit = () => {
    commit();
    const record = { line: start, values: row };
    if (!blank(record)) records.push(record);
    if (records.length > 1001) throw new Error('This tool supports at most 1,000 data records.');
    row = [];
  };
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (state === 'quoted') {
      if (ch === '"' && input[i + 1] === '"') { value += '"'; i++; }
      else if (ch === '"') state = 'closed';
      else { value += ch; if (ch === '\n') line++; }
    } else if (ch === separator) commit();
    else if (ch === '\n') { emit(); start = ++line; }
    else if (ch === '"' && state === 'start') state = 'quoted';
    else if (ch === '"' || state === 'closed') throw new Error(`Invalid CSV quoting on line ${line}.`);
    else { value += ch; state = 'bare'; }
  }
  if (state === 'quoted') throw new Error(`Unclosed quoted field starting on line ${start}.`);
  if (value || row.length || state !== 'start') emit();
  return records;
}

export function validDate(iso) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(iso) || iso.startsWith('0000')) return false;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === iso;
}

export function previewCSV(raw, separator = ',') {
  const [header, ...records] = parseCSV(raw, separator);
  if (!header) throw new Error('Paste a CSV with title and date columns first.');
  const headers = header.values.map(value => value.trim().toLowerCase());
  if (!headers.includes('title') || !headers.includes('date') || new Set(headers).size !== headers.length) {
    throw new Error('Use unique column headers including title and date. The description column is optional.');
  }
  const seen = new Set();
  return records.map(({line, values}) => {
    const title = values[headers.indexOf('title')]?.trim() || '';
    const date = values[headers.indexOf('date')]?.trim() || '';
    const description = values[headers.indexOf('description')]?.trim() || '';
    const content = { line, title, date, description };
    const key = JSON.stringify([title, date, description]);
    let problem = '';
    if (values.length !== headers.length) problem = 'Wrong number of columns';
    else if (!title) problem = 'Missing title';
    else if (title.length > 250 || description.length > 4000) problem = 'Title or description too long';
    else if (/[\u0000-\u0008\u000a-\u001f\u007f]/.test(title) || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(description)) problem = 'Unsupported control character';
    else if (!validDate(date)) problem = 'Date must be a real YYYY-MM-DD date';
    if (problem) return { ...content, status: 'error', problem };
    if (seen.has(key)) return { ...content, status: 'duplicate', problem: 'Identical event already listed' };
    seen.add(key);
    return { ...content, status: 'ready' };
  });
}
export function escapeText(value) {
  return String(value).replace(/[\\,;]|\r\n?|\n/g, ch => ch === '\n' || ch.startsWith('\r') ? '\\n' : '\\' + ch);
}

export function foldLine(input) {
  let result = '', bytes = 0;
  for (const char of input) {
    const size = encoder.encode(char).length;
    if (bytes + size > 75) { result += '\r\n '; bytes = 1; }
    result += char;
    bytes += size;
  }
  return result;
}

export async function buildICS(preview, reminder = 0, now = new Date()) {
  if (!Number.isInteger(reminder) || reminder < 0 || reminder > 30) throw new Error('Invalid reminder.');
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Dates to Calendar//EN','CALSCALE:GREGORIAN'];
  for (const row of preview.filter(item => item.status === 'ready')) {
    const identity = encoder.encode(JSON.stringify([row.title, row.date, row.description]));
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', identity));
    const uid = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('') + '@dates-to-calendar';
    lines.push('BEGIN:VEVENT', 'UID:' + uid, 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + row.date.replaceAll('-', ''), 'SUMMARY:' + escapeText(row.title));
    if (row.description) lines.push('DESCRIPTION:' + escapeText(row.description));
    if (reminder) lines.push('BEGIN:VALARM', 'TRIGGER:-P' + reminder + 'D', 'ACTION:DISPLAY', 'DESCRIPTION:' + escapeText(row.title), 'END:VALARM');
    lines.push('END:VEVENT');
  }
  return lines.concat('END:VCALENDAR').map(foldLine).join('\r\n') + '\r\n';
}
