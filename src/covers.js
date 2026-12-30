// Keyed by English title so every language edition of a story shares its artwork.
const artwork = new Map([
  ['Dracula', 'dracula'],
  ['The Salmon of Knowledge', 'salmon-of-knowledge'],
  ['El Cadejo: The Mysterious Black and White Dogs', 'el-cadejo'],
  ['Goldilocks and the Three Bears', 'goldilocks'],
  ['King Arthur and the Sword in the Stone', 'king-arthur'],
  ['Merlin the Wizard', 'merlin'],
  ['Bluebeard', 'bluebeard'],
  ['Cinderella', 'cinderella'],
  ['Puss in Boots', 'puss-in-boots'],
]);

export function coverUrl(book) {
  const name = artwork.get(book.englishTitle);
  return name ? new URL(`../assets/covers/${name}.jpg`, import.meta.url).href : null;
}

export function applyCover(element, book) {
  element.querySelector('img')?.remove();
  const url = coverUrl(book);
  if (!url) return;
  const image = element.ownerDocument.createElement('img');
  image.alt = '';
  image.width = 600;
  image.height = 900;
  image.loading = 'lazy';
  image.addEventListener('error', () => image.remove());
  image.src = url;
  element.append(image);
}
