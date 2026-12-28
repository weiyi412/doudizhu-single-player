import test from 'node:test';
import assert from 'node:assert/strict';
import { RANKS, createDeck, sortCards } from '../src/cards.js';
import {
  PATTERN_TYPES,
  analyzePattern,
  canBeat,
  findAllPatterns,
  findBeatingPattern,
} from '../src/patterns.js';

function assertPattern(cards, expected) {
  assert.deepEqual(analyzePattern(cards), {
    type: expected.type,
    mainRank: expected.mainRank,
    totalCards: expected.totalCards ?? cards.length,
    sequenceLength: expected.sequenceLength ?? null,
    wingType: expected.wingType ?? null,
  });
}

test('牌堆为 54 张：13 个普通点数各 4 张 + 大小王各 1 张', () => {
  const deck = createDeck();
  assert.equal(deck.length, 54);
  for (const rank of RANKS) {
    const expected = rank === '小王' || rank === '大王' ? 1 : 4;
    assert.equal(deck.filter((card) => card === rank).length, expected, rank);
  }
});

test('12 种牌型识别：每种均有合法样例', () => {
  assertPattern(['3'], { type: 'SINGLE', mainRank: '3' });
  assertPattern(['7', '7'], { type: 'PAIR', mainRank: '7' });
  assertPattern(['9', '9', '9'], { type: 'TRIPLE', mainRank: '9' });
  assertPattern(['5', '5', '5', 'K'], { type: 'TRIPLE_SINGLE', mainRank: '5' });
  assertPattern(['J', 'J', 'J', '4', '4'], { type: 'TRIPLE_PAIR', mainRank: 'J' });
  assertPattern(['3', '4', '5', '6', '7'], {
    type: 'STRAIGHT', mainRank: '7', sequenceLength: 5,
  });
  assertPattern(['3', '3', '4', '4', '5', '5'], {
    type: 'PAIR_STRAIGHT', mainRank: '5', sequenceLength: 3,
  });
  assertPattern(['3', '3', '3', '4', '4', '4'], {
    type: 'AIRPLANE', mainRank: '4', sequenceLength: 2, wingType: 'none',
  });
  assertPattern(['6', '6', '6', '6', '8', '9'], {
    type: 'FOUR_TWO_SINGLES', mainRank: '6',
  });
  assertPattern(['9', '9', '9', '9', '4', '4', '6', '6'], {
    type: 'FOUR_TWO_PAIRS', mainRank: '9',
  });
  assertPattern(['A', 'A', 'A', 'A'], { type: 'BOMB', mainRank: 'A' });
  assertPattern(['小王', '大王'], { type: 'ROCKET', mainRank: '大王' });

  const covered = new Set([
    'SINGLE', 'PAIR', 'TRIPLE', 'TRIPLE_SINGLE', 'TRIPLE_PAIR',
    'STRAIGHT', 'PAIR_STRAIGHT', 'AIRPLANE', 'FOUR_TWO_SINGLES',
    'FOUR_TWO_PAIRS', 'BOMB', 'ROCKET',
  ]);
  assert.equal(covered.size, 12);
  assert.deepEqual([...covered].sort(), [...PATTERN_TYPES].sort());
});

test('各牌型的非法样例都被拒绝', () => {
  assert.equal(analyzePattern([]), null);
  assert.equal(analyzePattern(['3', '4']), null);
  assert.equal(analyzePattern(['9', '9', '8']), null);
  assert.equal(analyzePattern(['5', '5', '5', '6', '7']), null);
  assert.equal(analyzePattern(['J', 'J', 'J', '4', '5']), null);
  assert.equal(analyzePattern(['3', '4', '5', '6']), null);
  assert.equal(analyzePattern(['J', 'Q', 'K', 'A', '2']), null);
  assert.equal(analyzePattern(['3', '4', '5', '6', '6']), null);
  assert.equal(analyzePattern(['3', '4', '5', '6', '8']), null);
  assert.equal(analyzePattern(['K', 'K', 'A', 'A', '2', '2']), null);
  assert.equal(analyzePattern(['3', '3', '4', '4', '6', '6']), null);
  assert.equal(analyzePattern(['3', '3', '4', '4']), null);
  assert.equal(analyzePattern(['3', '3', '3', '5', '5', '5']), null);
  assert.equal(analyzePattern(['3', '3', '3', '4', '4', '4', '7']), null);
  assert.equal(analyzePattern(['3', '3', '3', '3', '4', '4', '4', '5']), null);
  assert.equal(analyzePattern(['3', '3', '3', '4', '4', '4', '7', '7', '7', '7']), null);
  assert.equal(analyzePattern(['3', '3', '3', '4', '4', '4', '4', '5', '5', '5']), null);
  assert.equal(analyzePattern(['6', '6', '6', '6', '6', '8']), null);
  assert.equal(analyzePattern(['9', '9', '9', '9', '4', '4', '4', '4']), null);
  assert.equal(analyzePattern(['9', '9', '9', '9', '4', '4', '6', '7']), null);
  assert.equal(analyzePattern(['9', '9', '9']).type, 'TRIPLE');
  assert.equal(analyzePattern(['5', '5', '5', '5']).type, 'BOMB');
});

