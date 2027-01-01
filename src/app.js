import { booksForLanguage, columnPageCount, pageForPosition, paginateLines, readContinueStory, readSavedLine, readSavedOffset, readSelectedStory, readState, resolveSavedLine, saveState, sentenceReading, sentenceText, sentenceWords, wordGroups } from './core.js?v=3';
import { applyCover } from './covers.js';
import { loadBook, loadCatalog } from './library.js';
import { readSavedItems, sameItem, SAVED_KEY, toggleSavedItem } from './saved.js';

const $ = selector => document.querySelector(selector);
const catalogUrl = new URL('../content/catalog.v1.json', import.meta.url);
const storyElement = $('#story');
const home = $('#home');
const savedPage = $('#saved');
const details = $('#details');
const reader = $('#reader');
const languageControl = $('#target-language');
const languageInputs = [...languageControl.querySelectorAll('input')];
const selectedLanguage = () => languageInputs.find(input => input.checked).value;
const bookShelf = $('#book-shelf');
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
const lookupPageNav = $('#lookup-page-nav');
const tabs = [...document.querySelectorAll('[role="tab"]')];
let selectedWord = null;
let lookupPage = 0;
let lookupPageCount = 1;
let lookupPageStride = 0;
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
let shelfViewportTop = 0;
let shelfScrollLeft = 0;
let openedBookId = null;
let readerAction = 'start-story';
let currentLine = null;
let currentOffset = 0;
let currentPage = 0;
let pages = [];
let resizeFrame = 0;
let retryAction = null;
let navigationBusy = false;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function setNavigationBusy(busy) {
  navigationBusy = busy;
  document.querySelectorAll('.main-nav a').forEach(link => {
    if (busy) link.setAttribute('aria-disabled', 'true');
    else link.removeAttribute('aria-disabled');
  });
}

