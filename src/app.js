import { booksForLanguage, LINES_PER_PAGE, lineAtPosition, linesOnPage, pageForLine, readSelectedStory, readState, saveState, sentenceReading, sentenceText, sentenceWords } from './core.js';
import { loadBook, loadCatalog } from './library.js';

const $ = selector => document.querySelector(selector);
const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const storyElement = $('#story');
const layout = $('.layout');
const languageSelect = $('#target-language-select');
const bookSelect = $('#book-select');
const libraryStatus = $('#library-status');
const libraryError = $('#library-error');
const libraryRetry = $('#library-retry');
const toggle = $('#pinyin-toggle');
const progress = $('#progress');
const warning = $('#storage-warning');
const lookup = $('#lookup');
const lookupStatus = $('#lookup-status');
const previousPage = $('#previous-page');
const nextPage = $('#next-page');
const tabs = [...document.querySelectorAll('[role="tab"]')];
const readingSpaceToggle = $('#reading-space-toggle');
const readingSpaceToggleLabel = $('#reading-space-toggle-label');
const readingSpaceToggleIcon = $('#reading-space-toggle-icon');
let selectedWord = null;
let readingSpaceCollapsed = false;
let storage;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}
let catalog = null;
let story = null;
const cache = new Map();
const positions = new Map();
const selectedBooks = new Map();
let currentLine = null;
let currentPage = 0;
let pageCount = 0;
let lines = [];
let scrollFrame = 0;
let restorePending = false;
let restoreToken = 0;
let lookupScrollPending = false;
let lookupScrollTimer;
let retryAction = null;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function updateReadingSpaceLayout() {
  const collapsed = readingSpaceCollapsed && !window.matchMedia('(max-width: 760px)').matches;
  layout.classList.toggle('intro-collapsed', collapsed);
  readingSpaceToggle.setAttribute('aria-expanded', String(!collapsed));
  readingSpaceToggle.setAttribute('aria-label', `${collapsed ? 'Show' : 'Hide'} your reading space`);
  readingSpaceToggleLabel.textContent = collapsed ? 'Show' : 'Hide';
  readingSpaceToggleIcon.textContent = collapsed ? '›' : '‹';
}

function persist() {
  if (!story) return;
  positions.set(story.id, currentLine);
  if (!saveState(storage, story.id, currentLine, toggle.checked, readingSpaceCollapsed)) warning.hidden = false;
}

function updateProgress() {
  const index = story.lines.findIndex(line => line.id === currentLine);
  progress.textContent = `${String(index + 1).padStart(2, '0')} / ${String(story.lines.length).padStart(2, '0')} LINES`;
}

function setTab(name, focus = false) {
  for (const tab of tabs) {
    const active = tab.id === `tab-${name}`;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    if (active && focus) tab.focus();
  }
}

