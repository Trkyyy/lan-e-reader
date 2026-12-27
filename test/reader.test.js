import test from 'node:test';
import assert from 'node:assert/strict';
import { story } from '../content/mandarin.js';
import { lineAtPosition, readState, saveState, STORAGE_KEY } from '../src/core.js';

function storage(initial = {}) {
  const values = { ...initial };
  return {
    getItem: key => values[key] ?? null,
    setItem: (key, value) => { values[key] = value; }
  };
}

test('every story word has a meaning, contextual pinyin and character details', () => {
  assert.ok(story.lines.length > 1);
  assert.equal(new Set(story.lines.map(line => line.id)).size, story.lines.length);
  for (const line of story.lines) {
    assert.ok(line.translation, line.id);
    for (const word of line.words) {
      if (!word.meaning) {
        assert.match(word.text, /^[，。！？“”]+$/u);
        continue;
      }
      assert.ok(word.pinyin, word.text);
      for (const character of word.text) {
        assert.ok(story.characters[character]?.every(Boolean), `${word.text}: ${character}`);
      }
    }
  }
});

test('reading position and preference survive a new reader instance', () => {
  const device = storage();
  assert.equal(saveState(device, story.id, story.lines[4].id, true), true);
  assert.deepEqual(readState(device, story), {
    pinyin: true, lineId: story.lines[4].id, available: true
  });
});

test('stale positions are ignored without discarding the preference', () => {
  const device = storage({ [STORAGE_KEY]: JSON.stringify({ storyId: story.id, lineId: 'old-line', pinyin: true }) });
  assert.equal(readState(device, story).lineId, story.lines[0].id);
  assert.equal(readState(device, story).pinyin, true);
});

test('unavailable storage is reported and does not stop reading', () => {
  const device = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.deepEqual(readState(device, story), { pinyin: false, lineId: story.lines[0].id, available: false });
  assert.equal(saveState(device, story.id, story.lines[0].id, false), false);
});

test('scroll position selects the last line above the reading point', () => {
  assert.equal(lineAtPosition([100, 200, 300], 50), 0);
  assert.equal(lineAtPosition([100, 200, 300], 250), 1);
  assert.equal(lineAtPosition([100, 200, 300], 400), 2);
  assert.equal(lineAtPosition([100, 200, 300], 200, true), 2);
});