function setCurrentNavigation(page) {
  for (const name of ['library', 'saved']) {
    const link = $(`#nav-${name}`);
    if (name === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

function updateSavedCount() {
  const link = $('#nav-saved');
  try {
    const count = readSavedItems(storage).length;
    $('#saved-count').textContent = String(count);
    link.setAttribute('aria-label', `Saved, ${count} ${count === 1 ? 'item' : 'items'} across all languages`);
  } catch {
    $('#saved-count').textContent = '–';
    link.setAttribute('aria-label', 'Saved, item count unavailable');
  }
}

function persist() {
  if (!story) return;
  positions.set(story.id, { lineId: currentLine, wordOffset: currentOffset });
  if (!saveState(storage, story.id, currentLine, toggle.checked, readingSpaceCollapsed, currentOffset)) warning.hidden = false;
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

function showLookupPage(page) {
  const panel = lookup.querySelector('[role="tabpanel"]:not([hidden])');
  lookupPage = page;
  panel.scrollLeft = lookupPage * lookupPageStride;
  $('#lookup-previous').disabled = lookupPage === 0;
  $('#lookup-next').disabled = lookupPage === lookupPageCount - 1;
  $('#lookup-page-status').textContent = `${lookupPage + 1} / ${lookupPageCount}`;
}

function layoutLookup() {
  if (lookup.hidden) return;
  for (const panel of lookup.querySelectorAll('[role="tabpanel"]')) {
    panel.classList.remove('lookup-paged');
    panel.style.removeProperty('height');
    panel.style.removeProperty('--lookup-column-width');
    panel.scrollLeft = 0;
  }
  const sentencePanel = $('#panel-sentence');
  const translation = sentencePanel.querySelector('.sentence-translation');
  if (translation) sentencePanel.append(translation);
  lookupPageNav.hidden = true;
  lookup.scrollTop = 0;
  if (lookup.scrollHeight > lookup.clientHeight + 1) {
    const panel = lookup.querySelector('[role="tabpanel"]:not([hidden])');
    lookupPageNav.hidden = false;
    const available = Math.floor(lookup.clientHeight -
      (panel.getBoundingClientRect().top - lookup.getBoundingClientRect().top) -
      lookupPageNav.getBoundingClientRect().height - 2);
    if (available >= 30) {
      if (panel === sentencePanel && translation) {
        panel.insertBefore(translation, panel.querySelector('.sentence-original'));
      }
      panel.style.height = `${available}px`;
      panel.classList.add('lookup-paged');
      const style = getComputedStyle(panel);
      const contentWidth = panel.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      panel.style.setProperty('--lookup-column-width', `${contentWidth}px`);
      lookupPageStride = contentWidth + 16;
      lookupPageCount = columnPageCount(panel.scrollWidth, contentWidth,
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight), 16);
      showLookupPage(0);
    } else {
      lookupPageNav.hidden = true;
    }
  }
  keepSelectionVisible();
}

function paragraph(className, text) {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

function saveButton(item) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'save-item';
  const update = () => {
    try {
      const saved = readSavedItems(storage).some(entry => sameItem(entry, item));
      button.setAttribute('aria-pressed', String(saved));
      button.textContent = saved ? 'Saved · remove' : `Save ${item.kind}`;
      button.setAttribute('aria-label', `${saved ? 'Remove saved' : 'Save'} ${item.kind} ${item.text}`);
      button.disabled = false;
    } catch (error) {
      button.textContent = `Save ${item.kind}`;
      button.disabled = true;
      $('#lookup-save-error').textContent = `Saved items are unavailable: ${error.message}`;
      $('#lookup-save-error').hidden = false;
    }
  };
  button.addEventListener('click', () => {
    try {
      toggleSavedItem(storage, item);
      updateSavedCount();
      $('#lookup-save-error').hidden = true;
      lookup.querySelectorAll('.save-item').forEach(control => control.refreshSaved());
      lookupStatus.textContent = `${item.text} ${button.getAttribute('aria-pressed') === 'true' ? 'saved' : 'removed from saved items'}.`;
      layoutLookup();
    } catch (error) {
      $('#lookup-save-error').textContent = `Could not update saved items: ${error.message}`;
      $('#lookup-save-error').hidden = false;
      layoutLookup();
    }
  });
  button.refreshSaved = update;
  update();
  return button;
}

function closeLookup(restoreFocus = false) {
  const previous = selectedWord;
  lookup.hidden = true;
  if (previous) previous.setAttribute('aria-expanded', 'false');
  selectedWord = null;
  storyElement.classList.remove('lookup-open');
  storyElement.style.removeProperty('--lookup-height');
  storyElement.scrollTop = 0;
  lookupStatus.textContent = 'Word details closed.';
  if (restoreFocus && previous) previous.focus({ preventScroll: true });
}

function keepSelectionVisible() {
  if (!selectedWord || lookup.hidden) return;
  storyElement.style.setProperty('--lookup-height', `${lookup.offsetHeight}px`);
  storyElement.classList.add('lookup-open');
  storyElement.scrollTop = 0;
  const overlap = selectedWord.getBoundingClientRect().bottom - lookup.getBoundingClientRect().top + 8;
  if (overlap > 0) storyElement.scrollTop = overlap;
}

function openLookup(word, line, wordOffset, button, keyboardActivated = false) {
  if (button === selectedWord) {
    closeLookup();
    return;
  }
  if (selectedWord) selectedWord.setAttribute('aria-expanded', 'false');
  selectedWord = button;
  button.setAttribute('aria-expanded', 'true');
  currentLine = line.id;
  currentOffset = wordOffset;
  updateProgress();
  persist();
  $('#lookup-title').textContent = word.text;
  $('#lookup-title').lang = story.language;
  $('#lookup-pinyin').textContent = word.pinyin || '';
  $('#lookup-pinyin').hidden = !story.hasPinyin;
  $('#lookup-save-error').hidden = true;

  const context = {
    language: story.language,
    bookId: story.id,
    bookTitle: story.englishTitle,
    bookVersion: story.version,
    reviewStatus: story.reviewStatus || '',
    lineId: line.id,
    wordOffset,
    sentence: sentenceText(sentenceWords(story, line)),
    translation: line.translation
  };

  const wordPanel = $('#panel-word');
  wordPanel.replaceChildren(
    paragraph('panel-label', 'MEANING IN THIS STORY'),
    paragraph('meaning', word.meaning),
    saveButton({ ...context, kind: 'word', text: word.text, pinyin: word.pinyin || '', meaning: word.meaning })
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
      row.append(glyph, details, saveButton({
        ...context, kind: 'character', text: character, pinyin: pronunciation, meaning
      }));
      characterPanel.append(row);
    }
  }
  setTab('word');
  lookup.hidden = false;
  lookupStatus.textContent = `${word.text}: ${word.meaning}. Word details opened.`;
  layoutLookup();
  if (keyboardActivated) $('#close-lookup').focus({ preventScroll: true });
}

function createLine(line, start, end) {
  const lineElement = document.createElement(line.type === 'heading' ? 'h3' : 'div');
  lineElement.className = line.type === 'heading' ? 'story-line story-heading' : 'story-line';
  lineElement.dataset.lineId = line.id;
  lineElement.dataset.start = start;
  lineElement.dataset.end = end;
  const groups = wordGroups(line.words);
  for (let index = start; index < end; index++) {
      const group = groups[index];
      if (group[0].prefix) lineElement.append(document.createTextNode(group[0].prefix));
      const container = group.length > 1 ? document.createElement('span') : lineElement;
      if (group.length > 1) container.className = 'word-group';
      for (const word of group) {
        if (!word.meaning) {
          const punctuation = document.createElement('span');
          punctuation.className = 'punctuation';
          punctuation.textContent = word.text;
          container.append(punctuation);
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
        button.addEventListener('click', event => openLookup(word, line, index, button, event.detail === 0));
        container.append(button);
      }
      if (container !== lineElement) lineElement.append(container);
  }
  return lineElement;
}

function paginate() {
  if (!story || reader.hidden) return;
  if (selectedWord) closeLookup();
  storyElement.lang = story.language;
  storyElement.classList.toggle('show-pinyin', story.hasPinyin && toggle.checked);
  $('#pinyin-control').hidden = !story.hasPinyin;
  $('#tab-characters').hidden = !story.characters;
  storyElement.classList.remove('oversized');
  storyElement.style.visibility = 'hidden';
  pages = paginateLines(story.lines, parts => {
    storyElement.replaceChildren(...parts.map(part => createLine(part.line, part.start, part.end)));
    return storyElement.scrollHeight <= storyElement.clientHeight + 1;
  });
  storyElement.style.visibility = '';
  currentPage = pageForPosition(pages, currentLine, currentOffset);
  showPage();
}

function showPage() {
  storyElement.replaceChildren(...pages[currentPage].map(part => createLine(part.line, part.start, part.end)));
  storyElement.classList.toggle('oversized', pages[currentPage].some(part => part.oversized));
  storyElement.scrollTop = 0;
  previousPage.disabled = currentPage === 0;
  nextPage.disabled = currentPage === pages.length - 1;
  $('#page-status').textContent = `Page ${currentPage + 1} of ${pages.length}`;
  $('#restart').hidden = currentPage !== pages.length - 1;
  updateProgress();
}

function moveToPage(page) {
  if (page < 0 || page >= pages.length) return;
  if (selectedWord) closeLookup();
  currentPage = page;
  currentLine = pages[currentPage][0].line.id;
  currentOffset = pages[currentPage][0].start;
  showPage();
  persist();
}

toggle.addEventListener('change', () => {
  persist();
  paginate();
});
languageControl.addEventListener('change', () => {
  if (!details.hidden) $('#close-details').click();
  else if (!savedPage.hidden) renderSaved();
  else renderHome();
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
document.addEventListener('click', event => {
  if (!lookup.hidden && !lookup.contains(event.target) && !event.target.closest('.story-word')) closeLookup();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !lookup.hidden) {
    event.preventDefault();
    closeLookup(true);
  }
});
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    setTab(tab.id.slice(4));
    layoutLookup();
  });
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
    layoutLookup();
  });
});
$('#lookup-previous').addEventListener('click', () => showLookupPage(Math.max(0, lookupPage - 1)));
$('#lookup-next').addEventListener('click', () => showLookupPage(Math.min(lookupPageCount - 1, lookupPage + 1)));

