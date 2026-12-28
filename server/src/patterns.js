import {
  RANK_VALUE,
  compareRanks,
  consecutiveRuns,
  countByRank,
  isKnownRank,
  isStraightRank,
  sortedCountedRanks,
} from './cards.js';

export const PATTERN_TYPES = Object.freeze([
  'SINGLE',
  'PAIR',
  'TRIPLE',
  'TRIPLE_SINGLE',
  'TRIPLE_PAIR',
  'STRAIGHT',
  'PAIR_STRAIGHT',
  'AIRPLANE',
  'FOUR_TWO_SINGLES',
  'FOUR_TWO_PAIRS',
  'BOMB',
  'ROCKET',
]);

function makePattern(type, mainRank, totalCards, sequenceLength = null, wingType = null) {
  return { type, mainRank, totalCards, sequenceLength, wingType };
}

function airplanePatterns(counts, totalCards) {
  const tripleRanks = sortedCountedRanks(counts).filter(
    (rank) => isStraightRank(rank) && counts.get(rank) >= 3,
  );
  const patterns = [];
  for (const run of consecutiveRuns(tripleRanks)) {
    for (let length = 2; length <= run.length; length += 1) {
      for (let start = 0; start + length <= run.length; start += 1) {
        const bodyRanks = run.slice(start, start + length);
        const bodySet = new Set(bodyRanks);
        const mainRank = bodyRanks[bodyRanks.length - 1];
        const remaining = new Map();
        let remainingTotal = 0;
        for (const [rank, count] of counts) {
          const left = count - (bodySet.has(rank) ? 3 : 0);
          if (left > 0) {
            remaining.set(rank, left);
            remainingTotal += left;
          }
        }
        if (remainingTotal === 0) {
          patterns.push(makePattern('AIRPLANE', mainRank, totalCards, length, 'none'));
          continue;
        }
        if (remainingTotal === length) {
          const wingsOk = [...remaining.keys()].every((rank) => !bodySet.has(rank));
          if (wingsOk) {
            patterns.push(makePattern('AIRPLANE', mainRank, totalCards, length, 'single'));
          }
          continue;
        }
        if (remainingTotal === 2 * length) {
          const wingEntries = [...remaining.entries()];
          const wingsOk =
            wingEntries.every(([rank, count]) => !bodySet.has(rank) && count === 2) &&
            wingEntries.length === length;
          if (wingsOk) {
            patterns.push(makePattern('AIRPLANE', mainRank, totalCards, length, 'pair'));
          }
        }
      }
    }
  }
  return patterns;
}

export function findAllPatterns(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return [];
  if (!cards.every(isKnownRank)) return [];
  const counts = countByRank(cards);
  const totalCards = cards.length;
  const ranks = sortedCountedRanks(counts);

  if (totalCards === 2 && counts.get('小王') === 1 && counts.get('大王') === 1) {
    return [makePattern('ROCKET', '大王', 2)];
  }
  if (totalCards === 1) {
    return [makePattern('SINGLE', ranks[0], 1)];
  }
  if (totalCards === 2 && ranks.length === 1) {
    return [makePattern('PAIR', ranks[0], 2)];
  }
  if (totalCards === 3 && ranks.length === 1) {
    return [makePattern('TRIPLE', ranks[0], 3)];
  }
  if (totalCards === 4 && ranks.length === 1) {
    return [makePattern('BOMB', ranks[0], 4)];
  }
  if (totalCards === 4 && ranks.length === 2) {
    const tripleRank = ranks.find((rank) => counts.get(rank) === 3);
    if (tripleRank) return [makePattern('TRIPLE_SINGLE', tripleRank, 4)];
    return [];
  }
  if (totalCards === 5 && ranks.length === 2) {
    const tripleRank = ranks.find((rank) => counts.get(rank) === 3);
    if (tripleRank) return [makePattern('TRIPLE_PAIR', tripleRank, 5)];
    return [];
  }
  if (totalCards === 6) {
    const quadRank = ranks.find((rank) => counts.get(rank) === 4);
    if (quadRank && ranks.every((rank) => rank === quadRank || counts.get(rank) <= 2)) {
      return [makePattern('FOUR_TWO_SINGLES', quadRank, 6)];
    }
  }
  if (totalCards === 8) {
    const quadRank = ranks.find((rank) => counts.get(rank) === 4);
    if (quadRank) {
      const others = ranks.filter((rank) => rank !== quadRank);
      if (others.length === 2 && others.every((rank) => counts.get(rank) === 2)) {
        return [makePattern('FOUR_TWO_PAIRS', quadRank, 8)];
      }
    }
  }
  if (totalCards >= 5 && ranks.length === totalCards) {
    const consecutive =
      RANK_VALUE[ranks[ranks.length - 1]] - RANK_VALUE[ranks[0]] === totalCards - 1;
    if (consecutive && ranks.every(isStraightRank)) {
      return [makePattern('STRAIGHT', ranks[ranks.length - 1], totalCards, totalCards)];
    }
  }
  if (totalCards >= 6 && totalCards % 2 === 0 && ranks.length === totalCards / 2) {
    const pairCount = totalCards / 2;
    const allPairs = ranks.every((rank) => counts.get(rank) === 2);
    const consecutive =
      RANK_VALUE[ranks[ranks.length - 1]] - RANK_VALUE[ranks[0]] === ranks.length - 1;
    if (allPairs && consecutive && ranks.every(isStraightRank) && pairCount >= 3) {
      return [makePattern('PAIR_STRAIGHT', ranks[ranks.length - 1], totalCards, pairCount)];
    }
  }
  const airplanes = airplanePatterns(counts, totalCards);
  if (airplanes.length > 0) return airplanes;
  return [];
}

export function canonicalPattern(patterns) {
  if (!patterns || patterns.length === 0) return null;
  return [...patterns].sort((a, b) => {
    const sequenceDiff = (b.sequenceLength || 0) - (a.sequenceLength || 0);
    if (sequenceDiff !== 0) return sequenceDiff;
    return compareRanks(a.mainRank, b.mainRank);
  })[0];
}

export function analyzePattern(cards) {
  return canonicalPattern(findAllPatterns(cards));
}

export function canBeat(candidate, last) {
  if (!candidate || !last) return false;
  if (last.type === 'ROCKET') return false;
  if (candidate.type === 'ROCKET') return true;
  if (candidate.type === 'BOMB') {
    if (last.type === 'BOMB') {
      return RANK_VALUE[candidate.mainRank] > RANK_VALUE[last.mainRank];
    }
    return true;
  }
  if (last.type === 'BOMB') return false;
  if (candidate.type !== last.type) return false;
  if (candidate.totalCards !== last.totalCards) return false;
  if (candidate.type === 'AIRPLANE' && candidate.wingType !== last.wingType) return false;
  return RANK_VALUE[candidate.mainRank] > RANK_VALUE[last.mainRank];
}

export function findBeatingPattern(cards, last) {
  const patterns = findAllPatterns(cards);
  const beating = patterns.filter((pattern) => canBeat(pattern, last));
  return canonicalPattern(beating);
}
