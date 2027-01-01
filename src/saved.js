export const SAVED_KEY = 'middle-reader:saved:v1';

function validItem(item) {
  return item && typeof item === 'object' &&
    ['word', 'character'].includes(item.kind) &&
    ['zh-Hans', 'ga'].includes(item.language) &&
    ['text', 'meaning', 'bookId', 'bookTitle', 'lineId', 'sentence', 'translation']
      .every(key => typeof item[key] === 'string' && item[key].trim()) &&
    (item.bookVersion === undefined || typeof item.bookVersion === 'string') &&
    (item.reviewStatus === undefined || typeof item.reviewStatus === 'string') &&
    typeof item.pinyin === 'string' &&
    Number.isInteger(item.wordOffset) && item.wordOffset >= 0;
}

export function sameItem(a, b) {
  return a.kind === b.kind && a.language === b.language && a.text === b.text;
}

export function readSavedItems(storage) {
  if (!storage) throw new Error('Browser storage is unavailable.');
  const raw = storage.getItem(SAVED_KEY);
  if (raw === null) return [];
  let items;
  try {
    items = JSON.parse(raw);
  } catch {
    throw new Error('Saved items could not be read. Existing data was not changed.');
  }
  if (!Array.isArray(items) || !items.every(validItem)) {
    throw new Error('Saved items are in an unsupported format. Existing data was not changed.');
  }
  return items;
}

export function toggleSavedItem(storage, item) {
  if (!validItem(item)) throw new Error('This item cannot be saved because its details are incomplete.');
  const items = readSavedItems(storage);
  const exists = items.some(saved => sameItem(saved, item));
  const updated = exists ? items.filter(saved => !sameItem(saved, item)) : [...items, item];
  storage.setItem(SAVED_KEY, JSON.stringify(updated));
  return !exists;
}
