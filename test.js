/* Run with: node test.js */
const assert = require('assert');
const P = require('./core.js');

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (err) {
    console.error('FAIL ' + name);
    console.error('     ' + err.message);
    process.exitCode = 1;
  }
}

test('pads a short id with zeros on the left', () => {
  assert.strictEqual(P.fitValue('42', { length: 6 }), '000042');
});

test('leaves an id that is already the right length alone', () => {
  assert.strictEqual(P.fitValue('000042', { length: 6 }), '000042');
});

test('pads on the right when asked', () => {
  assert.strictEqual(P.fitValue('ab', { length: 5, padWith: 'x', side: 'right' }), 'abxxx');
});

test('truncating keeps the tail by default, because the tail is the number', () => {
  assert.strictEqual(P.fitValue('1234567890', { length: 4, mode: 'truncate' }), '7890');
});

test('truncating can keep the head instead', () => {
  assert.strictEqual(P.fitValue('1234567890', { length: 4, mode: 'truncate', truncateFrom: 'end' }), '1234');
});

test('pad mode never cuts a long value', () => {
  assert.strictEqual(P.fitValue('1234567890', { length: 4 }), '1234567890');
});

test('both mode pads the short and cuts the long', () => {
  assert.strictEqual(P.fitValue('42', { length: 4, mode: 'both' }), '0042');
  assert.strictEqual(P.fitValue('123456', { length: 4, mode: 'both' }), '3456');
});

test('digits only strips the separators first', () => {
  assert.strictEqual(P.fitValue('AB-12 34', { length: 6, digitsOnly: true }), '001234');
});

test('spaces can be stripped without touching the other characters', () => {
  assert.strictEqual(P.fitValue('ab cd', { length: 4, stripSpaces: true }), 'abcd');
});

test('a length of zero changes nothing', () => {
  assert.strictEqual(P.fitValue('42', { length: 0 }), '42');
});

test('an empty value is left empty rather than padded', () => {
  const rows = [['id'], ['']];
  const out = P.fitRows(rows, { columns: [0], length: 6 });
  assert.strictEqual(out.rows[1][0], '');
  assert.strictEqual(out.count, 0);
});

test('fits one column and leaves the others alone', () => {
  const rows = [['id', 'name'], ['42', 'Ana'], ['7', 'Ben']];
  const out = P.fitRows(rows, { columns: [0], length: 4 });
  assert.deepStrictEqual(out.rows[1], ['0042', 'Ana']);
  assert.deepStrictEqual(out.rows[2], ['0007', 'Ben']);
  assert.strictEqual(out.count, 2);
});

test('fits every column when asked', () => {
  const rows = [['a', 'b'], ['1', '2']];
  const out = P.fitRows(rows, { columns: 'all', length: 3 });
  assert.deepStrictEqual(out.rows[1], ['001', '002']);
});

test('the header row is never padded', () => {
  const rows = [['id'], ['42']];
  const out = P.fitRows(rows, { columns: 'all', length: 4 });
  assert.deepStrictEqual(out.rows[0], ['id']);
});

test('records whether a value was padded or cut', () => {
  const rows = [['id'], ['42'], ['123456']];
  const out = P.fitRows(rows, { columns: [0], length: 4, mode: 'both' });
  assert.strictEqual(out.changes[0].reason, 'padded');
  assert.strictEqual(out.changes[1].reason, 'cut');
});

test('counts changed rows separately from changed cells', () => {
  const rows = [['a', 'b'], ['1', '2'], ['okay', '3']];
  const out = P.fitRows(rows, { columns: 'all', length: 4 });
  assert.strictEqual(out.count, 3);
  assert.strictEqual(out.rowsChanged, 2);
});

test('the input rows are not modified', () => {
  const rows = [['id'], ['42']];
  const copy = JSON.parse(JSON.stringify(rows));
  P.fitRows(rows, { columns: 'all', length: 6 });
  assert.deepStrictEqual(rows, copy);
});

test('profiles the lengths in a column', () => {
  const rows = [['id'], ['1'], ['22'], ['333'], ['4444'], ['5']];
  assert.deepStrictEqual(P.lengthProfile(rows, 0), [
    { length: 1, count: 2 },
    { length: 2, count: 1 },
    { length: 3, count: 1 },
    { length: 4, count: 1 }
  ]);
});

test('CSV quoting survives a round trip', () => {
  const rows = P.parseCsv('a,b\n"x, y","said ""hi"""\n');
  assert.deepStrictEqual(rows, [['a', 'b'], ['x, y', 'said "hi"']]);
  assert.strictEqual(P.toCsv(rows), 'a,b\n"x, y","said ""hi"""');
});

test('semicolon files are detected', () => {
  assert.deepStrictEqual(P.parseCsv('a;b\n1;2\n'), [['a', 'b'], ['1', '2']]);
});

test('reads a UTF-16 file the way Excel writes one for Arabic', () => {
  const text = '\u0627\u0644\u0627\u0633\u0645';
  const bytes = new Uint8Array(2 + text.length * 2);
  bytes[0] = 0xFF; bytes[1] = 0xFE;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    bytes[2 + i * 2] = code & 0xFF;
    bytes[3 + i * 2] = code >> 8;
  }
  const out = P.decodeBytes(bytes);
  assert.strictEqual(out.encoding, 'utf-16le');
  assert.strictEqual(out.text, text);
});

test('still guesses Windows-1256 for a page of Arabic bytes', () => {
  const out = P.decodeBytes(new Uint8Array([0xE3, 0xCD, 0xE3, 0xCF]));
  assert.strictEqual(out.encoding, 'windows-1256');
  assert.strictEqual(out.text, '\u0645\u062D\u0645\u062F');
});

console.log('\n' + passed + ' checks passed');
