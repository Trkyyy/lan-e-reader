import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importBook } from '../scripts/import-book.js';

const existing = {
  id: 'existing', version: '1.0.0', file: 'books/existing/v1.0.0.json',
  language: 'ga', languageLabel: 'Irish', title: 'Existing', englishTitle: 'Existing'
};

function source(language = 'ga', id = 'new-story') {
  const entry = {
    id, version: '1.0.0', file: `books/${id}/v1.0.0.json`,
    language, languageLabel: language === 'ga' ? 'Irish' : 'Chinese',
    title: language === 'ga' ? 'Scéal' : '故事', englishTitle: 'Story'
  };
  const book = {
    schemaVersion: 1, version: entry.version, id, language,
    languageLabel: entry.languageLabel, hasPinyin: language === 'zh-Hans',
    reviewStatus: 'unreviewed-draft', levelLabel: 'LEVEL NOT VALIDATED',
    title: entry.title, englishTitle: entry.englishTitle, description: 'A story.',
    endMessage: '', endTranslation: '',
    provenance: { source: 'Supplied text.', review: 'Unreviewed draft.' },
    lines: [{
      id: 'line-1', translation: 'Hello.',
      words: language === 'ga'
        ? [{ text: 'Dia', meaning: 'God' }, { text: 'duit', prefix: ' ', meaning: 'to you' }, { text: '.' }]
        : [{ text: '你', pinyin: 'nǐ', meaning: 'you' }, { text: '。' }]
    }]
  };
  if (language === 'zh-Hans') book.characters = { '你': ['nǐ', 'you'] };
  return { entry, book };
}

