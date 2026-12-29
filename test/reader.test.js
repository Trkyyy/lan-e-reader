import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { booksForLanguage, columnPageCount, pageForPosition, paginateLines, readContinueStory, readSavedLine, readSavedOffset, readSelectedStory, readState, saveState, sentenceReading, sentenceText, sentenceWords, STORAGE_KEY, wordGroups } from '../src/core.js';

const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const catalog = JSON.parse(readFileSync(catalogUrl, 'utf8'));
const book = id => JSON.parse(readFileSync(new URL(catalog.books.find(entry => entry.id === id).file, catalogUrl), 'utf8'));
const story = book('dracula-zh-hans-a1');
const irish = {
  id: 'irish-fixture',
  language: 'ga',
  hasPinyin: false,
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
const alignmentLines = [
  {
    id: 'greeting-first',
    sentenceLineIds: ['greeting-first', 'greeting-second'],
    words: [{ text: '你', meaning: 'you', pinyin: 'nǐ' }]
  },
  {
    id: 'greeting-second',
    sentenceLineIds: ['greeting-first', 'greeting-second'],
    words: [{ text: '好', meaning: 'good', pinyin: 'hǎo' }, { text: '。' }]
  }
];
const alignmentStory = { lines: alignmentLines };

function storage(initial = {}) {
  const values = { ...initial };
  return {
    getItem: key => values[key] ?? null,
    setItem: (key, value) => { values[key] = value; }
  };
}

test('story choices are restricted to the selected language, including an empty language', () => {
  const entries = [...catalog.books, irish];
  const chinese = catalog.books.filter(entry => entry.language === 'zh-Hans');
  const cinderella = catalog.books.find(entry => entry.id === 'luaithriona-cinderella');
  assert.ok(cinderella);
  assert.deepEqual(booksForLanguage(entries, 'zh-Hans'), chinese);
  assert.deepEqual(booksForLanguage(entries, 'ga'), [cinderella, irish]);
  assert.deepEqual(booksForLanguage(catalog.books, 'fr'), []);
});

test('continue reading requires a saved position in the selected language', () => {
  const books = [...catalog.books, irish];
  const device = storage();
  assert.equal(readContinueStory(device, books), null);
  assert.equal(saveState(device, story.id, story.lines[8].id, false), true);
  assert.equal(readContinueStory(device, booksForLanguage(books, 'zh-Hans')).id, story.id);
  assert.equal(readContinueStory(device, booksForLanguage(books, 'ga')), null);
  assert.equal(readState(device, story).lineId, story.lines[8].id);
  assert.equal(saveState(device, irish.id, 'garden', false), true);
  assert.equal(readContinueStory(device, booksForLanguage(books, 'ga')).id, irish.id);
  assert.equal(readContinueStory(device, booksForLanguage(books, 'zh-Hans')).id, story.id);
});

test('continue reading migrates legacy state and ignores missing or removed positions', () => {
  const legacy = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: story.id, lineId: story.lines[4].id }) });
  assert.equal(readContinueStory(legacy, catalog.books).id, story.id);
  const missing = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: story.id }) });
  assert.equal(readContinueStory(missing, catalog.books), null);
  const removed = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: 'removed', lineId: 'line-1' }) });
  assert.equal(readContinueStory(removed, catalog.books), null);
  assert.equal(readContinueStory({ getItem() { throw new Error('blocked'); } }, catalog.books), null);
});

test('continue reading remembers the most recently read story in each language', () => {
  const secondStory = book('el-cadejo-zh-hans');
  const device = storage();
  saveState(device, story.id, story.lines[1].id, false);
  saveState(device, secondStory.id, secondStory.lines[1].id, false);
  saveState(device, story.id, story.lines[2].id, false);
  saveState(device, irish.id, 'garden', false);
  assert.equal(readContinueStory(device, catalog.books).id, story.id);
  assert.equal(readState(device, story).lineId, story.lines[2].id);
});

test('book details can distinguish absent, legacy, and stale saved positions', () => {
  const device = storage();
  assert.equal(readSavedLine(device, story), null);
  const legacy = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: story.id, lineId: story.lines[8].id }) });
  assert.equal(readSavedLine(legacy, story), story.lines[8].id);
  assert.equal(readSavedOffset(legacy, story, story.lines[8].id), 0);
  const stale = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: story.id, lineId: 'old-line' }) });
  assert.equal(readSavedLine(stale, story), null);
  assert.equal(readSavedLine({ getItem() { throw new Error('blocked'); } }, story), null);
});