function paragraph(className, text) {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

function closeLookup(restoreFocus = false) {
  const previous = selectedWord;
  lookup.hidden = true;
  if (previous) previous.setAttribute('aria-expanded', 'false');
  selectedWord = null;
  lookupStatus.textContent = 'Word details closed.';
  if (restoreFocus && previous) previous.focus();
}

function holdScrollTracking() {
  lookupScrollPending = true;
  clearTimeout(lookupScrollTimer);
  lookupScrollTimer = setTimeout(() => { lookupScrollPending = false; }, 250);
}

function positionLookupAbove(button) {
  const margin = 16;
  const panel = lookup.getBoundingClientRect();
  const selected = button.getBoundingClientRect();
  const visibleHeight = window.innerHeight - margin * 2;
  const combinedHeight = selected.bottom - panel.top;
  let targetTop;
  if (combinedHeight <= visibleHeight) {
    targetTop = Math.min(Math.max(panel.top, margin), window.innerHeight - margin - combinedHeight);
  } else if (panel.height <= visibleHeight) {
    targetTop = Math.min(Math.max(panel.top, margin), window.innerHeight - margin - panel.height);
  } else {
    targetTop = margin;
  }
  const scrollBy = panel.top - targetTop;
  if (Math.abs(scrollBy) > 1) window.scrollBy(0, scrollBy);
}

function openLookup(word, line, button, lineElement, keyboardActivated = false) {
  if (button === selectedWord) {
    closeLookup();
    return;
  }
  if (selectedWord) selectedWord.setAttribute('aria-expanded', 'false');
  selectedWord = button;
  button.setAttribute('aria-expanded', 'true');
  currentLine = line.id;
  updateProgress();
  persist();
  $('#lookup-title').textContent = word.text;
  $('#lookup-title').lang = story.language;
  $('#lookup-pinyin').textContent = word.pinyin || '';
  $('#lookup-pinyin').hidden = !story.hasPinyin;

  const wordPanel = $('#panel-word');
  wordPanel.replaceChildren(
    paragraph('panel-label', 'MEANING IN THIS STORY'),
    paragraph('meaning', word.meaning)
  );
  const sentencePanel = $('#panel-sentence');
  const words = sentenceWords(story, line);
  const original = paragraph('sentence-original', sentenceText(words));
  original.lang = story.language;
  sentencePanel.replaceChildren(paragraph('panel-label', 'FROM THE STORY'), original);
  if (story.hasPinyin) {
    const pinyin = paragraph('sentence-pinyin', sentenceReading(words));
    pinyin.lang = 'zh-Latn-pinyin';
    pinyin.hidden = !toggle.checked;
    sentencePanel.append(pinyin);
  }
  sentencePanel.append(paragraph('sentence-translation', line.translation));

  const characterPanel = $('#panel-characters');
  characterPanel.replaceChildren();
  if (story.characters) {
    characterPanel.append(paragraph('panel-label', 'CHARACTER BY CHARACTER'));
    for (const character of word.text) {
      const [pronunciation, meaning] = story.characters[character];
      const row = document.createElement('div');
      row.className = 'character-row';
      const glyph = document.createElement('strong');
      glyph.lang = story.language;
      glyph.textContent = character;
      const details = document.createElement('div');
      details.append(paragraph('character-pinyin', pronunciation), paragraph('character-meaning', meaning));
      row.append(glyph, details);
      characterPanel.append(row);
    }
  }
  setTab('word');
  lineElement.before(lookup);
  lookup.hidden = false;
  lookupStatus.textContent = `${word.text}: ${word.meaning}. Word details opened above this line.`;
  holdScrollTracking();
  if (keyboardActivated) $('#close-lookup').focus({ preventScroll: true });
  positionLookupAbove(button);
}

function renderStory() {
  if (lookup.parentElement === storyElement) document.body.append(lookup);
  storyElement.replaceChildren();
  storyElement.lang = story.language;
  storyElement.classList.toggle('show-pinyin', story.hasPinyin && toggle.checked);
  bookSelect.value = story.id;
  $('#story-language').textContent = story.languageLabel.toUpperCase();
  $('#story-title').textContent = story.title;
  $('#story-title').lang = story.language;
  $('#story-subtitle').textContent = story.englishTitle;
  $('#story-description').textContent = story.description;
  $('#story-level').textContent = story.levelLabel || 'BEGINNER · A0–A1';
  const reviewStatus = $('#story-review-status');
  reviewStatus.hidden = story.reviewStatus !== 'unreviewed-draft';
  if (!reviewStatus.hidden) {
    reviewStatus.textContent = 'UNREVIEWED DRAFT — Translations, word meanings, pinyin, and character notes may be inaccurate. Level not validated.';
  }
  $('#end-message').textContent = story.endMessage;
  $('#end-message').lang = story.language;
  $('#end-translation').textContent = story.endTranslation;
  $('#pinyin-control').hidden = !story.hasPinyin;
  $('#tab-characters').hidden = !story.characters;
  for (const line of story.lines) {
    const lineElement = document.createElement(line.type === 'heading' ? 'h3' : 'div');
    lineElement.className = line.type === 'heading' ? 'story-line story-heading' : 'story-line';
    lineElement.dataset.lineId = line.id;
    for (const word of line.words) {
      if (word.prefix) lineElement.append(document.createTextNode(word.prefix));
      if (!word.meaning) {
        const punctuation = document.createElement('span');
        punctuation.className = 'punctuation';
        punctuation.textContent = word.text;
        lineElement.append(punctuation);
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'story-word';
      button.setAttribute('aria-label', word.pinyin ? `${word.text}, ${word.pinyin}` : word.text);
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-controls', 'lookup');
      if (story.hasPinyin) {
        const ruby = document.createElement('ruby');
        ruby.append(document.createTextNode(word.text));
        const reading = document.createElement('rt');
        reading.textContent = word.pinyin;
        ruby.append(reading);
        button.append(ruby);
      } else {
        button.textContent = word.text;
      }
      button.addEventListener('click', event => openLookup(word, line, button, lineElement, event.detail === 0));
      lineElement.append(button);
    }
    storyElement.append(lineElement);
  }
  lines = [...storyElement.querySelectorAll('.story-line')];
  showPage();
}

function showPage() {
  const ids = new Set(linesOnPage(story, currentPage).map(line => line.id));
  for (const line of lines) line.hidden = !ids.has(line.dataset.lineId);
  previousPage.disabled = currentPage === 0;
  nextPage.disabled = currentPage === pageCount - 1;
  $('#page-status').textContent = `Page ${currentPage + 1} of ${pageCount}`;
  $('#end-mark').hidden = currentPage !== pageCount - 1;
  $('#book-end').hidden = currentPage !== pageCount - 1;
  updateProgress();
}

function moveToPage(page) {
  if (page < 0 || page >= pageCount) return;
  if (selectedWord) closeLookup();
  currentPage = page;
  currentLine = linesOnPage(story, currentPage)[0].id;
  showPage();
  persist();
  holdScrollTracking();
  storyElement.scrollIntoView({ block: 'start' });
}

toggle.addEventListener('change', () => {
  storyElement.classList.toggle('show-pinyin', story.hasPinyin && toggle.checked);
  const reading = $('#panel-sentence .sentence-pinyin');
  if (reading) reading.hidden = !toggle.checked;
  persist();
});
readingSpaceToggle.addEventListener('click', () => {
  readingSpaceCollapsed = !readingSpaceCollapsed;
  updateReadingSpaceLayout();
  persist();
});
window.addEventListener('resize', updateReadingSpaceLayout);
languageSelect.addEventListener('change', () => {
  selectLanguage(languageSelect.value);
});
bookSelect.addEventListener('change', () => {
  const entry = catalog.books.find(item => item.id === bookSelect.value && item.language === languageSelect.value);
  if (entry && entry.id !== story?.id) chooseBook(entry);
});
previousPage.addEventListener('click', () => {
  moveToPage(currentPage - 1);
  if (previousPage.disabled) nextPage.focus({ preventScroll: true });
});
nextPage.addEventListener('click', () => {
  moveToPage(currentPage + 1);
  if (nextPage.disabled) previousPage.focus({ preventScroll: true });
});
$('#close-lookup').addEventListener('click', () => closeLookup(true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !lookup.hidden && (lookup.contains(document.activeElement) || document.activeElement === selectedWord)) {
    event.preventDefault();
    closeLookup(true);
  }
});
tabs.forEach(tab => {
  tab.addEventListener('click', () => setTab(tab.id.slice(4)));
  tab.addEventListener('keydown', event => {
    const visibleTabs = tabs.filter(item => !item.hidden);
    const index = visibleTabs.indexOf(tab);
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % visibleTabs.length;
    else if (event.key === 'ArrowLeft') next = (index + visibleTabs.length - 1) % visibleTabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = visibleTabs.length - 1;
    else return;
    event.preventDefault();
    setTab(visibleTabs[next].id.slice(4), true);
  });
});

function recordVisibleLine() {
  scrollFrame = 0;
  if (!story || $('#book-content').hidden || restorePending || lookupScrollPending) return;
  const visibleLines = lines.filter(line => !line.hidden);
  const positions = visibleLines.map(line => line.getBoundingClientRect().top + window.scrollY);
  const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const index = lineAtPosition(positions, window.scrollY + window.innerHeight * 0.35, atBottom);
  const next = visibleLines[index].dataset.lineId;
  if (next !== currentLine) {
    currentLine = next;
    updateProgress();
    persist();
  }
}

window.addEventListener('scroll', () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(recordVisibleLine);
}, { passive: true });

