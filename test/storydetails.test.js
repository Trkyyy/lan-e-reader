import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { formatStory } from '../src/story-export.js';
import { initStoryDetails } from '../src/storydetails.js';
import { loadBook, loadCatalog } from '../src/library.js';

const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const catalog = JSON.parse(await readFile(catalogUrl, 'utf8'));
const entry = catalog.books[0];
const book = JSON.parse(await readFile(new URL(entry.file, catalogUrl), 'utf8'));

function documentFixture() {
  class Element {
    constructor() {
      this.value = '';
      this.textContent = '';
      this.hidden = false;
      this.disabled = false;
      this.listeners = {};
      this.children = [];
    }
    addEventListener(name, callback) { this.listeners[name] = callback; }
    replaceChildren(...children) { this.children = children; }
    emit(name) { return this.listeners[name](); }
  }
  const elements = Object.fromEntries(
    ['story', 'format', 'output', 'copy', 'status', 'error', 'retry', 'review-notice']
      .map(id => [id, new Element()])
  );
  elements.format.value = 'target';
  return {
    elements,
    getElementById: id => elements[id],
    createElement: () => new Element()
  };
}

function fetchFixture({ catalogData = catalog, bookData = book, status = 200 } = {}) {
  return async url => ({
    ok: status === 200,
    status,
    json: async () => String(url).includes('catalog.v1.json') ? catalogData : bookData
  });
}

test('exports headings, punctuation, and word prefixes in each requested language', () => {
  const fixture = {
    lines: [
      { type: 'heading', words: [{ text: 'Caibidil' }, { prefix: ' ', text: 'aon' }], translation: 'Chapter one' },
      { words: [{ text: 'Tá' }, { prefix: ' ', text: 'madra' }, { text: '.' }], translation: 'There is a dog.' },
      { words: [{ text: '好' }, { text: '！' }], translation: 'Good!' }
    ]
  };
  assert.equal(formatStory(fixture, 'target'), 'Caibidil aon\nTá madra.\n好！');
  assert.equal(formatStory(fixture, 'english'), 'Chapter one\nThere is a dog.\nGood!');
  assert.equal(formatStory(fixture, 'both'), 'Caibidil aon\nChapter one\n\nTá madra.\nThere is a dog.\n\n好！\nGood!');
  assert.throws(() => formatStory(fixture, 'other'), /valid export format/);
});

test('page selects a catalog story, changes output mode and copies the full text', async () => {
  const document = documentFixture();
  const written = [];
  const page = initStoryDetails({
    document, catalogUrl, fetcher: fetchFixture(),
    clipboard: { writeText: async value => written.push(value) }
  });
  await page.ready;
  assert.equal(document.elements.story.children.length, catalog.books.length + 1);
  assert.equal(document.elements.story.disabled, false);
  document.elements.story.value = entry.id;
  await document.elements.story.emit('change');
  assert.equal(document.elements.output.value, formatStory(book, 'target'));
  assert.equal(document.elements.copy.disabled, false);
  assert.equal(document.elements['review-notice'].hidden, false);
  document.elements.format.value = 'both';
  document.elements.format.emit('change');
  assert.equal(document.elements.output.value, formatStory(book, 'both'));
  await document.elements.copy.emit('click');
  assert.deepEqual(written, [formatStory(book, 'both')]);
  assert.match(document.elements.status.textContent, /Copied/);
});

test('catalog and book failures remain visible and can be retried', async () => {
  const document = documentFixture();
  let fetcher = fetchFixture({ status: 503 });
  const page = initStoryDetails({ document, catalogUrl, fetcher: (...args) => fetcher(...args) });
  await page.ready;
  assert.match(document.elements.error.textContent, /Catalog.*503/);
  assert.equal(document.elements.retry.hidden, false);
  fetcher = fetchFixture({ catalogData: { schemaVersion: 2, books: [] } });
  await page.reloadCatalog();
  assert.match(document.elements.error.textContent, /Catalog.*schemaVersion/);
  fetcher = fetchFixture();
  await page.reloadCatalog();
  document.elements.story.value = entry.id;
  fetcher = fetchFixture({ status: 404 });
  await page.loadSelection();
  assert.match(document.elements.error.textContent, /Book.*404/);
  assert.equal(document.elements.output.value, '');
  assert.equal(document.elements.copy.disabled, true);
  fetcher = fetchFixture({ bookData: { ...book, version: '2.0.0' } });
  await page.loadSelection();
  assert.match(document.elements.error.textContent, /Book.*version/);
  fetcher = fetchFixture();
  await page.loadSelection();
  assert.equal(document.elements.error.hidden, true);
  assert.equal(document.elements.output.value, formatStory(book, 'target'));
});

