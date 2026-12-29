import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readSavedLine, sentenceText, STORAGE_KEY } from '../src/core.js';

const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const catalog = JSON.parse(readFileSync(catalogUrl, 'utf8'));
const expected = {
  'goldilocks-three-bears-zh-hans': {
    source: '15b551fae5e168af259f959f3fb5021d5ac9350c860f6f13694c78e5204927e0',
    english: 'fe35a1edbf5d093f6c475ed3d39e2a8becaf7e0a2727a57657337a5029132eb0',
    annotations: 'c8f3dcce489d19780e1b788f5f48e6599e39abcc2c993f6168b06657e87cfbf5'
  },
  'king-arthur-sword-in-stone-zh-hans': {
    source: 'e7d16d6bc9cf3273a89d318f91984a4bd0496478c00110513ff134a9955323b9',
    english: '328f1a1c168264523e006a008908a332b6dc2497626ae59acf1ae5f5bf5a10bd',
    annotations: '7751272a15f69b27a207da3eab9ae7281e4dfedcab5aba0942c1c1d2a0e8787b'
  },
  'merlin-the-wizard-zh-hans': {
    source: '1154fa53da534010593ea1b9330ab78bd48062aeabd93c383ff2b0a1706b46b8',
    english: '86d2958631087fff8ffeb84d2f933b8b4232a0e444974c79c80d14ae51f2c1e2',
    annotations: '6351d303763525f1ae35f1c03b387a5a5ea9a6f52903ab10e25d74c6cd66e08f'
  }
};
const hash = text => createHash('sha256').update(text).digest('hex');
const load = entry => JSON.parse(readFileSync(new URL(entry.file, catalogUrl), 'utf8'));

test('Irish Cinderella preserves the supplied text and annotations with readable spacing', () => {
  const entry = catalog.books.find(item => item.id === 'luaithriona-cinderella');
  assert.deepEqual(entry, {
    id: 'luaithriona-cinderella', version: '1.0.0',
    file: 'books/luaithriona-cinderella/v1.0.0.json',
    language: 'ga', languageLabel: 'Irish', title: 'Luaithríona', englishTitle: 'Cinderella'
  });
  const book = load(entry);
  const metadata = structuredClone(book);
  delete metadata.lines;
  assert.equal(hash(JSON.stringify(metadata)), 'c261ed44ca19ba55ab570908e616f3c9e84732dd3bb47d7044e60dec0bb3cba1');
  assert.equal(book.hasPinyin, false);
  assert.equal(book.characters, undefined);
  assert.equal(book.reviewStatus, 'unreviewed-draft');
  assert.match(book.levelLabel, /not validated/i);
  assert.equal(book.lines.length, 76);

  const sourceLines = book.lines.map(line => [
    line.id, line.type ?? null, line.translation,
    line.words.map(word => [word.text, /^[\p{P}\p{S}]+$/u.test(word.text) ? null : word.meaning])
  ]);
  assert.equal(hash(JSON.stringify(sourceLines)), '62e1557263d6c25a26ae65248ea6d3007590a9374bc6f241965e726f0eb6c3f2');
  assert.equal(hash(JSON.stringify(book.lines.map(line => sentenceText(line.words)))), '4726330c4925c67dc4f742a6cc96f6f1274d41ba214069342527203cc008d360');
  for (const line of book.lines) {
    for (const [index, word] of line.words.entries()) {
      const punctuation = /^[\p{P}\p{S}]+$/u.test(word.text);
      assert.equal(word.prefix, index && !punctuation ? ' ' : undefined, `${line.id}: ${word.text}`);
      if (punctuation) assert.equal(word.meaning, undefined, `${line.id}: ${word.text}`);
    }
    if (line.type !== 'heading') {
      assert.equal((sentenceText(line.words).match(/[.!?]/g) || []).length, 1, line.id);
      assert.equal((line.translation.match(/[.!?]/g) || []).length, 1, line.id);
    }
  }
  assert.equal(sentenceText(book.lines[0].words), 'Caibidil 1: An Cailín Cineálta');
  assert.equal(sentenceText(book.lines.find(line => line.id === 'line-28').words), 'Ná caoin, a pháiste.');
  assert.equal(sentenceText(book.lines.find(line => line.id === 'line-40').words), "D'fhéach gach duine uirthi.");
});