test('removed Merlin ending resumes at its retained equivalent without a stale word offset', () => {
  const merlin = book('merlin-the-wizard-zh-hans');
  const device = storage();
  assert.equal(saveState(device, merlin.id, 'merlin-024', true, false, 3), true);
  assert.equal(readSavedLine(device, merlin), 'merlin-023');
  assert.equal(readState(device, merlin).lineId, 'merlin-023');
  assert.equal(readSavedOffset(device, merlin, 'merlin-023'), 0);
  assert.equal(saveState(device, merlin.id, 'merlin-023', true, false, 2), true);
  assert.equal(readSavedOffset(device, merlin, 'merlin-023'), 2);
  const legacy = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: merlin.id, lineId: 'merlin-024' }) });
  assert.equal(readSavedLine(legacy, merlin), 'merlin-023');
});

test('starting again saves the first line without changing another book position or preferences', () => {
  const device = storage();
  saveState(device, irish.id, 'garden', true, true);
  saveState(device, story.id, story.lines[8].id, true, true);
  assert.equal(saveState(device, story.id, story.lines[0].id, true, true), true);
  assert.equal(readSavedLine(device, story), story.lines[0].id);
  assert.equal(readSavedOffset(device, story, story.lines[0].id), 0);
  assert.equal(readSavedLine(device, irish), 'garden');
  assert.equal(readState(device, story).pinyin, true);
  assert.equal(readState(device, story).readingSpaceCollapsed, true);
});

test('every story word has a meaning, contextual pinyin and character details', () => {
  assert.ok(story.lines.length > 1);
  assert.equal(new Set(story.lines.map(line => line.id)).size, story.lines.length);
  for (const line of story.lines) {
    assert.ok(line.translation, line.id);
    if (line.sentenceLineIds) {
      assert.ok(line.sentenceLineIds.includes(line.id), line.id);
      assert.ok(line.sentenceLineIds.every(id => story.lines.some(part => part.id === id)), line.id);
    }
    for (const word of line.words) {
      if (!word.meaning) {
        assert.match(word.text, /^[\p{P}\p{S}]+$/u);
        continue;
      }
      assert.ok(word.pinyin, word.text);
      for (const character of word.text) {
        assert.ok(story.characters[character]?.every(Boolean), `${word.text}: ${character}`);
      }
    }
  }
});

test('saved positions find the correct page when a sentence spans pages', () => {
  const line = story.lines[1];
  const pages = [
    [{ line: story.lines[0], start: 0, end: 1 }, { line, start: 0, end: 2 }],
    [{ line, start: 2, end: 4 }],
    [{ line: story.lines[2], start: 0, end: 1 }]
  ];
  const device = storage();
  saveState(device, story.id, line.id, true, false, 2);
  assert.equal(pageForPosition(pages, readSavedLine(device, story), readSavedOffset(device, story, line.id)), 1);
  assert.equal(pageForPosition(pages, line.id, 0), 0);
  assert.equal(pageForPosition(pages, line.id, 99), 0);
  assert.equal(pageForPosition(pages, 'missing'), 0);
  assert.equal(readSavedOffset(device, story, 'missing'), 0);
  saveState(device, story.id, line.id, true, false, -1);
  assert.equal(readSavedOffset(device, story, line.id), 0);
});

test('viewport pagination keeps sentences together when they fit and preserves oversized sentences', () => {
  const lines = [
    { id: 'one', words: [{ text: '一', meaning: 'one' }, { text: '。' }] },
    { id: 'two', words: [
      { text: '很', meaning: 'very' }, { text: '长', meaning: 'long' },
      { text: '的', meaning: 'of' }, { text: '句子', meaning: 'sentence' }, { text: '。' }
    ] },
    { id: 'three', words: [{ text: '完', meaning: 'end' }, { text: '。' }] }
  ];
  const fits = parts => parts.reduce((total, part) => total + part.end - part.start, 0) <= 3;
  const pages = paginateLines(lines, fits);
  assert.deepEqual(pages.map(page => page.map(part => [part.line.id, part.start, part.end])), [
    [['one', 0, 1]], [['two', 0, 3]], [['two', 3, 4], ['three', 0, 1]]
  ]);
  const reconstructed = pages.flat().map(part =>
    sentenceText(wordGroups(part.line.words).slice(part.start, part.end).flat())).join('');
  assert.equal(reconstructed, lines.map(line => sentenceText(line.words)).join(''));
  assert.equal(pageForPosition(pages, 'two', 3), 2);
  assert.equal(paginateLines([lines[0]], () => false)[0][0].oversized, true);
});