for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
  window.addEventListener(event, () => { lookupScrollPending = false; }, { passive: true });
}

$('#restart').addEventListener('click', () => {
  moveToPage(0);
  lines[0].querySelector('.story-word').focus({ preventScroll: true });
});

function restorePosition() {
  const token = ++restoreToken;
  restorePending = true;
  requestAnimationFrame(() => {
    if (token !== restoreToken) return;
    const line = lines[story.lines.findIndex(item => item.id === currentLine)];
    window.scrollTo(0, line.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.35 + 2);
    setTimeout(() => { if (token === restoreToken) restorePending = false; }, 250);
  });
}
function startLoading(message) {
  languageSelect.disabled = true;
  bookSelect.disabled = true;
  libraryStatus.hidden = false;
  libraryStatus.textContent = message;
  libraryError.hidden = true;
  libraryRetry.hidden = true;
}

function showLibraryError(error, retry) {
  console.error(error);
  libraryStatus.hidden = true;
  libraryError.hidden = false;
  libraryError.textContent = `${error.message}${story && !$('#book-content').hidden ? ' The current book is unchanged.' : ''}`;
  libraryRetry.hidden = false;
  retryAction = retry;
  languageSelect.disabled = !catalog;
  bookSelect.disabled = !catalog || !bookSelect.options.length;
  if (story && story.language === languageSelect.value) bookSelect.value = story.id;
}