test('imported books preserve the supplied text, translations, and word annotations', () => {
  for (const [id, fingerprints] of Object.entries(expected)) {
    const entry = catalog.books.find(item => item.id === id);
    assert.ok(entry, id);
    const book = load(entry);
    assert.equal(hash(book.lines.map(line => sentenceText(line.words)).join('')), fingerprints.source, id);
    assert.equal(hash(book.lines.map(line => line.translation).join(' ')), fingerprints.english, id);
    const annotatedLines = id === 'merlin-the-wizard-zh-hans' ? book.lines.slice(1) : book.lines.slice(1, -1);
    const annotations = annotatedLines.flatMap(line =>
      line.words.filter(word => word.meaning).map(word => [word.text, word.pinyin, word.meaning]));
    assert.equal(hash(JSON.stringify(annotations)), fingerprints.annotations, id);
    assert.equal(book.reviewStatus, 'unreviewed-draft');
    assert.match(book.levelLabel, /not validated/i);
    assert.equal(book.endMessage, '');
    assert.equal(book.endTranslation, '');
  }
});

test('Merlin keeps the source ending once and preserves the previous version', () => {
  const entry = catalog.books.find(item => item.id === 'merlin-the-wizard-zh-hans');
  const current = load(entry);
  const previous = JSON.parse(readFileSync(new URL('../content/books/merlin-the-wizard-zh-hans/v1.0.0.json', import.meta.url), 'utf8'));
  assert.equal(entry.version, '1.0.1');
  assert.equal(previous.lines.at(-1).id, 'merlin-024');
  assert.equal(current.lines.at(-1).id, 'merlin-023');
  assert.deepEqual(current.lines, previous.lines.slice(0, -1));
  assert.equal(current.lineIdAliases['merlin-024'], 'merlin-023');
});

test('Goldilocks dialogue retains its source passage and aligned sentence translations', () => {
  const entry = catalog.books.find(item => item.id === 'goldilocks-three-bears-zh-hans');
  const book = load(entry);
  const parts = book.lines.filter(line => line.sourcePassageId === 'goldilocks-016');
  assert.deepEqual(parts.map(line => [line.id, sentenceText(line.words), line.translation]), [
    ['goldilocks-016', '“哎呀！”她说，', '“Oh no!” she said.'],
    ['goldilocks-016-2', '“对不起！”', '“I\'m sorry!”']
  ]);
});

test('corrected imports retain their text, aligned translations, and draft status', () => {
  const books = {
    'bluebeard-zh-hans': [
      'c0dc62a3fee9dc68a3a2a6ceaf7fd6349e6e533f4544f1c59cb7df5903b5bc48',
      '960c1e2315cce87d793f64814f8f39c8938ad303ee13a8eeb5b82326b864ff40'
    ],
    'cinderella-zh-hans': [
      '58320a498519e5c454858b4e914a0d021f4e3eb3e40b40fb741651eb238b228e',
      'a78175e3fedb5a9e41872acb295149b747bb7c2d47f7e006af1ca1db7e4f66e9'
    ],
    'puss-in-boots-zh-hans': [
      'c9eee1745425111d57e114b65b6885e82dee0ee3e4a5288fa53511faec5b54dc',
      '561a70d7dc1d66949f60537470d597568ca1b22fd82f83465e05907f7850a5f1'
    ]
  };
  for (const [id, [sourceHash, englishHash]] of Object.entries(books)) {
    const entry = catalog.books.find(item => item.id === id);
    assert.ok(entry, id);
    const book = load(entry);
    assert.equal(hash(book.lines.map(line => sentenceText(line.words)).join('')), sourceHash, id);
    assert.equal(hash(book.lines.map(line => line.translation).join(' ')), englishHash, id);
    assert.equal(book.reviewStatus, 'unreviewed-draft');
    assert.match(book.levelLabel, /not validated/i);
    assert.equal(book.endMessage, '');
    assert.equal(book.endTranslation, '');
    for (const line of book.lines) {
      assert.equal(sentenceText(line.words), line.text, line.id);
      if (line.type === 'heading') continue;
      assert.equal((line.text.match(/[。！？]/g) || []).length, 1, line.id);
      assert.equal((line.translation.match(/[.!?]/g) || []).length, 1, line.id);
    }
  }
});