test('clipboard failure leaves the text available for manual copying', async () => {
  const document = documentFixture();
  const page = initStoryDetails({
    document, catalogUrl, fetcher: fetchFixture(),
    clipboard: { writeText: async () => { throw new Error('Permission denied.'); } }
  });
  await page.ready;
  document.elements.story.value = entry.id;
  await page.loadSelection();
  await page.copyOutput();
  assert.match(document.elements.error.textContent, /Permission denied.*copy the text manually/i);
  assert.equal(document.elements.output.value, formatStory(book, 'target'));
  assert.equal(document.elements.copy.disabled, false);
});

test('a late clipboard result does not report success for a changed export', async () => {
  const document = documentFixture();
  let finishCopy;
  const page = initStoryDetails({
    document, catalogUrl, fetcher: fetchFixture(),
    clipboard: { writeText: () => new Promise(resolve => { finishCopy = resolve; }) }
  });
  await page.ready;
  document.elements.story.value = entry.id;
  await page.loadSelection();
  const copying = page.copyOutput();
  document.elements.format.value = 'english';
  document.elements.format.emit('change');
  finishCopy();
  await copying;
  assert.equal(document.elements.output.value, formatStory(book, 'english'));
  assert.equal(document.elements.status.textContent, 'Text ready to copy.');
});

test('a slower previous selection cannot replace the current story', async () => {
  const otherEntry = catalog.books[1];
  const otherBook = JSON.parse(await readFile(new URL(otherEntry.file, catalogUrl), 'utf8'));
  let resolveFirst;
  const pending = new Promise(resolve => { resolveFirst = resolve; });
  const fetcher = async url => {
    const value = String(url);
    if (value.includes('catalog.v1.json')) return { ok: true, json: async () => catalog };
    if (value.includes(entry.file)) return pending;
    return { ok: true, json: async () => otherBook };
  };
  const document = documentFixture();
  const page = initStoryDetails({ document, catalogUrl, fetcher });
  await page.ready;
  document.elements.story.value = entry.id;
  const first = page.loadSelection();
  document.elements.story.value = otherEntry.id;
  await page.loadSelection();
  resolveFirst({ ok: true, json: async () => book });
  await first;
  assert.equal(document.elements.output.value, formatStory(otherBook, 'target'));
});

test('direct nested page loads its assets and catalog under a Pages base path', async t => {
  const files = new Map([
    ['/lan-e-reader/storydetails/', new URL('../storydetails/index.html', import.meta.url)],
    ['/lan-e-reader/storydetails/main.js', new URL('../storydetails/main.js', import.meta.url)],
    ['/lan-e-reader/storydetails/styles.css', new URL('../storydetails/styles.css', import.meta.url)],
    ['/lan-e-reader/src/storydetails.js', new URL('../src/storydetails.js', import.meta.url)],
    ['/lan-e-reader/content/catalog.v1.json', catalogUrl],
    [`/lan-e-reader/content/${entry.file}`, new URL(entry.file, catalogUrl)]
  ]);
  const server = createServer(async (req, res) => {
    const file = files.get(new URL(req.url, 'http://localhost').pathname);
    if (!file) { res.writeHead(404).end(); return; }
    res.end(await readFile(fileURLToPath(file)));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const root = `http://127.0.0.1:${server.address().port}/lan-e-reader/`;
  const pageUrl = new URL('storydetails/', root);
  for (let i = 0; i < 2; i++) {
    const response = await fetch(pageUrl);
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /src="\.\/main\.js"/);
    assert.match(html, /href="\.\/styles\.css"/);
    assert.match(html, /<title>Story export \| Middle reader<\/title>/);
    assert.match(html, />中阅 \/ Middle reader<\/a>/);
    assert.doesNotMatch(html, /This page is unlinked, not private/);
  }
  const mainUrl = new URL('./main.js', pageUrl);
  assert.equal((await fetch(mainUrl)).status, 200);
  assert.equal((await fetch(new URL('./styles.css', pageUrl))).status, 200);
  assert.equal((await fetch(new URL('../src/storydetails.js', mainUrl))).status, 200);
  const nestedCatalogUrl = new URL('../content/catalog.v1.json', mainUrl);
  const loaded = await loadCatalog(nestedCatalogUrl);
  assert.equal((await loadBook(nestedCatalogUrl, loaded.books[0])).id, entry.id);
});
