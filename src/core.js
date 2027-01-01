export const STORAGE_KEY = 'little-lantern:reader:v1';
export function booksForLanguage(books, language) {
  return books.filter(book => book.language === language);
}

export function pageForPosition(pages, lineId, wordOffset = 0) {
  for (let page = 0; page < pages.length; page++) {
    if (pages[page].some(part => part.line.id === lineId &&
      wordOffset >= part.start && wordOffset < part.end)) return page;
  }
  return Math.max(0, pages.findIndex(parts => parts.some(part => part.line.id === lineId)));
}

export function columnPageCount(scrollWidth, contentWidth, horizontalPadding, gap) {
  return Math.max(1, Math.ceil((scrollWidth - horizontalPadding + gap) / (contentWidth + gap)));
}

export function paginateLines(lines, fits) {
  const pages = [];
  let page = [];
  for (const line of lines) {
    const count = wordGroups(line.words).length;
    const whole = { line, start: 0, end: count };
    if (fits([...page, whole])) {
      page.push(whole);
      continue;
    }
    if (page.length) {
      pages.push(page);
      page = [];
      if (fits([whole])) {
        page.push(whole);
        continue;
      }
    }
    let start = 0;
    while (start < count) {
      let end = start + 1;
      const oversized = !fits([{ line, start, end }]);
      while (!oversized && end < count && fits([{ line, start, end: end + 1 }])) end++;
      page.push({ line, start, end, oversized });
      start = end;
      if (start < count) {
        pages.push(page);
        page = [];
      }
    }
  }
  if (page.length) pages.push(page);
  return pages;
}

export function sentenceWords(story, line) {
  if (!line.sentenceLineIds) return line.words;
  return line.sentenceLineIds.flatMap(id => {
    const part = story.lines.find(item => item.id === id);
    if (!part) throw new Error(`Unknown sentence line: ${id}`);
    return part.words;
  });
}

export function sentenceText(words) {
  return words.map(word => (word.prefix || '') + word.text).join('');
}

export function wordGroups(words) {
  const groups = [];
  for (const word of words) {
    const previous = groups[groups.length - 1];
    if (!word.meaning && !word.prefix && /^[，。！？、；：,.!?;:%…）】」』》〉”’)\]}]+$/u.test(word.text) &&
        previous?.some(item => item.meaning)) {
      previous.push(word);
    } else {
      groups.push([word]);
    }
  }
  return groups;
}

export function sentenceReading(words) {
  return words.map(word => word.pinyin || word.text).join(' ')
    .replace(/\s+([，。！？、；：”])/gu, '$1')
    .replace(/“\s+/gu, '“');
}

export function readSelectedStory(storage, stories) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    return stories.find(story => story.id === saved.storyId) || stories[0];
  } catch {
    return stories[0];
  }
}

export function readContinueStory(storage, stories) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    const positions = saved.positions && typeof saved.positions === 'object' && !Array.isArray(saved.positions)
      ? saved.positions : {};
    const ids = [...Object.keys(positions).reverse()];
    if (typeof saved.storyId === 'string') {
      const position = positions[saved.storyId] || saved.lineId;
      if (typeof position === 'string' && position) ids.unshift(saved.storyId);
    }
    return ids.map(id => stories.find(story => story.id === id && (
      (typeof positions[id] === 'string' && positions[id]) ||
      (id === saved.storyId && typeof saved.lineId === 'string' && saved.lineId)
    ))).find(Boolean) || null;
  } catch {
    return null;
  }
}

export function resolveSavedLine(story, position) {
  if (typeof position !== 'string') return null;
  const alias = story.lineIdAliases && Object.prototype.hasOwnProperty.call(story.lineIdAliases, position)
    ? story.lineIdAliases[position] : position;
  return story.lines.some(line => line.id === alias) ? alias : null;
}

export function readSavedLine(storage, story) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    const position = saved.positions?.[story.id] || (saved.storyId === story.id ? saved.lineId : null);
    return resolveSavedLine(story, position);
  } catch {
    return null;
  }
}

export function readSavedOffset(storage, story, lineId) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    const offset = saved.positionOffsets?.[story.id];
    const position = saved.positions?.[story.id] || (saved.storyId === story.id ? saved.lineId : null);
    const line = story.lines.find(item => item.id === lineId);
    return position === lineId && line && Number.isInteger(offset) && offset >= 0 && offset < wordGroups(line.words).length ? offset : 0;
  } catch {
    return 0;
  }
}

export function readState(storage, story) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    const position = saved.positions?.[story.id] || (saved.storyId === story.id ? saved.lineId : null);
    return {
      pinyin: saved.pinyin === true,
      readingSpaceCollapsed: saved.readingSpaceCollapsed === true,
      lineId: resolveSavedLine(story, position) || story.lines[0].id,
      available: true
    };
  } catch {
    return { pinyin: false, readingSpaceCollapsed: false, lineId: story.lines[0].id, available: false };
  }
}

export function saveState(storage, storyId, lineId, pinyin, readingSpaceCollapsed = false, wordOffset = 0) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    const positions = saved.positions && typeof saved.positions === 'object' && !Array.isArray(saved.positions)
      ? { ...saved.positions } : {};
    if (typeof saved.storyId === 'string' && typeof saved.lineId === 'string' && !positions[saved.storyId]) {
      positions[saved.storyId] = saved.lineId;
    }
    delete positions[storyId];
    positions[storyId] = lineId;
    const positionOffsets = saved.positionOffsets && typeof saved.positionOffsets === 'object' && !Array.isArray(saved.positionOffsets)
      ? { ...saved.positionOffsets } : {};
    positionOffsets[storyId] = Number.isInteger(wordOffset) && wordOffset >= 0 ? wordOffset : 0;
    storage.setItem(STORAGE_KEY, JSON.stringify({ storyId, lineId, pinyin, readingSpaceCollapsed, positions, positionOffsets }));
    return true;
  } catch {
    return false;
  }
}
