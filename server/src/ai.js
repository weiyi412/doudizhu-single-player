import {
  RANK_VALUE,
  compareRanks,
  consecutiveRuns,
  countByRank,
  isStraightRank,
  sortCards,
  sortedCountedRanks,
} from './cards.js';
import { canonicalPattern, canBeat, findAllPatterns } from './patterns.js';

export function evaluateHandStrength(hand) {
  const counts = countByRank(hand);
  let strength = 0;
  for (const [rank, count] of counts) {
    const value = RANK_VALUE[rank];
    if (value === 17) strength += 4;
    else if (value === 16) strength += 3;
    else if (value === 15) strength += 2 * count;
    else if (value === 14) strength += count;
    else if (value === 13) strength += 0.5 * count;
    if (count === 4) strength += 4;
  }
  if (counts.has('小王') && counts.has('大王')) strength += 2;
  return strength;
}

export function chooseAiBid(game, playerId) {
  const { currentBid } = game.bidding;
  if (game.round >= 3 && currentBid === 0 && playerId === 'player-1') {
    return 1;
  }
  const player = game.players.find((item) => item.id === playerId);
  if (!player) return 0;
  const strength = evaluateHandStrength(player.hand);
  let desired = 0;
  if (strength >= 12) desired = 3;
  else if (strength >= 8) desired = 2;
  else if (strength >= 4) desired = 1;
  return desired > currentBid ? desired : 0;
}

export function generateCandidateMoves(hand) {
  const counts = countByRank(hand);
  const ranks = sortedCountedRanks(counts);
  const moves = [];
  const seen = new Set();
  const add = (cards) => {
    const sorted = sortCards(cards);
    const key = sorted.join('|');
    if (seen.has(key)) return;
    seen.add(key);
    moves.push(sorted);
  };

  for (const rank of ranks) {
    const count = counts.get(rank);
    add([rank]);
    if (count >= 2) add([rank, rank]);
    if (count >= 3) add([rank, rank, rank]);
    if (count === 4) add([rank, rank, rank, rank]);
  }
  if (counts.get('小王') && counts.get('大王')) add(['小王', '大王']);

  for (const triple of ranks) {
    if (counts.get(triple) < 3) continue;
    for (const other of ranks) {
      if (other === triple) continue;
      if (counts.get(other) >= 1) add([triple, triple, triple, other]);
      if (counts.get(other) >= 2) add([triple, triple, triple, other, other]);
    }
  }

  const straightRanks = ranks.filter((rank) => isStraightRank(rank) && counts.get(rank) >= 1);
  for (const run of consecutiveRuns(straightRanks)) {
    for (let length = 5; length <= run.length; length += 1) {
      for (let start = 0; start + length <= run.length; start += 1) {
        add(run.slice(start, start + length));
      }
    }
  }

  const pairRanks = ranks.filter((rank) => isStraightRank(rank) && counts.get(rank) >= 2);
  for (const run of consecutiveRuns(pairRanks)) {
    for (let length = 3; length <= run.length; length += 1) {
      for (let start = 0; start + length <= run.length; start += 1) {
        const cards = [];
        for (const rank of run.slice(start, start + length)) cards.push(rank, rank);
        add(cards);
      }
    }
  }

  const tripleRanks = ranks.filter((rank) => isStraightRank(rank) && counts.get(rank) >= 3);
  for (const run of consecutiveRuns(tripleRanks)) {
    for (let length = 2; length <= run.length; length += 1) {
      for (let start = 0; start + length <= run.length; start += 1) {
        const bodyRanks = run.slice(start, start + length);
        const bodySet = new Set(bodyRanks);
        const body = [];
        for (const rank of bodyRanks) body.push(rank, rank, rank);
        add(body);
        const remainingCounts = new Map();
        for (const [rank, count] of counts) {
          if (bodySet.has(rank)) continue;
          remainingCounts.set(rank, count);
        }
        const nonBodyRanks = [...remainingCounts.keys()].sort(compareRanks);
        const singleWings = [];
        for (const rank of nonBodyRanks) {
          const count = remainingCounts.get(rank);
          for (let index = 0; index < count && singleWings.length < length; index += 1) {
            singleWings.push(rank);
          }
        }
        if (singleWings.length === length) add([...body, ...singleWings]);
        const wingPairRanks = nonBodyRanks.filter((rank) => remainingCounts.get(rank) >= 2);
        if (wingPairRanks.length >= length) {
          const wings = [];
          for (const rank of wingPairRanks.slice(0, length)) wings.push(rank, rank);
          add([...body, ...wings]);
        }
      }
    }
  }

  for (const rank of ranks) {
    if (counts.get(rank) !== 4) continue;
    const otherCards = [];
    for (const other of ranks) {
      if (other === rank) continue;
      for (let index = 0; index < counts.get(other); index += 1) otherCards.push(other);
    }
    if (otherCards.length >= 2) {
      add([rank, rank, rank, rank, otherCards[0], otherCards[1]]);
    }
    const wingPairRanks = ranks.filter((other) => other !== rank && counts.get(other) >= 2);
    if (wingPairRanks.length >= 2) {
      add([
        rank, rank, rank, rank,
        wingPairRanks[0], wingPairRanks[0],
        wingPairRanks[1], wingPairRanks[1],
      ]);
    }
  }

  return moves;
}

function moveCost(move, leading) {
  const { pattern } = move;
  let category = 0;
  if (pattern.type === 'BOMB') category = 1;
  else if (pattern.type === 'ROCKET') category = 2;
  if (leading) {
    return [category, -pattern.totalCards, RANK_VALUE[pattern.mainRank]];
  }
  return [category, RANK_VALUE[pattern.mainRank], pattern.totalCards];
}

function compareCost(a, b) {
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

export function chooseAiMove(game, playerId) {
  const player = game.players.find((item) => item.id === playerId);
  if (!player) return null;
  const last = game.lastPlay;
  const leading = last === null;
  const options = [];
  for (const cards of generateCandidateMoves(player.hand)) {
    const patterns = findAllPatterns(cards);
    if (patterns.length === 0) continue;
    if (leading) {
      const pattern = canonicalPattern(patterns);
      if (pattern) options.push({ cards, pattern });
      continue;
    }
    const beating = patterns.filter((pattern) => canBeat(pattern, last.pattern));
    if (beating.length === 0) continue;
    const pattern = canonicalPattern(beating);
    if (pattern) options.push({ cards, pattern });
  }
  if (options.length === 0) {
    if (!leading) return null;
    const lowest = sortCards(player.hand)[0];
    return { cards: [lowest], pattern: canonicalPattern(findAllPatterns([lowest])) };
  }
  options.sort((a, b) => compareCost(moveCost(a, leading), moveCost(b, leading)));
  return options[0];
}
