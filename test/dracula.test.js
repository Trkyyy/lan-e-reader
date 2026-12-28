import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sentenceText } from '../src/core.js';
import { validateBook } from '../src/content-validation.js';

const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const catalog = JSON.parse(readFileSync(catalogUrl, 'utf8'));
const entry = catalog.books.find(book => book.id === 'dracula-zh-hans-a1');
const book = JSON.parse(readFileSync(new URL(entry.file, catalogUrl), 'utf8'));
const sourceRecordHash = '566453eaebd09e986725d9204b5cd3fc8f5f44f57f3527408266e9fafcca1372';
const wordAnnotationHash = '9f8f6ca5a640da80168bbeb73455ba8820abd17122cde5f4c13da7d0f1834263';

function hash(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

test('Dracula preserves all source text, translations, IDs, chapters, and line order', () => {
  assert.equal(book.lines.length, 51);
  assert.equal(book.lines.filter(line => line.type === 'heading').length, 6);
  assert.equal(book.lines.filter(line => line.type !== 'heading').length, 45);
  const records = book.lines
    .slice(0, 49)
    .map(line => `${line.id}\0${line.chapter}\0${sentenceText(line.words)}\0${line.translation}\n`)
    .join('');
  assert.equal(hash(records), sourceRecordHash);
});

test('Dracula retains every source word, meaning, and Pinyin annotation', () => {
  const records = book.lines
    .slice(0, 49)
    .filter(line => line.type !== 'heading')
    .map(line => `${line.id}\0${line.chapter}\0${line.words
      .filter(word => word.meaning)
      .map(word => `${word.text}\0${word.pinyin}\0${word.meaning}`)
      .join('\u0001')}\n`)
    .join('');
  assert.equal(hash(records), wordAnnotationHash);
});

test('Dracula matches the reader schema with unreviewed centralized character notes', () => {
  assert.equal(entry.id, book.id);
  assert.equal(entry.version, '1.0.0');
  assert.equal(entry.title, book.title);
  assert.equal(entry.englishTitle, book.englishTitle);
  assert.equal(book.reviewStatus, 'unreviewed-draft');
  assert.equal(book.levelLabel, 'A1 TARGET — LEVEL NOT VALIDATED');
  assert.equal(book.hasPinyin, true);
  assert.equal(book.characterProfiles.length, 8);
  assert.equal(book.characterProfiles[0].id, 'char-001');
  assert.equal(book.characterProfiles[7].id, 'char-008');
  assert.match(book.provenance.review, /unreviewed drafts/);
  assert.match(book.provenance.review, /has not been validated/);
  assert.doesNotThrow(() => validateBook(book, entry));

  for (const line of book.lines) {
    assert.ok(line.words.length > 0, line.id);
    if (line.type === 'heading') assert.ok(line.translation.startsWith('Chapter '), line.id);
    else assert.equal(line.type, undefined, line.id);
    for (const word of line.words) {
      if (word.meaning) {
        assert.ok(word.pinyin, `${line.id}: ${word.text}`);
        assert.equal(word.hanziNotes, undefined);
        for (const character of word.text) assert.ok(book.characters[character], `${line.id}: ${character}`);
      } else {
        assert.match(word.text, /^[\p{P}\p{S}]+$/u);
        assert.equal(word.pinyin, undefined);
      }
    }
  }
});
