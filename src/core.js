export const STORAGE_KEY = 'little-lantern:reader:v1';
export const LINES_PER_PAGE = 6;

export function booksForLanguage(books, language) {
  return books.filter(book => book.language === language);
}

export function pageForLine(story, lineId) {
  const index = story.lines.findIndex(line => line.id === lineId);
  return Math.floor(Math.max(index, 0) / LINES_PER_PAGE);
}

export function linesOnPage(story, page) {
  const start = page * LINES_PER_PAGE;
  return story.lines.slice(start, start + LINES_PER_PAGE);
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

export function readState(storage, story) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    const position = saved.positions?.[story.id] || (saved.storyId === story.id ? saved.lineId : null);
    return {
      pinyin: saved.pinyin === true,
      readingSpaceCollapsed: saved.readingSpaceCollapsed === true,
      lineId: story.lines.some(line => line.id === position) ? position : story.lines[0].id,
      available: true
    };
  } catch {
    return { pinyin: false, readingSpaceCollapsed: false, lineId: story.lines[0].id, available: false };
  }
}

export function saveState(storage, storyId, lineId, pinyin, readingSpaceCollapsed = false) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    const positions = saved.positions && typeof saved.positions === 'object' && !Array.isArray(saved.positions)
      ? { ...saved.positions } : {};
    if (typeof saved.storyId === 'string' && typeof saved.lineId === 'string' && !positions[saved.storyId]) {
      positions[saved.storyId] = saved.lineId;
    }
    positions[storyId] = lineId;
    storage.setItem(STORAGE_KEY, JSON.stringify({ storyId, lineId, pinyin, readingSpaceCollapsed, positions }));
    return true;
  } catch {
    return false;
  }
}

export function lineAtPosition(positions, target, atBottom = false) {
  if (atBottom) return positions.length - 1;
  let index = 0;
  for (let i = 1; i < positions.length; i++) {
    if (positions[i] > target) break;
    index = i;
  }
  return index;
}