window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeFrame);
  resizeFrame = requestAnimationFrame(paginate);
});

$('#restart').addEventListener('click', () => {
  moveToPage(0);
  storyElement.querySelector('.story-word')?.focus({ preventScroll: true });
});

function startLoading(message) {
  setNavigationBusy(true);
  languageControl.disabled = true;
  home.querySelectorAll('.book-card').forEach(button => { button.disabled = true; });
  libraryStatus.hidden = false;
  libraryStatus.textContent = message;
  libraryError.hidden = true;
  libraryRetry.hidden = true;
}

function showLibraryError(error, retry) {
  setNavigationBusy(false);
  console.error(error);
  libraryStatus.hidden = true;
  libraryError.hidden = false;
  libraryError.textContent = error.message;
  libraryRetry.hidden = false;
  retryAction = retry;
  languageControl.disabled = !catalog;
  home.querySelectorAll('.book-card').forEach(button => { button.disabled = false; });
}

async function chooseBook(entry, target = null) {
  if (!target) {
    shelfViewportTop = bookShelf.getBoundingClientRect().top;
    shelfScrollLeft = bookShelf.scrollLeft;
  }
  openedBookId = entry.id;
  if (target) {
    setNavigationBusy(true);
    $('#saved-error').hidden = true;
    savedPage.querySelectorAll('button').forEach(button => { button.disabled = true; });
    languageControl.disabled = true;
  } else {
    startLoading(`Loading ${entry.englishTitle}…`);
  }
  let nextStory = cache.get(entry.id);
  try {
    if (!nextStory) {
      nextStory = await loadBook(catalogUrl, entry);
      cache.set(entry.id, nextStory);
    }
  } catch (error) {
    if (target) {
      setNavigationBusy(false);
      savedPage.querySelectorAll('button').forEach(button => { button.disabled = false; });
      languageControl.disabled = false;
      $('#saved-error').textContent = error.message;
      $('#saved-error').hidden = false;
    } else showLibraryError(error, () => chooseBook(entry));
    return;
  }
  const targetLine = target && resolveSavedLine(nextStory, target.lineId);
  if (target && !targetLine) {
    setNavigationBusy(false);
    savedPage.querySelectorAll('button').forEach(button => { button.disabled = false; });
    languageControl.disabled = false;
    $('#saved-error').textContent = 'This source line is no longer available in the story.';
    $('#saved-error').hidden = false;
    return;
  }
  const first = !story;
  const state = readState(storage, nextStory);
  if (first) {
    toggle.checked = state.pinyin;
    readingSpaceCollapsed = state.readingSpaceCollapsed;
  }
  if (!state.available) warning.hidden = false;
  story = nextStory;
  if (target) {
    const groups = wordGroups(story.lines.find(line => line.id === targetLine).words);
    positions.set(story.id, {
      lineId: targetLine,
      wordOffset: targetLine === target.lineId && target.wordOffset < groups.length ? target.wordOffset : 0
    });
  }
  renderDetails();
  home.hidden = true;
  savedPage.hidden = true;
  details.hidden = false;
  if (target && location.hash === '#saved') history.replaceState(null, '', '#home');
  document.body.classList.add('reading-mode');
  languageControl.disabled = false;
  setNavigationBusy(false);
  libraryStatus.hidden = true;
  libraryError.hidden = true;
  libraryRetry.hidden = true;
  window.scrollTo(0, 0);
  $('#close-details').focus({ preventScroll: true });
  if (target) {
    savedPage.querySelectorAll('button').forEach(button => { button.disabled = false; });
    openReader(false);
    persist();
  }
}

