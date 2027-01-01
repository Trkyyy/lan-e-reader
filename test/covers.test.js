import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyCover, coverUrl } from '../src/covers.js';

const catalog = JSON.parse(await readFile(new URL('../content/catalog.v1.json', import.meta.url), 'utf8'));

test('every catalog story resolves to an existing cover image', async () => {
  for (const book of catalog.books) {
    const url = coverUrl(book);
    assert.ok(url, `${book.id} has no cover`);
    const bytes = await readFile(new URL(url));
    const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const png = bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    assert.ok(jpeg || png, `${book.id} is not a JPEG or PNG`);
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
  applyCover(element, { englishTitle: 'Not a story' });
  assert.equal(element.children.length, 0);
});