test('顺子与连对边界：最长 3 到 A，不允许 2 与王，不跨 2 回绕', () => {
  const maxStraight = RANKS.slice(0, 12);
  assertPattern(maxStraight, {
    type: 'STRAIGHT', mainRank: 'A', sequenceLength: 12,
  });
  assert.equal(analyzePattern([...maxStraight.slice(1), '2']), null);
  assert.equal(analyzePattern(['3', '4', '5', '6', '7', '小王']), null);

  const pairStraightRanks = RANKS.slice(0, 5);
  const pairStraightCards = pairStraightRanks.flatMap((rank) => [rank, rank]);
  assertPattern(pairStraightCards, {
    type: 'PAIR_STRAIGHT', mainRank: '7', sequenceLength: 5,
  });
  assert.equal(analyzePattern([...pairStraightCards.slice(2), '2', '2']), null);
});

test('飞机三种带法：不带、带单、带对，翅膀不能使用主序列点数', () => {
  assertPattern(['3', '3', '3', '4', '4', '4', '5', '5', '5'], {
    type: 'AIRPLANE', mainRank: '5', sequenceLength: 3, wingType: 'none',
  });
  assertPattern(['3', '3', '3', '4', '4', '4', '7', '9'], {
    type: 'AIRPLANE', mainRank: '4', sequenceLength: 2, wingType: 'single',
  });
  assertPattern(['3', '3', '3', '4', '4', '4', '7', '7'], {
    type: 'AIRPLANE', mainRank: '4', sequenceLength: 2, wingType: 'single',
  });
  assertPattern(['3', '3', '3', '4', '4', '4', '7', '7', '9', '9'], {
    type: 'AIRPLANE', mainRank: '4', sequenceLength: 2, wingType: 'pair',
  });
  assert.equal(analyzePattern(['3', '3', '3', '3', '4', '4', '4', '5']), null);
  assert.equal(analyzePattern(['3', '3', '3', '4', '4', '4', '7', '7', '7', '7']), null);
  assert.equal(analyzePattern(['3', '3', '3', '4', '4', '4', '4', '5', '5', '5']), null);
});

test('飞机多解时首出取最长主序列；跟牌取满足压制条件的合法解释', () => {
  const twelveCards = ['3', '3', '3', '4', '4', '4', '5', '5', '5', '6', '6', '6'];
  const interpretations = findAllPatterns(twelveCards);
  assert.equal(interpretations.length, 3);
  assert.deepEqual(analyzePattern(twelveCards), {
    type: 'AIRPLANE',
    mainRank: '6',
    totalCards: 12,
    sequenceLength: 4,
    wingType: 'none',
  });

  const flexible = ['3', '3', '3', '4', '4', '4', '5', '5', '5', '6', '6', '6', '7', '7', '7', '8'];
  assert.equal(analyzePattern(flexible).mainRank, '6');
  assert.equal(analyzePattern(flexible).wingType, 'single');
  const last = {
    type: 'AIRPLANE',
    mainRank: '6',
    totalCards: 16,
    sequenceLength: 4,
    wingType: 'single',
  };
  const beating = findBeatingPattern(flexible, last);
  assert.deepEqual(beating, {
    type: 'AIRPLANE',
    mainRank: '7',
    totalCards: 16,
    sequenceLength: 4,
    wingType: 'single',
  });
});