test('compact word sheets count all horizontally paged detail columns', () => {
  assert.equal(columnPageCount(318, 306, 12, 16), 1);
  assert.equal(columnPageCount(640, 306, 12, 16), 2);
  assert.equal(columnPageCount(962, 306, 12, 16), 3);
});

test('sentence pinyin uses contextual readings across split story lines', () => {
  const first = alignmentLines[0];
  const second = alignmentLines[1];
  const words = sentenceWords(alignmentStory, first);
  assert.equal(sentenceText(words), '你好。');
  assert.equal(sentenceReading(words), 'nǐ hǎo。');
  assert.deepEqual(sentenceWords(alignmentStory, second), words);
  const pinyinLine = story.lines.find(line => line.id === 'line-003');
  assert.equal(sentenceReading(pinyinLine.words), 'yì tiān， tā zuò huǒchē qù yí ge hěn yuǎn de dìfang。');
});

test('closing punctuation stays grouped with its word without changing story text', () => {
  const line = book('el-cadejo-zh-hans').lines.find(item => item.id === 'ec02-s1');
  const groups = wordGroups(line.words);
  assert.equal(sentenceText(groups.flat()), sentenceText(line.words));
  assert.deepEqual(groups.at(-1).map(word => word.text), ['回家', '。']);
  assert.deepEqual(groups[1].map(word => word.text), ['晚上', '，']);

  const quoted = [
    { text: '“' },
    { text: '回家', meaning: 'go home' },
    { text: '。' },
    { text: '”' },
    { text: '，', prefix: ' ' }
  ];
  assert.deepEqual(wordGroups(quoted).map(group => group.map(word => word.text)), [
    ['“'], ['回家', '。', '”'], ['，']
  ]);
  assert.equal(sentenceText(wordGroups(quoted).flat()), sentenceText(quoted));
});

test('Irish support keeps diacritics and spacing without invented pronunciations', () => {
  assert.equal(irish.language, 'ga');
  assert.equal(irish.hasPinyin, false);
  assert.equal(new Set(irish.lines.map(line => line.id)).size, irish.lines.length);
  for (const line of irish.lines) {
    assert.ok(line.translation, line.id);
    for (const word of line.words) {
      if (word.text === '.') continue;
      assert.ok(word.meaning, `${line.id}: ${word.text}`);
      assert.equal(word.pinyin, undefined);
    }
  }
  assert.equal(sentenceText(irish.lines[0].words), 'Tá madra sa ghairdín.');
});

test('language switching migrates the existing position and keeps separate story positions and pinyin', () => {
  const firstStoryLine = story.lines[1].id;
  const laterStoryLine = story.lines[2].id;
  const device = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: story.id, lineId: firstStoryLine, pinyin: true }) });
  assert.equal(readState(device, story).lineId, firstStoryLine);
  assert.equal(readState(device, irish).lineId, irish.lines[0].id);
  assert.equal(saveState(device, irish.id, 'garden', true), true);
  assert.equal(readSelectedStory(device, [story, irish]).id, irish.id);
  assert.equal(readState(device, story).lineId, firstStoryLine);
  assert.equal(readState(device, irish).lineId, 'garden');
  assert.equal(readState(device, irish).pinyin, true);
  assert.equal(saveState(device, story.id, laterStoryLine, false), true);
  assert.equal(readSelectedStory(device, [story, irish]).id, story.id);
  assert.equal(readState(device, irish).lineId, 'garden');
  assert.equal(readState(device, story).pinyin, false);
});

test('reading position and preference survive a new reader instance', () => {
  const device = storage();
  assert.equal(saveState(device, story.id, story.lines[4].id, true, true), true);
  assert.deepEqual(readState(device, story), {
    pinyin: true, readingSpaceCollapsed: true, lineId: story.lines[4].id, available: true
  });
});

test('stale positions are ignored without discarding the preference', () => {
  const device = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: story.id, lineId: 'old-line', pinyin: true }) });
  assert.equal(readState(device, story).lineId, story.lines[0].id);
  assert.equal(readState(device, story).pinyin, true);
});

test('unavailable storage is reported and does not stop reading', () => {
  const device = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(readState(device, story), { pinyin: false, readingSpaceCollapsed: false, lineId: story.lines[0].id, available: false });
  assert.equal(saveState(device, story.id, story.lines[0].id, false), false);
});
