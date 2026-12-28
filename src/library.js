import { validateBook, validateCatalog } from './content-validation.js';

async function readJson(url, fetcher) {
  let response;
  try {
    response = await fetcher(url, { cache: 'no-cache' });
  } catch (error) {
    throw new Error(`Network request failed: ${error.message}`);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  try {
    return await response.json();
  } catch (error) {
    throw new Error(`Invalid JSON: ${error.message}`);
  }
}

export async function loadCatalog(url, fetcher = fetch) {
  try {
    return validateCatalog(await readJson(url, fetcher));
  } catch (error) {
    throw new Error(`Catalog could not be loaded: ${error.message}`);
  }
}

export async function loadBook(catalogUrl, entry, fetcher = fetch) {
  try {
    validateCatalog({ schemaVersion: 1, books: [entry] });
    const url = new URL(entry.file, catalogUrl);
    return validateBook(await readJson(url, fetcher), entry);
  } catch (error) {
    throw new Error(`Book could not be loaded: ${error.message}`);
  }
}
