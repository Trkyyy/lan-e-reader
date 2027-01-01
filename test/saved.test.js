import test from 'node:test';
import assert from 'node:assert/strict';
import { readSavedItems, SAVED_KEY, sameItem, toggleSavedItem } from '../src/saved.js';
import { resolveSavedLine } from '../src/core.js';

function storage(initial = {}) {
  const values = { ...initial };
  return {
    getItem: key => values[key] ?? null,
    setItem: (key, value) => { values[key] = value; }
  };
}

const word = {
  kind: 'word', language: 'zh-Hans', text: '知道', pinyin: 'zhīdào', meaning: 'know',
  bookId: 'book', bookTitle: 'A story', lineId: 'line-1', wordOffset: 3,
  sentence: '我知道。', translation: 'I know.'
};
const character = { ...word, kind: 'character', text: '知', pinyin: 'zhī', meaning: 'know' };
const irish = { ...word, language: 'ga', text: 'madra', pinyin: '', meaning: 'dog', sentence: 'Tá madra ann.', translation: 'There is a dog.' };

test('save and remove words and characters independently with their original context', () => {
  const device = storage();
  assert.equal(toggleSavedItem(device, word), true);
  assert.equal(toggleSavedItem(device, character), true);
  assert.equal(toggleSavedItem(device, irish), true);
  assert.deepEqual(readSavedItems(device), [word, character, irish]);
  assert.equal(sameItem(word, { ...word, bookId: 'another' }), true);
  assert.equal(toggleSavedItem(device, { ...word, bookId: 'another' }), false);
  assert.deepEqual(readSavedItems(device), [character, irish]);
});

test('unreadable, unsupported, or invalid stored data is never overwritten', () => {
  for (const raw of ['not json', '{}', JSON.stringify([{ ...word, wordOffset: -1 }])]) {
    const device = storage({ [SAVED_KEY]: raw });
    assert.throws(() => readSavedItems(device));
    assert.throws(() => toggleSavedItem(device, word));
    assert.equal(device.getItem(SAVED_KEY), raw);
  }
  const device = storage();
  assert.throws(() => toggleSavedItem(device, { ...word, translation: '' }), /incomplete/);
  assert.equal(device.getItem(SAVED_KEY), null);
});

test('storage failures propagate and saved line aliases are resolved safely', () => {
  assert.throws(() => readSavedItems({ getItem() { throw new Error('blocked'); } }), /blocked/);
  assert.throws(() => toggleSavedItem({ getItem() { return null; }, setItem() { throw new Error('quota'); } }, word), /quota/);
  const story = { lines: [{ id: 'current' }], lineIdAliases: { old: 'current' } };
  assert.equal(resolveSavedLine(story, 'old'), 'current');
  assert.equal(resolveSavedLine(story, 'missing'), null);
});