function savedPosition() {
  const position = positions.get(story.id);
  if (position && story.lines.some(line => line.id === position.lineId)) return position;
  const lineId = readSavedLine(storage, story);
  return lineId ? { lineId, wordOffset: readSavedOffset(storage, story, lineId) } : null;
}

function renderDetails() {
  setCurrentNavigation('library');
  $('#details-cover-title').textContent = story.title;
  $('#details-cover-title').lang = story.language;
  $('.details-cover').dataset.tone = String(catalog.books.findIndex(book => book.id === story.id) % 8);
  applyCover($('.details-cover'), story);
  $('#details-title').textContent = story.title;
  $('#details-title').lang = story.language;
  $('#details-subtitle').textContent = story.englishTitle;
  $('#details-language').textContent = story.languageLabel.toUpperCase();
  $('#details-level').textContent = story.levelLabel || 'BEGINNER · A0–A1';
  $('#details-description').textContent = story.description;
  $('#details-description').lang = story.language;
  const review = $('#details-review-status');
  review.hidden = story.reviewStatus !== 'unreviewed-draft';
  if (!review.hidden) review.textContent = 'UNREVIEWED DRAFT — Translations, word meanings, pinyin, and character notes may be inaccurate. Level not validated.';
  const position = savedPosition();
  $('#continue-story').hidden = !position;
  $('#continue-hint').hidden = !position;
  $('#continue-hint').textContent = position
    ? `Saved position: line ${story.lines.findIndex(line => line.id === position.lineId) + 1} of ${story.lines.length}.`
    : '';
}

