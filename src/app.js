import { story } from '../content/mandarin.js';
import { lineAtPosition, readState, saveState } from './core.js';

const $ = selector => document.querySelector(selector);
const storyElement = $('#story');
const toggle = $('#pinyin-toggle');
const progress = $('#progress');
const warning = $('#storage-warning');
const lookup = $('#lookup');
const lookupStatus = $('#lookup-status');
const tabs = [...document.querySelectorAll('[role="tab"]')];
let selectedWord = null;
let storage;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}
const state = readState(storage, story);
let currentLine = state.lineId;
let scrollFrame = 0;
let restorePending = currentLine !== story.lines[0].id;
let lookupScrollPending = false;
let lookupScrollTimer;
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

function persist() {
  if (!saveState(storage, story.id, currentLine, toggle.checked)) warning.hidden = false;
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

function openLookup(word, line, button, lineElement) {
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
  $('#lookup-pinyin').textContent = word.pinyin;

  const wordPanel = $('#panel-word');
  wordPanel.replaceChildren(
    paragraph('panel-label', 'MEANING IN THIS STORY'),
    paragraph('meaning', word.meaning)
  );
  const sentencePanel = $('#panel-sentence');
  const chinese = paragraph('sentence-original', line.sentence || line.words.map(part => part.text).join(''));
  chinese.lang = story.language;
  sentencePanel.replaceChildren(
    paragraph('panel-label', 'FROM THE STORY'),
    chinese,
    paragraph('sentence-translation', line.translation)
  );

  const characterPanel = $('#panel-characters');
  characterPanel.replaceChildren(paragraph('panel-label', 'CHARACTER BY CHARACTER'));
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
  setTab('word');
  lineElement.after(lookup);
  lookup.hidden = false;
  lookupStatus.textContent = `${word.text}: ${word.meaning}. Word details opened below this line.`;
  lookupScrollPending = true;
  clearTimeout(lookupScrollTimer);
  lookupScrollTimer = setTimeout(() => { lookupScrollPending = false; }, 250);
  const top = lookup.getBoundingClientRect().top;
  if (top > window.innerHeight - 160) window.scrollBy(0, top - window.innerHeight + 160);
}

for (const line of story.lines) {
  const lineElement = document.createElement('div');
  lineElement.className = 'story-line';
  lineElement.dataset.lineId = line.id;
  for (const word of line.words) {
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
    button.setAttribute('aria-label', `${word.text}, ${word.pinyin}`);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'lookup');
    const ruby = document.createElement('ruby');
    ruby.append(document.createTextNode(word.text));
    const reading = document.createElement('rt');
    reading.textContent = word.pinyin;
    ruby.append(reading);
    button.append(ruby);
    button.addEventListener('click', () => openLookup(word, line, button, lineElement));
    lineElement.append(button);
  }
  storyElement.append(lineElement);
}

const lines = [...document.querySelectorAll('.story-line')];
toggle.checked = state.pinyin;
storyElement.classList.toggle('show-pinyin', toggle.checked);
warning.hidden = state.available;
updateProgress();

toggle.addEventListener('change', () => {
  storyElement.classList.toggle('show-pinyin', toggle.checked);
  persist();
});
$('#close-lookup').addEventListener('click', () => closeLookup(true));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !lookup.hidden && (lookup.contains(document.activeElement) || document.activeElement === selectedWord)) {
    event.preventDefault();
    closeLookup(true);
  }
});
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => setTab(tab.id.slice(4)));
  tab.addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    setTab(tabs[next].id.slice(4), true);
  });
});

function recordVisibleLine() {
  scrollFrame = 0;
  if (restorePending || lookupScrollPending) return;
  const positions = lines.map(line => line.getBoundingClientRect().top + window.scrollY);
  const atBottom = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const index = lineAtPosition(positions, window.scrollY + window.innerHeight * 0.35, atBottom);
  const next = story.lines[index].id;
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
  currentLine = story.lines[0].id;
  updateProgress();
  persist();
  lines[0].scrollIntoView({ block: 'center' });
});

if (restorePending) {
  requestAnimationFrame(() => {
    const line = lines[story.lines.findIndex(item => item.id === currentLine)];
    window.scrollTo(0, line.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.35 + 2);
    setTimeout(() => { restorePending = false; }, 250);
  });
}
