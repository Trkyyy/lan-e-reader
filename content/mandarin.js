// Original story and annotations written for Little Lantern.
const characters = {
  小: ['xiǎo', 'small; little'], 猫: ['māo', 'cat'], 早: ['zǎo', 'early; morning'],
  上: ['shàng', 'above; part of “morning”'], 好: ['hǎo', 'good; well'],
  太: ['tài', 'very; part of “sun”'], 阳: ['yáng', 'sun; sunlight'],
  出: ['chū', 'to come out'], 来: ['lái', 'to come'], 了: ['le', 'a particle marking a new situation'],
  看: ['kàn', 'to look; see'], 见: ['jiàn', 'to see; part of “see”'],
  一: ['yī', 'one'], 只: ['zhī', 'measure word for an animal'], 鸟: ['niǎo', 'bird'],
  在: ['zài', 'at; indicates an action in progress'], 树: ['shù', 'tree'], 唱: ['chàng', 'to sing'],
  歌: ['gē', 'song'], 你: ['nǐ', 'you'], 会: ['huì', 'can; know how to'],
  吗: ['ma', 'question particle'], 问: ['wèn', 'to ask'], 我: ['wǒ', 'I; me'],
  不: ['bù', 'not'], 但: ['dàn', 'but'], 是: ['shì', 'to be; part of “but”'],
  喜: ['xǐ', 'part of “to like”'], 欢: ['huān', 'part of “to like”'],
  听: ['tīng', 'to listen'], 说: ['shuō', 'to say; speak'], 们: ['men', 'plural suffix for people'],
  坐: ['zuò', 'to sit'], 下: ['xià', 'down; below'], 很: ['hěn', 'very'],
  暖: ['nuǎn', 'warm'], 心: ['xīn', 'heart; part of “happy”'],
  开: ['kāi', 'open; part of “happy”'], 它: ['tā', 'it; part of “they” for animals'],
  和: ['hé', 'and; with']
};

const w = (text, pinyin, meaning) => ({ text, pinyin, meaning });

export const story = {
  id: 'little-cat-and-sun',
  language: 'zh-Hans',
  title: '小猫和太阳',
  englishTitle: 'The little cat and the sun',
  characters,
  lines: [
    { id: 'morning', translation: 'Good morning, little cat!', words: [w('小猫', 'xiǎo māo', 'little cat'), w('，', '', ''), w('早上好', 'zǎo shang hǎo', 'good morning'), w('！', '', '')] },
    { id: 'sun', translation: 'The sun has come out.', words: [w('太阳', 'tài yáng', 'sun'), w('出来了', 'chū lái le', 'has come out'), w('。', '', '')] },
    { id: 'sees', translation: 'The little cat sees a bird.', words: [w('小猫', 'xiǎo māo', 'little cat'), w('看见', 'kàn jiàn', 'sees'), w('一只', 'yì zhī', 'one (animal)'), w('鸟', 'niǎo', 'bird'), w('。', '', '')] },
    { id: 'singing', translation: 'The bird is singing in the tree.', words: [w('鸟', 'niǎo', 'bird'), w('在', 'zài', 'at; indicates an action in progress'), w('树上', 'shù shàng', 'in the tree'), w('唱歌', 'chàng gē', 'singing'), w('。', '', '')] },
    { id: 'question', translation: '“Can you sing?”', words: [w('“', '', ''), w('你', 'nǐ', 'you'), w('会', 'huì', 'can; know how to'), w('唱歌', 'chàng gē', 'sing'), w('吗', 'ma', 'question particle'), w('？', '', ''), w('”', '', '')] },
    { id: 'asks', translation: 'The bird asks the little cat.', words: [w('鸟', 'niǎo', 'bird'), w('问', 'wèn', 'asks'), w('小猫', 'xiǎo māo', 'little cat'), w('。', '', '')] },
    { id: 'cannot', sentence: '“我不会唱歌，但是我喜欢听。”', translation: '“I can’t sing, but I like listening.”', words: [w('“', '', ''), w('我', 'wǒ', 'I'), w('不会', 'bú huì', 'cannot; do not know how to'), w('唱歌', 'chàng gē', 'sing'), w('，', '', '')] },
    { id: 'listen', sentence: '“我不会唱歌，但是我喜欢听。”', translation: '“I can’t sing, but I like listening.”', words: [w('但是', 'dàn shì', 'but'), w('我', 'wǒ', 'I'), w('喜欢', 'xǐ huan', 'like'), w('听', 'tīng', 'to listen'), w('。', '', ''), w('”', '', '')] },
    { id: 'says', translation: 'The little cat says.', words: [w('小猫', 'xiǎo māo', 'little cat'), w('说', 'shuō', 'says'), w('。', '', '')] },
    { id: 'sit', translation: 'They sit under the tree.', words: [w('它们', 'tā men', 'they (animals)'), w('坐', 'zuò', 'sit'), w('在', 'zài', 'at'), w('树下', 'shù xià', 'under the tree'), w('。', '', '')] },
    { id: 'warm', translation: 'The sun is warm.', words: [w('太阳', 'tài yáng', 'sun'), w('很', 'hěn', 'very; links a subject to a description'), w('暖', 'nuǎn', 'warm'), w('。', '', '')] },
    { id: 'happy', translation: 'The little cat and the bird are happy.', words: [w('小猫', 'xiǎo māo', 'little cat'), w('和', 'hé', 'and'), w('鸟', 'niǎo', 'bird'), w('很', 'hěn', 'very; links a subject to a description'), w('开心', 'kāi xīn', 'happy'), w('。', '', '')] }
  ]
};