async function fixture(t, data = source()) {
  const root = await fs.mkdtemp(path.join(tmpdir(), 'reader-import-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const sourceDir = path.join(root, 'input');
  const contentDir = path.join(root, 'content');
  await fs.mkdir(sourceDir);
  await fs.mkdir(path.join(contentDir, 'books'), { recursive: true });
  const catalogPath = path.join(contentDir, 'catalog.v1.json');
  const catalogText = `${JSON.stringify({ schemaVersion: 1, books: [existing] }, null, 2)}\n`;
  const bookText = `${JSON.stringify(data.book, null, 2)}\n`;
  const entryText = `${JSON.stringify(data.entry, null, 2)}\n`;
  await fs.writeFile(catalogPath, catalogText);
  await fs.writeFile(path.join(sourceDir, 'book.json'), bookText);
  await fs.writeFile(path.join(sourceDir, 'catalog.json'), entryText);
  return { root, sourceDir, contentDir, catalogPath, catalogText, bookText, entryText };
}

async function assertSourcesUnchanged(f) {
  assert.equal(await fs.readFile(path.join(f.sourceDir, 'book.json'), 'utf8'), f.bookText);
  assert.equal(await fs.readFile(path.join(f.sourceDir, 'catalog.json'), 'utf8'), f.entryText);
}

async function assertFailureClean(f) {
  assert.equal(await fs.readFile(f.catalogPath, 'utf8'), f.catalogText);
  assert.deepEqual(await fs.readdir(path.join(f.contentDir, 'books')), []);
  assert.deepEqual((await fs.readdir(f.contentDir)).sort(), ['books', 'catalog.v1.json']);
  await assertSourcesUnchanged(f);
}

for (const language of ['ga', 'zh-Hans']) {
  test(`imports a validated ${language} book without changing its source`, async t => {
    const data = source(language);
    const f = await fixture(t, data);
    const imported = await importBook(f);
    assert.deepEqual(imported, data.entry);
    const saved = JSON.parse(await fs.readFile(path.join(f.contentDir, 'books', data.entry.id, 'v1.0.0.json'), 'utf8'));
    assert.deepEqual(saved, data.book);
    const catalog = JSON.parse(await fs.readFile(f.catalogPath, 'utf8'));
    assert.deepEqual(catalog.books, [existing, data.entry]);
    assert.deepEqual((await fs.readdir(f.contentDir)).sort(), ['books', 'catalog.v1.json']);
    await assertSourcesUnchanged(f);
  });
}

test('requires an explicit valid replacement for a non-ASCII book ID', async t => {
  const data = source('ga', 'an-cat-i-mbróga');
  const f = await fixture(t, data);
  await assert.rejects(importBook(f), /Invalid book id.*--id/);
  await assertFailureClean(f);
  const entry = await importBook({ ...f, replacementId: 'an-cat-i-mbroga' });
  assert.equal(entry.id, 'an-cat-i-mbroga');
  assert.equal(entry.file, 'books/an-cat-i-mbroga/v1.0.0.json');
  const saved = JSON.parse(await fs.readFile(path.join(f.contentDir, 'books', entry.id, 'v1.0.0.json'), 'utf8'));
  assert.deepEqual(saved, { ...data.book, id: entry.id });
  await assertSourcesUnchanged(f);
});

test('rejects mismatched metadata, invalid replacement IDs and invalid books without writing', async t => {
  const data = source();
  data.book.title = 'Different';
  const mismatch = await fixture(t, data);
  await assert.rejects(importBook({ ...mismatch, replacementId: 'valid-id' }), /title do not match/);
  await assertFailureClean(mismatch);

  const invalidId = await fixture(t);
  await assert.rejects(importBook({ ...invalidId, replacementId: '../unsafe' }), /Invalid book id/);
  await assertFailureClean(invalidId);

  const invalidData = source('zh-Hans');
  delete invalidData.book.lines[0].words[0].pinyin;
  const invalidBook = await fixture(t, invalidData);
  await assert.rejects(importBook(invalidBook), /contextual pinyin/);
  await assertFailureClean(invalidBook);

  const missingCharacters = source('zh-Hans');
  delete missingCharacters.book.characters['你'];
  const missing = await fixture(t, missingCharacters);
  await assert.rejects(importBook(missing), /missing character details/);
  await assertFailureClean(missing);

  const mismatchedText = source();
  mismatchedText.book.lines[0].text = 'Different text.';
  const text = await fixture(t, mismatchedText);
  await assert.rejects(importBook(text), /text does not match reconstructed words/);
  await assertFailureClean(text);
});

test('rejects Irish spacing and punctuation problems without requiring Chinese annotations', async t => {
  const noSpace = source();
  delete noSpace.book.lines[0].words[1].prefix;
  const f = await fixture(t, noSpace);
  await assert.rejects(importBook(f), /missing space prefix/);
  await assertFailureClean(f);
  const punctuation = source();
  punctuation.book.lines[0].words[2].meaning = 'full stop';
  const p = await fixture(t, punctuation);
  await assert.rejects(importBook(p), /punctuation.*must not have a meaning/);
  await assertFailureClean(p);
});

test('rejects catalog IDs and target-file collisions without overwriting', async t => {
  const duplicate = await fixture(t, source('ga', existing.id));
  await assert.rejects(importBook(duplicate), /Duplicate book id/);
  await assertFailureClean(duplicate);
  const f = await fixture(t);
  const dir = path.join(f.contentDir, 'books', 'new-story');
  await fs.mkdir(dir);
  const target = path.join(dir, 'v1.0.0.json');
  await fs.writeFile(target, 'existing file');
  await assert.rejects(importBook(f), /Target book already exists/);
  assert.equal(await fs.readFile(target, 'utf8'), 'existing file');
  assert.equal(await fs.readFile(f.catalogPath, 'utf8'), f.catalogText);
  await assertSourcesUnchanged(f);
});

test('rolls back a newly created book when catalog publication fails', async t => {
  const f = await fixture(t);
  const io = { ...fs, rename: async () => { throw new Error('simulated rename failure'); } };
  await assert.rejects(importBook(f, io), /simulated rename failure/);
  await assertFailureClean(f);
});

test('does not replace a catalog changed during import', async t => {
  const f = await fixture(t);
  const modified = `${f.catalogText} `;
  let catalogReads = 0;
  const io = {
    ...fs,
    async readFile(file, ...args) {
      if (file === f.catalogPath && ++catalogReads === 2) await fs.writeFile(file, modified);
      return fs.readFile(file, ...args);
    }
  };
  await assert.rejects(importBook(f, io), /Catalog changed during import/);
  assert.equal(await fs.readFile(f.catalogPath, 'utf8'), modified);
  assert.deepEqual(await fs.readdir(path.join(f.contentDir, 'books')), []);
  await assertSourcesUnchanged(f);
});

test('rolls back the book if the catalog changes after installation', async t => {
  const f = await fixture(t);
  const modified = `${f.catalogText} `;
  const io = {
    ...fs,
    async link(...args) {
      await fs.link(...args);
      await fs.writeFile(f.catalogPath, modified);
    }
  };
  await assert.rejects(importBook(f, io), /Catalog changed during import/);
  assert.equal(await fs.readFile(f.catalogPath, 'utf8'), modified);
  assert.deepEqual(await fs.readdir(path.join(f.contentDir, 'books')), []);
  await assertSourcesUnchanged(f);
});

test('reports malformed input and existing locks without replacing them', async t => {
  const f = await fixture(t);
  const sourceFile = path.join(f.sourceDir, 'book.json');
  await fs.writeFile(sourceFile, '{broken');
  await assert.rejects(importBook(f), /Invalid JSON in book.json/);
  assert.equal(await fs.readFile(sourceFile, 'utf8'), '{broken');
  assert.equal(await fs.readFile(f.catalogPath, 'utf8'), f.catalogText);
  const lock = path.join(f.contentDir, '.import-book.lock');
  await fs.writeFile(lock, 'existing lock');
  await assert.rejects(importBook(f), /lock exists/);
  assert.equal(await fs.readFile(lock, 'utf8'), 'existing lock');
});

test('CLI imports into its own repository and documents --id', async t => {
  const f = await fixture(t, source('ga', 'an-cat-i-mbróga'));
  await fs.mkdir(path.join(f.root, 'scripts'));
  await fs.mkdir(path.join(f.root, 'src'));
  await fs.copyFile(fileURLToPath(new URL('../scripts/import-book.js', import.meta.url)), path.join(f.root, 'scripts', 'import-book.js'));
  await fs.copyFile(fileURLToPath(new URL('../src/content-validation.js', import.meta.url)), path.join(f.root, 'src', 'content-validation.js'));
  await fs.writeFile(path.join(f.root, 'package.json'), '{"type":"module"}');
  const script = path.join(f.root, 'scripts', 'import-book.js');
  assert.match(execFileSync(process.execPath, [script, '--help'], { encoding: 'utf8' }), /--id/);
  const output = execFileSync(process.execPath, [script, f.sourceDir, '--id', 'an-cat-i-mbroga'], { encoding: 'utf8' });
  assert.match(output, /Structural validation only/);
  assert.equal(JSON.parse(await fs.readFile(path.join(f.contentDir, 'books', 'an-cat-i-mbroga', 'v1.0.0.json'), 'utf8')).id, 'an-cat-i-mbroga');
  await assertSourcesUnchanged(f);
});
