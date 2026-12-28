export const RANKS = [
  '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王',
];

const RANK_INDEX = new Map(RANKS.map((rank, index) => [rank, index]));

export const RANK_VALUE = Object.freeze(
  Object.fromEntries(RANKS.map((rank, index) => [rank, index + 3])),
);

export const STRAIGHT_MAX_RANK = 'A';

export function isKnownRank(card) {
  return typeof card === 'string' && RANK_INDEX.has(card);
}

export function isStraightRank(rank) {
  return isKnownRank(rank) && RANK_VALUE[rank] <= RANK_VALUE[STRAIGHT_MAX_RANK];
}

export function compareRanks(a, b) {
  return RANK_VALUE[a] - RANK_VALUE[b];
}

export function sortCards(cards) {
  return [...cards].sort((a, b) => compareRanks(a, b));
}

export function countByRank(cards) {
  const counts = new Map();
  for (const card of cards) {
    counts.set(card, (counts.get(card) || 0) + 1);
  }
  return counts;
}

export function sortedCountedRanks(counts) {
  return [...counts.keys()].sort(compareRanks);
}

export function consecutiveRuns(ranks) {
  const runs = [];
  let run = [];
  for (const rank of ranks) {
    if (run.length > 0 && compareRanks(rank, run[run.length - 1]) !== 1) {
      runs.push(run);
      run = [];
    }
    run.push(rank);
  }
  if (run.length > 0) runs.push(run);
  return runs;
}

export function createDeck() {
  const deck = [];
  for (const rank of RANKS) {
    const copies = rank === '小王' || rank === '大王' ? 1 : 4;
    for (let index = 0; index < copies; index += 1) {
      deck.push(rank);
    }
  }
  return deck;
}

export function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(cards, rng = Math.random) {
  const result = [...cards];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(rng() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function removeCardsFromHand(hand, cardsToRemove) {
  const removeCounts = countByRank(cardsToRemove);
  return hand.filter((card) => {
    const count = removeCounts.get(card) || 0;
    if (count > 0) {
      removeCounts.set(card, count - 1);
      return false;
    }
    return true;
  });
}