test('压制规则：同类型同张数比较 mainRank，异型异张数不可压', () => {
  const p = (cards) => analyzePattern(cards);
  assert.equal(canBeat(p(['4']), p(['3'])), true);
  assert.equal(canBeat(p(['3']), p(['4'])), false);
  assert.equal(canBeat(p(['3']), p(['3'])), false);
  assert.equal(canBeat(p(['4', '4']), p(['3', '3'])), true);
  assert.equal(canBeat(p(['4', '4', '4', '3']), p(['3', '3', '3', '2'])), true);
  assert.equal(canBeat(p(['5', '5', '5', '4', '4']), p(['4', '4', '4', '3', '3'])), true);
  assert.equal(canBeat(p(['7', '7', '7', '7', '3', '4']), p(['6', '6', '6', '6', '8', '9'])), true);
  assert.equal(
    canBeat(p(['9', '9', '9', '9', '3', '3', '4', '4']), p(['8', '8', '8', '8', '5', '5', '6', '6'])),
    true,
  );
  assert.equal(canBeat(p(['A']), p(['4'])), true);
  assert.equal(canBeat(p(['2']), p(['A'])), true);
  assert.equal(canBeat(p(['小王']), p(['2'])), true);
  assert.equal(canBeat(p(['大王']), p(['小王'])), true);

  assert.equal(canBeat(p(['4']), p(['3', '3'])), false);
  assert.equal(canBeat(p(['4', '4']), p(['3'])), false);
  assert.equal(canBeat(p(['4', '5', '6', '7', '8']), p(['3', '4', '5', '6', '7'])), true);
  assert.equal(canBeat(p(['3', '4', '5', '6', '7']), p(['4', '5', '6', '7', '8'])), false);
  assert.equal(
    canBeat(p(['4', '5', '6', '7', '8', '9']), p(['10', 'J', 'Q', 'K', 'A'])),
    false,
  );
  assert.equal(
    canBeat(p(['3', '3', '4', '4', '5', '5']), p(['3', '4', '5', '6', '7', '8'])),
    false,
  );
  assert.equal(
    canBeat(p(['3', '4', '5', '6', '7', '8']), p(['3', '3', '4', '4', '5', '5'])),
    false,
  );
  assert.equal(
    canBeat(p(['5', '5', '5', '4', '4']), p(['3', '4', '5', '6', '7'])),
    false,
  );
  assert.equal(
    canBeat(p(['3', '3', '3', '4', '4', '4', '5', '5', '5', '6', '6', '6']), p(['3', '3', '3', '4', '4', '4', '5', '5', '5', '7', '8', '9'])),
    false,
  );
  assert.equal(
    canBeat(p(['4', '4', '4', '5', '5', '5']), p(['3', '3', '3', '4', '4', '4'])),
    true,
  );
  assert.equal(
    canBeat(p(['4', '4', '4', '5', '5', '5', '3', '8']), p(['3', '3', '3', '4', '4', '4', '7', '9'])),
    true,
  );
  assert.equal(
    canBeat(
      p(['4', '4', '4', '5', '5', '5', '3', '3', '8', '8']),
      p(['3', '3', '3', '4', '4', '4', '7', '7', '9', '9']),
    ),
    true,
  );
});

test('炸弹与火箭特例：炸弹压普通牌，火箭不可压，四带二不是炸弹', () => {
  const p = (cards) => analyzePattern(cards);
  const bombThree = p(['3', '3', '3', '3']);
  const bombAce = p(['A', 'A', 'A', 'A']);
  const rocket = p(['小王', '大王']);
  const fourTwoSingles = p(['6', '6', '6', '6', '8', '9']);

  assert.equal(canBeat(bombThree, p(['A'])), true);
  assert.equal(canBeat(bombThree, p(['3', '4', '5', '6', '7'])), true);
  assert.equal(canBeat(bombThree, p(['J', 'J', 'J', '4', '4'])), true);
  assert.equal(canBeat(bombThree, fourTwoSingles), true);
  assert.equal(canBeat(bombAce, bombThree), true);
  assert.equal(canBeat(bombThree, bombAce), false);
  assert.equal(canBeat(bombThree, bombThree), false);
  assert.equal(canBeat(fourTwoSingles, bombThree), false);
  assert.equal(canBeat(fourTwoSingles, p(['A'])), false);
  assert.equal(canBeat(rocket, bombAce), true);
  assert.equal(canBeat(rocket, p(['A'])), true);
  assert.equal(canBeat(bombAce, rocket), false);
  assert.equal(canBeat(rocket, rocket), false);
  assert.equal(canBeat(p(['A']), rocket), false);
});

test('手牌排序按 3 < ... < 2 < 小王 < 大王', () => {
  const sorted = sortCards(['大王', '3', '2', 'A', '小王', '10', 'J', 'Q', 'K', '4', '5', '6', '7', '8', '9']);
  assert.deepEqual(sorted, ['3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王']);
});
