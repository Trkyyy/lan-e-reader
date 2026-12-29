import { loadBook, loadCatalog } from './library.js';
import { formatStory } from './story-export.js';

export function initStoryDetails({ document, catalogUrl, fetcher, clipboard }) {
  const storySelect = document.getElementById('story');
  const formatSelect = document.getElementById('format');
  const output = document.getElementById('output');
  const copy = document.getElementById('copy');
  const status = document.getElementById('status');
  const error = document.getElementById('error');
  const retry = document.getElementById('retry');
  const review = document.getElementById('review-notice');
  let catalog;
  let book;
  let request = 0;
  let retryAction;

  function clearError() {
    error.hidden = true;
    error.textContent = '';
    retry.hidden = true;
    retryAction = null;
  }

  function fail(message, action) {
    status.textContent = '';
    error.textContent = message;
    error.hidden = false;
    retryAction = action;
    retry.hidden = !action;
  }

  function clearOutput() {
    book = null;
    output.value = '';
    copy.disabled = true;
    formatSelect.disabled = true;
    review.hidden = true;
    review.textContent = '';
  }

  function updateOutput() {
    if (!book) return;
    output.value = formatStory(book, formatSelect.value);
    copy.disabled = false;
    status.textContent = 'Text ready to copy.';
    clearError();
  }

  async function reloadCatalog() {
    const current = ++request;
    clearError();
    clearOutput();
    storySelect.disabled = true;
    status.textContent = 'Loading the catalog…';
    try {
      const loaded = await loadCatalog(catalogUrl, fetcher);
      if (current !== request) return;
      catalog = loaded;
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = 'Select a story';
      const options = catalog.books.map(entry => {
        const option = document.createElement('option');
        option.value = entry.id;
        option.textContent = `${entry.englishTitle} — ${entry.title}`;
        return option;
      });
      storySelect.replaceChildren(placeholder, ...options);
      storySelect.value = '';
      storySelect.disabled = false;
      status.textContent = 'Choose a story to export.';
    } catch (reason) {
      if (current !== request) return;
      fail(reason.message, reloadCatalog);
    }
  }

  async function loadSelection() {
    const current = ++request;
    clearError();
    clearOutput();
    const entry = catalog?.books.find(item => item.id === storySelect.value);
    if (!entry) {
      status.textContent = 'Choose a story to export.';
      return;
    }
    status.textContent = 'Loading story…';
    try {
      const loaded = await loadBook(catalogUrl, entry, fetcher);
      if (current !== request) return;
      book = loaded;
      formatSelect.disabled = false;
      if (book.reviewStatus === 'unreviewed-draft') {
        review.textContent = 'Unreviewed draft: translations and annotations may be inaccurate.';
        review.hidden = false;
      }
      updateOutput();
    } catch (reason) {
      if (current !== request) return;
      fail(reason.message, loadSelection);
    }
  }

  async function copyOutput() {
    if (!book || !output.value) return;
    const current = request;
    const text = output.value;
    try {
      if (!clipboard?.writeText) throw new Error('Clipboard access is unavailable.');
      await clipboard.writeText(text);
      if (current !== request || text !== output.value) return;
      clearError();
      status.textContent = 'Copied to clipboard.';
    } catch (reason) {
      if (current !== request || text !== output.value) return;
      fail(`Could not copy: ${reason.message} Select and copy the text manually.`);
    }
  }

  storySelect.addEventListener('change', loadSelection);
  formatSelect.addEventListener('change', updateOutput);
  copy.addEventListener('click', copyOutput);
  retry.addEventListener('click', () => retryAction?.());

  return { ready: reloadCatalog(), reloadCatalog, loadSelection, copyOutput };
}