function openReader(fromBeginning) {
  const position = fromBeginning ? { lineId: story.lines[0].id, wordOffset: 0 } : savedPosition();
  if (!position) return;
  readerAction = fromBeginning ? 'start-story' : 'continue-story';
  currentLine = position.lineId;
  currentOffset = position.wordOffset;
  if (fromBeginning) persist();
  details.hidden = true;
  reader.hidden = false;
  document.body.classList.add('reader-open');
  window.scrollTo(0, 0);
  paginate();
  $('#close-reader').focus({ preventScroll: true });
}

$('#continue-story').addEventListener('click', () => openReader(false));
$('#start-story').addEventListener('click', () => openReader(true));

function createBookCard(entry, continued = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = continued ? 'book-card continue-card' : 'book-card';
  button.dataset.storyId = entry.id;
  button.setAttribute('aria-label', `View story details for ${entry.englishTitle}`);
  const cover = document.createElement('span');
  cover.className = 'book-cover';
  cover.dataset.tone = String(catalog.books.findIndex(book => book.id === entry.id) % 8);
  cover.setAttribute('aria-hidden', 'true');
  const coverTitle = document.createElement('span');
  coverTitle.lang = entry.language;
  coverTitle.textContent = entry.title;
  cover.append(coverTitle);
  applyCover(cover, entry);
  const details = document.createElement('span');
  details.className = 'card-details';
  const title = document.createElement('strong');
  title.lang = entry.language;
  title.textContent = entry.title;
  const subtitle = document.createElement('span');
  subtitle.textContent = entry.englishTitle;
  details.append(title, subtitle);
  if (continued) {
    const action = document.createElement('span');
    action.className = 'continue-action';
    action.textContent = 'View story details →';
    details.append(action);
  }
  button.append(cover, details);
  button.addEventListener('click', () => chooseBook(entry));
  return button;
}

function renderHome() {
  setCurrentNavigation('library');
  const language = selectedLanguage();
  const books = booksForLanguage(catalog.books, language);
  $('#library-count').textContent = `${books.length} ${books.length === 1 ? 'story' : 'stories'} to read in ${language === 'ga' ? 'Irish' : 'Chinese'}`;
  const continued = readContinueStory(storage, books);
  const others = books.filter(book => book.id !== continued?.id);
  $('#continue-section').hidden = !continued;
  $('#continue-book').replaceChildren(...(continued ? [createBookCard(continued, true)] : []));
  $('#other-section').hidden = !books.length;
  bookShelf.replaceChildren(...others.map(entry => createBookCard(entry)));
  $('#no-other-books').hidden = others.length > 0;
  libraryStatus.hidden = books.length > 0;
  if (!books.length) libraryStatus.textContent = `No ${language === 'ga' ? 'Irish' : 'Chinese'} stories are available yet.`;
  libraryError.hidden = true;
  libraryRetry.hidden = true;
}

