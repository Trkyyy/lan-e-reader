import * as fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateBook, validateCatalog } from '../src/content-validation.js';

const usage = `Usage: node scripts/import-book.js <source-directory> [--id <replacement-id>]

The source directory must contain book.json and catalog.json. Only ga and
zh-Hans reader books are supported. Input text and annotations are not edited.
Validation is structural; it does not establish linguistic review or level.`;

async function readJson(file, label, io) {
  let contents;
  try {
    contents = await io.readFile(file, 'utf8');
  } catch (error) {
    throw new Error(`Cannot read ${label} (${file}): ${error.message}`);
  }
  try {
    return JSON.parse(contents.replace(/^\uFEFF/u, ''));
  } catch (error) {
    throw new Error(`Invalid JSON in ${label} (${file}): ${error.message}`);
  }
}

function prepareBook(book, entry, replacementId) {
  if (!book || typeof book !== 'object' || Array.isArray(book) ||
      !entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error('Book and catalog entry must be objects');
  }
  for (const field of ['id', 'version', 'language', 'languageLabel', 'title', 'englishTitle']) {
    if (typeof entry[field] !== 'string' || entry[field] !== book[field]) {
      throw new Error(`Source book and catalog entry ${field} do not match`);
    }
  }
  if (entry.file !== `books/${entry.id}/v${entry.version}.json`) {
    throw new Error('Source catalog entry has an invalid book path');
  }
  const id = replacementId === undefined ? entry.id : replacementId;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(id)) {
    throw new Error(`Invalid book id "${id}"; supply an ASCII slug with --id`);
  }
  if (!['ga', 'zh-Hans'].includes(entry.language)) {
    throw new Error('Only ga and zh-Hans books can be imported');
  }
  if (book.hasPinyin !== (entry.language === 'zh-Hans')) {
    throw new Error('Chinese books require pinyin; Irish books must not have pinyin');
  }
  if (entry.language === 'ga' && book.characters !== undefined) {
    throw new Error('Irish books must omit characters; character notes are only used for Chinese');
  }
  const outputEntry = { ...entry, id, file: `books/${id}/v${entry.version}.json` };
  const outputBook = { ...book, id };
  validateBook(outputBook, outputEntry);
  for (const line of outputBook.lines) {
    if (line.text !== undefined &&
        (typeof line.text !== 'string' || line.words.map(word => (word.prefix || '') + word.text).join('') !== line.text)) {
      throw new Error(`${line.id}: text does not match reconstructed words`);
    }
    for (const [index, word] of line.words.entries()) {
      const punctuation = /^[\p{P}\p{S}]+$/u.test(word.text);
      if (punctuation && word.meaning) {
        throw new Error(`${line.id}: punctuation "${word.text}" must not have a meaning`);
      }
      if (entry.language === 'ga' && index && !punctuation && !word.prefix) {
        const previous = line.words[index - 1].text;
        if (!/^[([{“‘«‹'"-]$/u.test(previous) &&
            !/['’‐‑-]$/u.test(previous) && !/^['’‐‑-]/u.test(word.text)) {
          throw new Error(`${line.id}: missing space prefix before "${word.text}"`);
        }
      }
    }
  }
  return { book: outputBook, entry: outputEntry };
}

async function writeTemporary(file, data, temporary, io) {
  const handle = await io.open(file, 'wx');
  temporary.add(file);
  try {
    await handle.writeFile(data, 'utf8');
  } finally {
    await handle.close();
  }
}

export async function importBook({ sourceDir, contentDir, replacementId }, io = fs) {
  const lockPath = path.join(contentDir, '.import-book.lock');
  let lock;
  try {
    lock = await io.open(lockPath, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Another import may be running; lock exists: ${lockPath}`);
    throw new Error(`Cannot create import lock: ${error.message}`);
  }

  const temporary = new Set();
  const cleanupErrors = [];
  let target;
  let directory;
  let createdDirectory = false;
  let installed = false;
  let committed = false;
  let result;
  let failure;
  const cleanup = async (label, action) => {
    try { await action(); } catch (error) { cleanupErrors.push(`${label}: ${error.message}`); }
  };
  try {
    const catalogPath = path.join(contentDir, 'catalog.v1.json');
    const book = await readJson(path.join(sourceDir, 'book.json'), 'book.json', io);
    const entry = await readJson(path.join(sourceDir, 'catalog.json'), 'catalog.json', io);
    const catalogText = await io.readFile(catalogPath, 'utf8');
    let catalog;
    try { catalog = validateCatalog(JSON.parse(catalogText.replace(/^\uFEFF/u, ''))); }
    catch (error) { throw new Error(`Invalid existing catalog: ${error.message}`); }
    const prepared = prepareBook(book, entry, replacementId);
    validateCatalog({ ...catalog, books: [...catalog.books, prepared.entry] });
    directory = path.join(contentDir, 'books', prepared.entry.id);
    target = path.join(directory, `v${prepared.entry.version}.json`);
    try {
      await io.lstat(target);
      throw new Error(`Target book already exists: ${target}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    try {
      await io.mkdir(directory);
      createdDirectory = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (!(await io.lstat(directory)).isDirectory()) throw new Error(`Book directory is not a directory: ${directory}`);
    }
    const suffix = `${process.pid}-${Date.now()}`;
    const bookTemp = path.join(directory, `.import-${suffix}.tmp`);
    const catalogTemp = path.join(contentDir, `.catalog-${suffix}.tmp`);
    await writeTemporary(bookTemp, `${JSON.stringify(prepared.book, null, 2)}\n`, temporary, io);
    const updatedCatalog = { ...catalog, books: [...catalog.books, prepared.entry] };
    await writeTemporary(catalogTemp, `${JSON.stringify(updatedCatalog, null, 2)}\n`, temporary, io);
    if (await io.readFile(catalogPath, 'utf8') !== catalogText) {
      throw new Error('Catalog changed during import; no book was added');
    }
    await io.link(bookTemp, target);
    installed = true;
    await io.unlink(bookTemp);
    temporary.delete(bookTemp);
    if (await io.readFile(catalogPath, 'utf8') !== catalogText) {
      throw new Error('Catalog changed during import; no book was added');
    }
    await io.rename(catalogTemp, catalogPath);
    temporary.delete(catalogTemp);
    committed = true;
    result = prepared.entry;
  } catch (error) {
    failure = error;
  } finally {
    if (installed && !committed) await cleanup('Cannot remove incomplete book', () => io.unlink(target));
    for (const file of temporary) await cleanup(`Cannot remove temporary file ${file}`, () => io.unlink(file));
    if (createdDirectory && !committed) await cleanup('Cannot remove empty book directory', () => io.rmdir(directory));
    await cleanup('Cannot close import lock', () => lock.close());
    await cleanup(`Cannot remove import lock ${lockPath}`, () => io.unlink(lockPath));
  }
  if (cleanupErrors.length) {
    const status = committed ? 'Import completed, but cleanup failed' : `Import failed: ${failure?.message || 'cleanup error'}`;
    throw new Error(`${status}. ${cleanupErrors.join('; ')}`);
  }
  if (failure) throw failure;
  return result;
}

async function main(args) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
    console.log(usage);
    return;
  }
  if ((args.length !== 1 && args.length !== 3) || args[0].startsWith('-') ||
      (args.length === 3 && (args[1] !== '--id' || !args[2] || args[2].startsWith('-')))) {
    throw new Error(usage);
  }
  const contentDir = fileURLToPath(new URL('../content/', import.meta.url));
  const entry = await importBook({ sourceDir: path.resolve(args[0]), contentDir, replacementId: args[2] });
  console.log(`Imported ${entry.id} v${entry.version} (${entry.file}).`);
  console.log('Structural validation only; linguistic review and proficiency validation are not established.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(`Import failed: ${error.message}`);
    process.exitCode = 1;
  });
}
