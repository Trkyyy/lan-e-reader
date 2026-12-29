import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBook, validateCatalog } from '../src/content-validation.js';
import { loadBook, loadCatalog } from '../src/library.js';
import { sentenceText } from '../src/core.js';

const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const catalog = JSON.parse(readFileSync(catalogUrl, 'utf8'));
const entry = catalog.books.find(book => book.id === 'dracula-zh-hans-a1');
const book = JSON.parse(readFileSync(new URL(entry.file, catalogUrl), 'utf8'));

test('all catalog entries and current books validate', () => {
  validateCatalog(catalog);
  for (const item of catalog.books) {
    const content = JSON.parse(readFileSync(new URL(item.file, catalogUrl), 'utf8'));
    assert.doesNotThrow(() => validateBook(content, item));
  }
});

test('active catalog contains the retained stories', () => {
  for (const id of ['dracula-zh-hans-a1', 'el-cadejo-zh-hans']) {
    assert.ok(catalog.books.some(item => item.id === id), id);
  }
});

test('both books end with their original ending sentences as aligned story lines', () => {
  const expected = {
    'dracula-zh-hans-a1': [
      ['line-050', 6, '黑暗终于离开了这个世界。', 'At last, darkness left the world.'],
      ['line-051', 6, '朋友们回到了平静的生活中。', 'The friends returned to their peaceful lives.']
    ],
    'el-cadejo-zh-hans': [
      ['ec04-s12', 4, '故事结束。', 'The story ends.'],
      ['ec04-s13', 4, '谢谢你读这个故事！', 'Thank you for reading this story!']
    ]
  };
  for (const id of Object.keys(expected)) {
    const item = catalog.books.find(entry => entry.id === id);
    assert.ok(item, id);
    const content = JSON.parse(readFileSync(new URL(item.file, catalogUrl), 'utf8'));
    assert.equal(content.endMessage, '');
    assert.equal(content.endTranslation, '');
    const endings = expected[item.id];
    assert.deepEqual(content.lines.slice(-2).map(line => [
      line.id, line.chapter, sentenceText(line.words), line.translation
    ]), endings);
    for (const [, , source] of endings) {
      assert.equal(content.lines.filter(line => sentenceText(line.words) === source).length, 1);
    }
    assert.doesNotThrow(() => validateBook(content, item));
  }
});

test('Irish remains a supported catalog and book language', () => {
  const irishEntry = {
    id: 'irish-fixture',
    version: '1.0.0',
    file: 'books/irish-fixture/v1.0.0.json',
    language: 'ga',
    languageLabel: 'Irish',
    title: 'Tástáil',
    englishTitle: 'Test story'
  };
  const irishBook = {
    schemaVersion: 1,
    version: irishEntry.version,
    id: irishEntry.id,
    language: irishEntry.language,
    languageLabel: irishEntry.languageLabel,
    hasPinyin: false,
    title: irishEntry.title,
    englishTitle: irishEntry.englishTitle,
    description: 'An Irish validation fixture.',
    endMessage: 'Críoch.',
    endTranslation: 'The end.',
    provenance: { source: 'Test fixture.', review: 'No linguistic review is claimed.' },
    lines: [{
      id: 'garden',
      translation: 'A dog is in the garden.',
      words: [
        { text: 'Tá', meaning: 'there is' },
        { text: 'madra', prefix: ' ', meaning: 'dog' },
        { text: 'sa', prefix: ' ', meaning: 'in the' },
        { text: 'ghairdín', prefix: ' ', meaning: 'garden' },
        { text: '.' }
      ]
    }]
  };
  assert.doesNotThrow(() => validateCatalog({ schemaVersion: 1, books: [...catalog.books, irishEntry] }));
  assert.doesNotThrow(() => validateBook(irishBook, irishEntry));
});

test('catalog rejects duplicate IDs and paths outside the versioned library', () => {
  assert.throws(() => validateCatalog({ schemaVersion: 1, books: [entry, entry] }), /Duplicate book id/);
  assert.throws(() => validateCatalog({ schemaVersion: 1, books: [{ ...entry, file: '../other.json' }] }), /invalid book path/);
  assert.throws(() => validateCatalog({ schemaVersion: 2, books: [entry] }), /schemaVersion 1/);
});

