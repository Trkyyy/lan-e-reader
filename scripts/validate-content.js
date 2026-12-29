import { readFile, readdir } from 'node:fs/promises';
import { validateBook, validateCatalog } from '../src/content-validation.js';

const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);

try {
  const catalog = validateCatalog(JSON.parse(await readFile(catalogUrl, 'utf8')));
  const booksUrl = new URL('books/', catalogUrl);
  const seen = new Set();
  for (const directory of await readdir(booksUrl, { withFileTypes: true })) {
    if (!directory.isDirectory()) throw new Error(`Unexpected item in books: ${directory.name}`);
    if (directory.name === 'raw') continue;
    const directoryUrl = new URL(`${directory.name}/`, booksUrl);
    for (const file of await readdir(directoryUrl, { withFileTypes: true })) {
      if (!file.isFile()) throw new Error(`Unexpected item in ${directory.name}: ${file.name}`);
      const path = `books/${directory.name}/${file.name}`;
      const book = JSON.parse(await readFile(new URL(file.name, directoryUrl), 'utf8'));
      const entry = catalog.books.find(item => item.file === path) || {
        id: book.id, version: book.version, file: path, language: book.language,
        languageLabel: book.languageLabel, title: book.title, englishTitle: book.englishTitle
      };
      validateBook(book, entry);
      seen.add(path);
      console.log(`Validated ${entry.id} v${entry.version}`);
    }
  }
  for (const entry of catalog.books) {
    if (!seen.has(entry.file)) throw new Error(`Catalog book is missing: ${entry.file}`);
  }
} catch (error) {
  console.error(`Content validation failed: ${error.message}`);
  process.exitCode = 1;
}
