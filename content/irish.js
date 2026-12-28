// Original story and English annotations written for Little Lantern.
const w = (text, meaning) => ({ text, meaning });
const line = (id, translation, ...words) => ({
  id,
  translation,
  words: [...words.map((word, index) => ({ ...word, prefix: index ? ' ' : '' })), { text: '.', prefix: '' }]
});

export const story = {
  id: 'niamh-and-the-cat',
  language: 'ga',
  languageLabel: 'Irish',
  hasPinyin: false,
  title: 'Niamh agus an cat',
  englishTitle: 'Niamh and the cat',
  description: 'Niamh and her little cat spend a pleasant day in the garden.',
  endMessage: 'Maith thú!',
  endTranslation: 'Well done! Keep going.',
  lines: [
    line('niamh', 'My name is Niamh.', w('Is', 'is; used here to introduce oneself'), w('mise', 'I; me (emphatic)'), w('Niamh', 'Niamh (a name)')),
    line('has-cat', 'I have a cat.', w('Tá', 'is; there is'), w('cat', 'cat'), w('agam', 'at me; used here to say “I have”')),
    line('small-cat', 'He is a small cat.', w('Is', 'is'), w('cat', 'cat'), w('beag', 'small'), w('é', 'he; him')),
    line('black-cat', 'He is black.', w('Tá', 'is'), w('sé', 'he'), w('dubh', 'black')),
    line('inside', 'He is in the house.', w('Tá', 'is'), w('sé', 'he'), w('sa', 'in the'), w('teach', 'house')),
    line('nice-day', 'It is a nice day.', w('Tá', 'is'), w('an', 'the'), w('lá', 'day'), w('go deas', 'nice; pleasant')),
    line('sun', 'The sun is in the sky.', w('Tá', 'is'), w('an', 'the'), w('ghrian', 'sun (after “an”)'), w('sa', 'in the'), w('spéir', 'sky')),
    line('outside', 'I go outside.', w('Téim', 'I go'), w('amach', 'outside')),
    line('together', 'The cat comes with me.', w('Tagann', 'comes'), w('an', 'the'), w('cat', 'cat'), w('liom', 'with me')),
    line('tree', 'I see a big tree.', w('Feicim', 'I see'), w('crann', 'tree'), w('mór', 'big')),
    line('flowers', 'There are flowers in the garden.', w('Tá', 'there are'), w('bláthanna', 'flowers'), w('sa', 'in the'), w('ghairdín', 'garden (after “sa”)')),
    line('colours', 'They are red and white.', w('Tá', 'are'), w('siad', 'they'), w('dearg', 'red'), w('agus', 'and'), w('bán', 'white')),
    line('bird', 'I see a small bird.', w('Feicim', 'I see'), w('éan', 'bird'), w('beag', 'small')),
    line('bird-tree', 'The bird is in the tree.', w('Tá', 'is'), w('an', 'the'), w('t-éan', 'bird (after “an”)'), w('sa', 'in the'), w('chrann', 'tree (after “sa”)')),
    line('singing', 'The bird sings.', w('Canann', 'sings'), w('an', 'the'), w('t-éan', 'bird (after “an”)')),
    line('listening', 'The cat listens.', w('Éisteann', 'listens'), w('an', 'the'), w('cat', 'cat')),
    line('happy', 'I am happy.', w('Tá', 'is'), w('áthas', 'joy; happiness'), w('orm', 'on me; used here to say “I am happy”')),
    line('home', 'We go home.', w('Téimid', 'we go'), w('abhaile', 'home; homeward')),
    line('cat-happy', 'The cat is happy.', w('Tá', 'is'), w('an', 'the'), w('cat', 'cat'), w('sásta', 'happy; content')),
    line('also-happy', 'I am happy too.', w('Tá', 'am'), w('mé', 'I'), w('sásta', 'happy; content'), w('freisin', 'also; too'))
  ]
};