test('book validation rejects missing annotations, provenance, references and mismatched versions', () => {
  const invalid = structuredClone(book);
  invalid.lines[0].words[0].pinyin = '';
  assert.throws(() => validateBook(invalid, entry), /contextual pinyin/);
  invalid.lines[0].words[0].pinyin = book.lines[0].words[0].pinyin;
  const firstCharacter = [...invalid.lines.flatMap(line => line.words).find(word => word.meaning).text][0];
  delete invalid.characters[firstCharacter];
  assert.throws(() => validateBook(invalid, entry), /missing character details/);
  invalid.characters = structuredClone(book.characters);
  invalid.provenance.source = '';
  assert.throws(() => validateBook(invalid, entry), /provenance.source/);
  invalid.provenance.source = book.provenance.source;
  invalid.provenance.review = '';
  assert.throws(() => validateBook(invalid, entry), /provenance.review/);
  invalid.provenance.review = book.provenance.review;
  const sentenceLine = invalid.lines.find(line => line.type !== 'heading');
  sentenceLine.sentenceLineIds = [sentenceLine.id, 'missing'];
  assert.throws(() => validateBook(invalid, entry), /missing or unordered/);
  sentenceLine.sentenceLineIds = undefined;
  invalid.version = '2.0.0';
  assert.throws(() => validateBook(invalid, entry), /version does not match/);
});

test('saved-position aliases target current lines without suppressing repeated dialogue', () => {
  const repeated = structuredClone(book);
  repeated.lines.push({ ...structuredClone(repeated.lines[1]), id: 'repeated-dialogue' });
  repeated.lineIdAliases = { 'retired-line': repeated.lines[1].id };
  assert.doesNotThrow(() => validateBook(repeated, entry));
  repeated.lineIdAliases = { 'retired-line': 'missing-line' };
  assert.throws(() => validateBook(repeated, entry), /Invalid replacement line id/);
  repeated.lineIdAliases = { [repeated.lines[1].id]: 'repeated-dialogue' };
  assert.throws(() => validateBook(repeated, entry), /Invalid previous line id/);
  repeated.lineIdAliases = [];
  assert.throws(() => validateBook(repeated, entry), /lineIdAliases must be an object/);
});

test('ending fields accept empty text but reject non-string values', () => {
  const invalid = structuredClone(book);
  assert.doesNotThrow(() => validateBook(invalid, entry));
  invalid.endMessage = null;
  assert.throws(() => validateBook(invalid, entry), /endMessage must be text/);
  invalid.endMessage = '';
  invalid.endTranslation = 42;
  assert.throws(() => validateBook(invalid, entry), /endTranslation must be text/);
});

test('library requests the catalog and only the selected book under a subpath', async () => {
  const root = new URL('https://example.test/lan-e-reader/content/catalog.v1.json');
  const requests = [];
  const fetcher = async (url, options) => {
    requests.push({ url: String(url), cache: options.cache });
    return { ok: true, json: async () => requests.length === 1 ? catalog : book };
  };
  const loaded = await loadCatalog(root, fetcher);
  const selected = loaded.books.find(item => item.id === entry.id);
  await loadBook(root, selected, fetcher);
  assert.deepEqual(requests, [
    { url: root.href, cache: 'no-cache' },
    { url: new URL(selected.file, root).href, cache: 'no-cache' }
  ]);
});

test('library surfaces network, JSON and content errors instead of falling back', async () => {
  const root = new URL('https://example.test/content/catalog.v1.json');
  await assert.rejects(loadCatalog(root, async () => ({ ok: false, status: 404 })), /Catalog.*HTTP 404/);
  await assert.rejects(loadCatalog(root, async () => ({ ok: true, json: async () => { throw new Error('bad JSON'); } })), /Invalid JSON/);
  await assert.rejects(loadBook(root, entry, async () => ({ ok: true, json: async () => ({ ...book, version: '2.0.0' }) })), /Book.*version does not match/);
  let called = false;
  await assert.rejects(loadBook(root, { ...entry, file: 'https://example.test/other.json' }, async () => { called = true; }), /invalid book path/);
  assert.equal(called, false);
});