async function chooseBook(entry) {
  bookSelect.value = entry.id;
  startLoading(`Loading ${entry.englishTitle}…`);
  let nextStory = cache.get(entry.id);
  try {
    if (!nextStory) {
      nextStory = await loadBook(catalogUrl, entry);
      cache.set(entry.id, nextStory);
    }
  } catch (error) {
    showLibraryError(error, () => chooseBook(entry));
    return;
  }
  const first = !story;
  if (story) persist();
  const state = readState(storage, nextStory);
  if (first) {
    toggle.checked = state.pinyin;
    readingSpaceCollapsed = state.readingSpaceCollapsed;
    updateReadingSpaceLayout();
    readingSpaceToggle.hidden = false;
    warning.hidden = state.available;
  }
  if (selectedWord) closeLookup();
  restoreToken++;
  restorePending = false;
  holdScrollTracking();
  story = nextStory;
  selectedBooks.set(story.language, story.id);
  currentLine = positions.get(story.id) || state.lineId;
  currentPage = pageForLine(story, currentLine);
  pageCount = Math.ceil(story.lines.length / LINES_PER_PAGE);
  renderStory();
  $('#book-content').hidden = false;
  $('#reader-footer').hidden = false;
  languageSelect.disabled = false;
  bookSelect.disabled = false;
  libraryStatus.hidden = true;
  libraryError.hidden = true;
  libraryRetry.hidden = true;
  if (!first) persist();
  if (currentLine !== story.lines[0].id) restorePosition();
}

function selectLanguage(language) {
  if (story && !$('#book-content').hidden) persist();
  if (selectedWord) closeLookup();
  restoreToken++;
  restorePending = false;
  const books = booksForLanguage(catalog.books, language);
  bookSelect.replaceChildren();
  for (const entry of books) {
    const option = document.createElement('option');
    option.value = entry.id;
    option.textContent = entry.englishTitle;
    bookSelect.append(option);
  }
  libraryError.hidden = true;
  libraryRetry.hidden = true;
  if (!story || story.language !== language) {
    $('#book-content').hidden = true;
    $('#reader-footer').hidden = true;
  }
  if (!books.length) {
    bookSelect.disabled = true;
    libraryStatus.textContent = `No ${language === 'ga' ? 'Irish' : 'Chinese'} stories are available yet.`;
    libraryStatus.hidden = false;
    return;
  }
  const previous = selectedBooks.get(language);
  const entry = books.find(book => book.id === previous) || readSelectedStory(storage, books);
  chooseBook(entry);
}

async function initializeLibrary() {
  startLoading('Loading the library…');
  try {
    catalog = await loadCatalog(catalogUrl);
  } catch (error) {
    showLibraryError(error, initializeLibrary);
    return;
  }
  languageSelect.disabled = false;
  languageSelect.value = readSelectedStory(storage, catalog.books).language;
  selectLanguage(languageSelect.value);
}

libraryRetry.addEventListener('click', () => {
  if (retryAction) retryAction();
});
initializeLibrary();
