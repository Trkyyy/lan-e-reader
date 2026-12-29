import { sentenceText } from './core.js';

export function formatStory(book, format) {
  if (!['target', 'english', 'both'].includes(format)) {
    throw new Error('Choose a valid export format.');
  }
  return book.lines.map(line => {
    const target = sentenceText(line.words);
    if (format === 'target') return target;
    if (format === 'english') return line.translation;
    return `${target}\n${line.translation}`;
  }).join(format === 'both' ? '\n\n' : '\n');
}
