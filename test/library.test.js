import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateBook, validateCatalog } from '../src/content-validation.js';
import { loadBook, loadCatalog } from '../src/library.js';

const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const catalog = JSON.parse(readFileSync(catalogUrl, 'utf8'));
const entry = catalog.books[0];
const book = JSON.parse(readFileSync(new URL(entry.file, catalogUrl), 'utf8'));

test('all catalog entries and current books validate', () => {
  validateCatalog(catalog);
  for (const item of catalog.books) {
    const content = JSON.parse(readFileSync(new URL(item.file, catalogUrl), 'utf8'));
    assert.doesNotThrow(() => validateBook(content, item));
  }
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
  delete invalid.characters['猫'];
  assert.throws(() => validateBook(invalid, entry), /missing character details/);
  invalid.characters = structuredClone(book.characters);
  invalid.provenance.source = '';
  assert.throws(() => validateBook(invalid, entry), /provenance.source/);
  invalid.provenance.source = book.provenance.source;
  invalid.provenance.review = '';
  assert.throws(() => validateBook(invalid, entry), /provenance.review/);
  invalid.provenance.review = book.provenance.review;
  invalid.lines.find(line => line.id === 'cannot').sentenceLineIds = ['cannot', 'missing'];
  assert.throws(() => validateBook(invalid, entry), /missing or unordered/);
  invalid.lines.find(line => line.id === 'cannot').sentenceLineIds = ['cannot', 'listen'];
  invalid.version = '2.0.0';
  assert.throws(() => validateBook(invalid, entry), /version does not match/);
});

test('library requests the catalog and only the selected book under a subpath', async () => {
  const root = new URL('https://example.test/lan-e-reader/content/catalog.v1.json');
  const requests = [];
  const fetcher = async url => {
    requests.push(String(url));
    return { ok: true, json: async () => requests.length === 1 ? catalog : book };
  };
  const loaded = await loadCatalog(root, fetcher);
  await loadBook(root, loaded.books[0], fetcher);
  assert.deepEqual(requests, [
    root.href,
    'https://example.test/lan-e-reader/content/books/little-cat-and-sun/v1.0.0.json'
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