test('Bluebeard returns after the door is opened and saved positions keep their line IDs', () => {
  const book = load(catalog.books.find(item => item.id === 'bluebeard-zh-hans'));
  const section = book.lines.filter(line => /^bluebeard-l0(?:2[2-9]|3[0-4])$/.test(line.id));
  assert.deepEqual(section.map(line => line.id), [
    'bluebeard-l022', 'bluebeard-l024', 'bluebeard-l025', 'bluebeard-l026',
    'bluebeard-l027', 'bluebeard-l028', 'bluebeard-l029', 'bluebeard-l030',
    'bluebeard-l031', 'bluebeard-l032', 'bluebeard-l033', 'bluebeard-l023', 'bluebeard-l034'
  ]);
  assert.equal(section[0].translation, 'A few days later, Bluebeard had not yet returned home.');
  assert.equal(section[1].translation, 'She was very afraid because she thought the secret room held a terrible secret.');
  assert.equal(section[11].translation, "He saw a red mark on his wife's hand.");
  assert.equal(section[5].words.find(word => word.text === '擦不掉').pinyin, 'cā bu diào');
  const saved = JSON.stringify({ storyId: book.id, lineId: 'bluebeard-l023' });
  const storage = { getItem: key => key === STORAGE_KEY ? saved : null };
  assert.equal(readSavedLine(storage, book), 'bluebeard-l023');
});

test('Puss asks the magician to transform after thinking of a plan', () => {
  const book = load(catalog.books.find(item => item.id === 'puss-in-boots-zh-hans'));
  const section = book.lines.filter(line => /^puss-l04[0-5]$/.test(line.id));
  assert.deepEqual(section.map(line => line.id), [
    'puss-l040', 'puss-l041', 'puss-l042', 'puss-l043', 'puss-l044', 'puss-l045'
  ]);
  assert.equal(section[0].text, '猫跑到另一座城堡前面，说：“大人来了。”');
  assert.equal(section[3].text, '它说：“您可以变成一只小老鼠吗？”');
  assert.equal(section[3].translation, 'It said, “Can you turn into a little mouse?”');
  assert.equal(section[5].translation, 'The magician turned into a little mouse.');
});

test('Puss in Boots keeps the corrected name, tokens and dialogue sentence alignment', () => {
  const book = load(catalog.books.find(item => item.id === 'puss-in-boots-zh-hans'));
  const line = id => book.lines.find(item => item.id === id);
  for (const id of ['puss-l007', 'puss-l008', 'puss-l010']) {
    assert.match(line(id).text, /马克/);
    assert.match(line(id).translation, /Mark/);
    assert.ok(line(id).words.some(word => word.text === '马克' && word.pinyin === 'Mǎkè'));
  }
  assert.equal(line('puss-l009').text, '猫点了点头，说：“请给我一双靴子和一个袋子。”');
  assert.equal(line('puss-l028').text, '国王和马克停了下来。');
  const parts = book.lines.filter(item => item.sourcePassageId === 'puss-l032');
  assert.deepEqual(parts.map(item => [item.id, item.text, item.translation]), [
    ['puss-l032', '猫大声喊：“救救我的主人！', 'The cat shouted, “Help my master!'],
    ['puss-l032-2', '有人偷走了他的衣服！”', 'Someone has stolen his clothes!”']
  ]);
});

test('content validation ignores raw input but still checks uncatalogued versions', () => {
  const temp = mkdtempSync(path.join(tmpdir(), 'little-lantern-validation-'));
  try {
    const entry = catalog.books.find(item => item.id === 'merlin-the-wizard-zh-hans');
    const book = load(entry);
    for (const parts of [
      ['scripts'], ['src'], ['content'], ['content', 'books'],
      ['content', 'books', entry.id], ['content', 'books', 'raw'], ['content', 'books', 'raw', 'source']
    ]) {
      mkdirSync(path.join(temp, ...parts));
    }
    copyFileSync(new URL('../scripts/validate-content.js', import.meta.url), path.join(temp, 'scripts', 'validate-content.js'));
    copyFileSync(new URL('../src/content-validation.js', import.meta.url), path.join(temp, 'src', 'content-validation.js'));
    writeFileSync(path.join(temp, 'package.json'), '{"type":"module"}');
    writeFileSync(path.join(temp, 'content', 'catalog.v1.json'), JSON.stringify({ schemaVersion: 1, books: [entry] }));
    writeFileSync(path.join(temp, 'content', 'books', entry.id, `v${entry.version}.json`), JSON.stringify(book));
    writeFileSync(path.join(temp, 'content', 'books', 'raw', 'source', 'story.json'), 'not reader JSON');
    assert.doesNotThrow(() => execFileSync(process.execPath, [path.join(temp, 'scripts', 'validate-content.js')]));
    writeFileSync(path.join(temp, 'content', 'books', entry.id, 'v2.0.0.json'), JSON.stringify(book));
    assert.throws(() => execFileSync(process.execPath, [path.join(temp, 'scripts', 'validate-content.js')], { stdio: 'pipe' }));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
