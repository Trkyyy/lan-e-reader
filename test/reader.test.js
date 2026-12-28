import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { booksForLanguage, LINES_PER_PAGE, lineAtPosition, linesOnPage, pageForLine, readSelectedStory, readState, saveState, sentenceReading, sentenceText, sentenceWords, STORAGE_KEY } from '../src/core.js';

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
  assert.deepEqual(booksForLanguage(entries, 'zh-Hans'), catalog.books);
  assert.deepEqual(booksForLanguage(entries, 'ga'), [irish]);
  assert.deepEqual(booksForLanguage(catalog.books, 'ga'), []);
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

test('pagination covers the extended story once and restores the page of a saved line', () => {
  const count = Math.ceil(story.lines.length / LINES_PER_PAGE);
  assert.ok(count >= 3);
  const pages = Array.from({ length: count }, (_, page) => linesOnPage(story, page));
  assert.deepEqual(pages.flat(), story.lines);
  assert.ok(pages.every(page => page.length > 0 && page.length <= LINES_PER_PAGE));
  const device = storage();
  const last = story.lines.at(-1);
  saveState(device, story.id, last.id, true);
  assert.equal(pageForLine(story, readState(device, story).lineId), count - 1);
  assert.equal(pageForLine(story, 'missing'), 0);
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

test('scroll position selects the last line above the reading point', () => {
  assert.equal(lineAtPosition([100, 200, 300], 50), 0);
  assert.equal(lineAtPosition([100, 200, 300], 250), 1);
  assert.equal(lineAtPosition([100, 200, 300], 400), 2);
  assert.equal(lineAtPosition([100, 200, 300], 200, true), 2);
});