function renderSaved() {
  setCurrentNavigation('saved');
  updateSavedCount();
  const list = $('#saved-list');
  const error = $('#saved-error');
  const empty = $('#saved-empty');
  let items;
  try {
    items = readSavedItems(storage).filter(item => item.language === selectedLanguage()).reverse();
  } catch (problem) {
    list.replaceChildren();
    empty.hidden = true;
    error.textContent = `Saved items are unavailable: ${problem.message}`;
    error.hidden = false;
    return;
  }
  error.hidden = true;
  empty.hidden = items.length > 0;
  empty.textContent = `No saved items in ${selectedLanguage() === 'ga' ? 'Irish' : 'Chinese'} yet.`;
  list.replaceChildren(...items.map(item => {
    const card = document.createElement('article');
    card.className = 'saved-item';
    const heading = document.createElement('h2');
    heading.lang = item.language;
    heading.textContent = item.text;
    const type = paragraph('saved-kind', item.kind === 'character' ? 'CHARACTER' : 'WORD');
    const reading = paragraph('saved-reading', item.pinyin);
    reading.hidden = !item.pinyin;
    if (item.pinyin) reading.lang = 'zh-Latn-pinyin';
    const meaning = paragraph('saved-meaning', item.meaning);
    const sentence = paragraph('saved-sentence', item.sentence);
    sentence.lang = item.language;
    const translation = paragraph('saved-translation', item.translation);
    const source = paragraph('saved-source', item.bookTitle);
    const review = paragraph('saved-review', 'Unreviewed draft');
    review.hidden = item.reviewStatus !== 'unreviewed-draft';
    const actions = document.createElement('div');
    actions.className = 'saved-actions';
    const go = document.createElement('button');
    go.type = 'button';
    go.textContent = 'Go to line';
    go.setAttribute('aria-label', `Go to ${item.text} in ${item.bookTitle}`);
    go.addEventListener('click', () => {
      const entry = catalog?.books.find(book => book.id === item.bookId);
      if (!entry) {
        error.textContent = catalog ? 'This source story is no longer in the library.' : 'The library is unavailable. Return to stories and try again.';
        error.hidden = false;
        return;
      }
      chooseBook(entry, item);
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${item.text} from saved items`);
    remove.addEventListener('click', () => {
      try {
        // Another tab may already have removed this item; never re-add it.
        if (readSavedItems(storage).some(entry => sameItem(entry, item))) toggleSavedItem(storage, item);
        renderSaved();
        $('#saved-title').focus({ preventScroll: true });
      } catch (problem) {
        error.textContent = `Could not remove saved item: ${problem.message}`;
        error.hidden = false;
      }
    });
    actions.append(go, remove);
    card.append(heading, type, reading, meaning, sentence, translation, source, review, actions);
    return card;
  }));
}

function openSaved() {
  if (!home.hidden) {
    shelfViewportTop = bookShelf.getBoundingClientRect().top;
    shelfScrollLeft = bookShelf.scrollLeft;
  }
  home.hidden = true;
  details.hidden = true;
  savedPage.hidden = false;
  document.body.classList.remove('reading-mode');
  renderSaved();
  window.scrollTo(0, 0);
  $('#saved-title').focus({ preventScroll: true });
}

function closeSaved() {
  savedPage.hidden = true;
  home.hidden = false;
  setCurrentNavigation('library');
  if (catalog) renderHome();
  $('#nav-saved').focus({ preventScroll: true });
}

$('#nav-saved').addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (!navigationBusy) {
    history.replaceState(null, '', '#saved');
    if (savedPage.hidden) openSaved();
  }
});
$('#nav-library').addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (navigationBusy) return;
  history.replaceState(null, '', '#home');
  if (!savedPage.hidden) closeSaved();
  else if (!details.hidden) $('#close-details').click();
  $('#nav-library').focus({ preventScroll: true });
});
$('#close-saved').addEventListener('click', () => {
  history.replaceState(null, '', '#home');
  closeSaved();
});
window.addEventListener('hashchange', () => {
  if (navigationBusy) return;
  if (!reader.hidden) $('#close-reader').click();
  if (location.hash === '#saved') {
    if (savedPage.hidden) openSaved();
  } else if (!savedPage.hidden) {
    closeSaved();
  } else if (!details.hidden) {
    $('#close-details').click();
  }
});
window.addEventListener('storage', event => {
  if (event.key !== SAVED_KEY && event.key !== null) return;
  updateSavedCount();
  if (!savedPage.hidden) renderSaved();
  if (!lookup.hidden) {
    $('#lookup-save-error').hidden = true;
    lookup.querySelectorAll('.save-item').forEach(button => button.refreshSaved());
    layoutLookup();
  }
});

$('#close-reader').addEventListener('click', () => {
  persist();
  if (selectedWord) closeLookup();
  reader.hidden = true;
  document.body.classList.remove('reader-open');
  details.hidden = false;
  renderDetails();
  window.scrollTo(0, 0);
  $(`#${readerAction}`).focus({ preventScroll: true });
});

$('#close-details').addEventListener('click', () => {
  details.hidden = true;
  home.hidden = false;
  document.body.classList.remove('reading-mode');
  renderHome();
  bookShelf.scrollLeft = shelfScrollLeft;
  const previous = [...home.querySelectorAll('.book-card')].find(button => button.dataset.storyId === openedBookId);
  if (previous) previous.focus({ preventScroll: true });
  window.scrollTo(0, window.scrollY + bookShelf.getBoundingClientRect().top - shelfViewportTop);
});

async function initializeLibrary() {
  startLoading('Loading the library…');
  try {
    catalog = await loadCatalog(catalogUrl);
  } catch (error) {
    showLibraryError(error, initializeLibrary);
    if (location.hash === '#saved' && savedPage.hidden) openSaved();
    return;
  }
  languageControl.disabled = false;
  setNavigationBusy(false);
  const language = readSelectedStory(storage, catalog.books).language;
  const input = languageInputs.find(item => item.value === language);
  if (input) input.checked = true;
  renderHome();
  if (location.hash === '#saved' && savedPage.hidden) openSaved();
}

libraryRetry.addEventListener('click', () => {
  if (retryAction) retryAction();
});
updateSavedCount();
initializeLibrary();
