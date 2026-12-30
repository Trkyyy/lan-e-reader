import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyCover, coverUrl } from '../src/covers.js';

const catalog = JSON.parse(await readFile(new URL('../content/catalog.v1.json', import.meta.url), 'utf8'));

test('every catalog story except Merlin resolves to an existing cover image', async () => {
  for (const book of catalog.books) {
    const url = coverUrl(book);
    if (book.id === 'merlin-the-wizard-zh-hans') {
      assert.equal(url, null);
      continue;
    }
    assert.ok(url, `${book.id} has no cover`);
    const bytes = await readFile(new URL(url));
    assert.deepEqual([...bytes.subarray(0, 2)], [0xff, 0xd8], book.id);
  }
});

test('language editions share artwork and unknown stories keep the placeholder', () => {
  assert.equal(coverUrl({ language: 'ga', englishTitle: 'Cinderella' }), coverUrl({ language: 'zh-Hans', englishTitle: 'Cinderella' }));
  assert.equal(coverUrl({ englishTitle: 'Not a story' }), null);
});

test('cover images are replaced between stories and removed when they fail to load', () => {
  const element = {
    children: [],
    querySelector() { return this.children[0] ?? null; },
    append(child) { this.children.push(child); },
    ownerDocument: {
      createElement: () => ({
        addEventListener(type, listener) { this[type] = listener; },
        remove() { element.children.splice(element.children.indexOf(this), 1); },
      }),
    },
  };
  applyCover(element, { englishTitle: 'Dracula' });
  applyCover(element, { englishTitle: 'Bluebeard' });
  assert.equal(element.children.length, 1);
  assert.match(element.children[0].src, /\/assets\/covers\/bluebeard\.jpg$/);
  element.children[0].error();
  assert.equal(element.children.length, 0);
  applyCover(element, { englishTitle: 'Dracula' });
  applyCover(element, { englishTitle: 'Merlin the Wizard' });
  assert.equal(element.children.length, 0);
});
