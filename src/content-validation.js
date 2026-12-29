function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function checkEntry(entry, label) {
  requireValue(isObject(entry), `${label} must be an object`);
  requireValue(typeof entry.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id), `${label} has an invalid id`);
  requireValue(typeof entry.version === 'string' && /^\d+\.\d+\.\d+$/.test(entry.version), `${label} has an invalid version`);
  requireValue(entry.file === `books/${entry.id}/v${entry.version}.json`, `${label} has an invalid book path`);
  for (const field of ['language', 'languageLabel', 'title', 'englishTitle']) {
    requireValue(text(entry[field]), `${label}.${field} must be nonempty text`);
  }
  requireValue(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(entry.language), `${label} has an invalid language tag`);
}

export function validateCatalog(catalog) {
  requireValue(isObject(catalog) && catalog.schemaVersion === 1, 'Catalog must use schemaVersion 1');
  requireValue(Array.isArray(catalog.books) && catalog.books.length > 0, 'Catalog must contain at least one book');
  const ids = new Set();
  for (const [index, entry] of catalog.books.entries()) {
    checkEntry(entry, `books[${index}]`);
    requireValue(!ids.has(entry.id), `Duplicate book id: ${entry.id}`);
    ids.add(entry.id);
  }
  return catalog;
}

export function validateBook(book, entry) {
  checkEntry(entry, 'Catalog entry');
  requireValue(isObject(book) && book.schemaVersion === 1, 'Book must use schemaVersion 1');
  for (const field of ['id', 'version', 'language', 'languageLabel', 'title', 'englishTitle']) {
    requireValue(book[field] === entry[field], `Book ${field} does not match the catalog`);
  }
  requireValue(text(book.description), 'Book description must be nonempty text');
  for (const field of ['endMessage', 'endTranslation']) {
    requireValue(typeof book[field] === 'string', `Book ${field} must be text`);
  }
  if (book.reviewStatus !== undefined) {
    requireValue(['reviewed', 'unreviewed-draft'].includes(book.reviewStatus), 'Book reviewStatus must be reviewed or unreviewed-draft');
  }
  if (book.levelLabel !== undefined) requireValue(text(book.levelLabel), 'Book levelLabel must be nonempty text');
  requireValue(typeof book.hasPinyin === 'boolean', 'Book hasPinyin must be a boolean');
  requireValue(isObject(book.provenance), 'Book provenance must be an object');
  for (const field of ['source', 'review']) {
    requireValue(text(book.provenance[field]), `Book provenance.${field} must be nonempty text`);
  }
  if (book.language.startsWith('zh')) {
    requireValue(isObject(book.characters), 'Chinese books require character details');
  }
  if (book.characters !== undefined) {
    requireValue(isObject(book.characters), 'Book characters must be an object');
    for (const [character, details] of Object.entries(book.characters)) {
      requireValue([...character].length === 1 && Array.isArray(details) && details.length === 2 && details.every(text), `Invalid character details: ${character}`);
    }
  }
  requireValue(Array.isArray(book.lines) && book.lines.length > 0, 'Book must contain lines');
  const ids = new Set();
  for (const [index, line] of book.lines.entries()) {
    const label = `lines[${index}]`;
    requireValue(isObject(line), `${label} must be an object`);
    requireValue(typeof line.id === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(line.id), `${label} has an invalid id`);
    requireValue(line.type === undefined || line.type === 'heading', `${label} has an invalid type`);
    requireValue(line.sourcePassageId === undefined || (typeof line.sourcePassageId === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(line.sourcePassageId)), `${label} has an invalid source passage id`);
    requireValue(!ids.has(line.id), `Duplicate line id: ${line.id}`);
    ids.add(line.id);
    requireValue(text(line.translation), `${label} requires a translation`);
    requireValue(Array.isArray(line.words) && line.words.length > 0, `${label} requires words`);
    let hasWord = false;
    for (const [wordIndex, word] of line.words.entries()) {
      const wordLabel = `${label}.words[${wordIndex}]`;
      requireValue(isObject(word) && text(word.text), `${wordLabel} requires text`);
      requireValue(word.prefix === undefined || (typeof word.prefix === 'string' && /^[ \u00a0]*$/u.test(word.prefix)), `${wordLabel} has an invalid prefix`);
      if (text(word.meaning)) {
        hasWord = true;
        if (book.hasPinyin) requireValue(text(word.pinyin), `${wordLabel} requires contextual pinyin`);
        else requireValue(word.pinyin === undefined || word.pinyin === '', `${wordLabel} cannot have pinyin`);
        if (book.characters) {
          for (const character of word.text) {
            requireValue(Object.prototype.hasOwnProperty.call(book.characters, character), `${wordLabel} is missing character details for ${character}`);
          }
        }
      } else {
        requireValue((word.meaning === undefined || word.meaning === '') && /^[\p{P}\p{S}]+$/u.test(word.text), `${wordLabel} requires a meaning`);
        requireValue(word.pinyin === undefined || word.pinyin === '', `${wordLabel} punctuation cannot have pinyin`);
      }
    }
    requireValue(hasWord, `${label} requires at least one annotated word`);
  }
  for (const line of book.lines) {
    if (line.sentenceLineIds !== undefined) {
      requireValue(Array.isArray(line.sentenceLineIds) && line.sentenceLineIds.length > 0 && line.sentenceLineIds.includes(line.id), `${line.id} has invalid sentence line ids`);
      const indices = line.sentenceLineIds.map(id => book.lines.findIndex(item => item.id === id));
      requireValue(indices.every((index, i) => index >= 0 && (i === 0 || index > indices[i - 1])), `${line.id} references missing or unordered sentence lines`);
      requireValue(indices.every(index => book.lines[index].translation === line.translation), `${line.id} has inconsistent sentence translations`);
    }
  }
  if (book.lineIdAliases !== undefined) {
    requireValue(isObject(book.lineIdAliases), 'Book lineIdAliases must be an object');
    for (const [oldId, newId] of Object.entries(book.lineIdAliases)) {
      requireValue(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(oldId) && !ids.has(oldId), `Invalid previous line id: ${oldId}`);
      requireValue(typeof newId === 'string' && ids.has(newId), `Invalid replacement line id for ${oldId}`);
    }
  }
  return book;
}
