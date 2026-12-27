export const STORAGE_KEY = 'little-lantern:reader:v1';

export function readState(storage, story) {
  try {
    const saved = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    return {
      pinyin: saved.pinyin === true,
      lineId: saved.storyId === story.id && story.lines.some(line => line.id === saved.lineId)
        ? saved.lineId : story.lines[0].id,
      available: true
    };
  } catch {
    return { pinyin: false, lineId: story.lines[0].id, available: false };
  }
}

export function saveState(storage, storyId, lineId, pinyin) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ storyId, lineId, pinyin }));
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
