import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, formatJson, inspectCsv } from '../src/lib/tools.ts';

test('CSV supports BOM, CRLF, quotes, delimiters inside cells, and embedded newlines', () => {
  const result = inspectCsv(
    '\uFEFFkode,nama\r\n6308,"Hulu, Sungai Utara"\r\n6309,"Satu\nDua"\r\n6310,"Dia berkata ""ya"""\r\n',
  );
  assert.equal(result.count, 3);
  assert.deepEqual(result.preview, [
    ['6308', 'Hulu, Sungai Utara'],
    ['6309', 'Satu\nDua'],
    ['6310', 'Dia berkata "ya"'],
  ]);
});
test('CSV reports blanks, full-row duplicates, and mismatched record numbers', () => {
  const result = inspectCsv('id;nilai\n01;\n01;\n02;4;5', ';');
  assert.equal(result.emptyCells, 2);
  assert.equal(result.duplicates, 1);
  assert.deepEqual(result.mismatches, [4]);
  assert.equal(result.preview[0][0], '01');
});
test('CSV rejects incomplete or unexpected quotes and empty input', () => {
  for (const source of ['id\n"belum ditutup', 'id\n"sel"tambahan', 'id\na"b', ''])
    assert.throws(() => inspectCsv(source));
});
test('CSV retains trailing empty cells and handles header-only files', () => {
  assert.deepEqual(inspectCsv('a,b\n1,').preview, [['1', '']]);
  assert.equal(inspectCsv('a,b\n').count, 0);
  assert.deepEqual(inspectCsv('a\t b\n1\t2', '\t').preview, [['1', '2']]);
});
test('JSON formats valid input, accepts primitive values, and rejects invalid data', () => {
  assert.equal(formatJson('{"kode":"01"}'), '{\n  "kode": "01"\n}');
  assert.equal(formatJson('null'), 'null');
  assert.throws(() => formatJson('{"a":}'));
  assert.throws(() => formatJson(''));
  assert.throws(() => formatJson('{"id":9007199254740993}'));
  assert.throws(() => formatJson('1e400'));
});
test('Text cleaning normalizes whitespace while preserving paragraph breaks', () => {
  assert.equal(cleanText('  Satu\t dua \r\n\r\n\r\n Tiga\u00a0empat '), 'Satu dua\n\nTiga empat');
});
