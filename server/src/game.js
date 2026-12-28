import crypto from 'node:crypto';
import { createDeck, mulberry32, shuffle, sortCards } from './cards.js';
import { canonicalPattern, canBeat, findAllPatterns } from './patterns.js';
import { chooseAiBid, chooseAiMove } from './ai.js';

export const HUMAN_ID = 'player-0';
export const PLAYER_IDS = Object.freeze(['player-0', 'player-1', 'player-2']);
const PLAYER_NAMES = { 'player-0': '你', 'player-1': '电脑A', 'player-2': '电脑B' };

export const ERROR_STATUS = Object.freeze({
  INVALID_REQUEST: 400,
  INVALID_BID: 400,
  INVALID_CARDS: 400,
  INVALID_CARD_TYPE: 400,
  CANNOT_BEAT: 400,
  CANNOT_PASS_WHEN_LEADING: 400,
  GAME_NOT_FOUND: 404,
  NOT_YOUR_TURN: 409,
  WRONG_PHASE: 409,
});

export class GameError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'GameError';
    this.code = code;
    this.status = ERROR_STATUS[code] || 500;
  }
}

export function gameError(code, message) {
  return new GameError(code, message);
}

function nextPlayerId(playerId) {
  const index = PLAYER_IDS.indexOf(playerId);
  return PLAYER_IDS[(index + 1) % PLAYER_IDS.length];
}

function requirePlayer(game, playerId) {
  const player = game.players.find((item) => item.id === playerId);
  if (!player) throw gameError('NOT_YOUR_TURN', '无效的玩家');
  return player;
}

function dealCards(rng) {
  const deck = shuffle(createDeck(), rng);
  return {
    hands: [
      sortCards(deck.slice(0, 17)),
      sortCards(deck.slice(17, 34)),
      sortCards(deck.slice(34, 51)),
    ],
    bottomCards: sortCards(deck.slice(51, 54)),
  };
}

function pushEvent(game, event) {
  game.seq += 1;
  game.events.push({ seq: game.seq, ...event });
}

export function createGame(options = {}) {
  const rng = options.seed !== undefined ? mulberry32(options.seed) : Math.random;
  const { hands, bottomCards } = dealCards(rng);
  return {
    id: options.id || crypto.randomUUID(),
    rng,
    phase: 'bidding',
    round: 1,
    humanPlayerId: HUMAN_ID,
    players: PLAYER_IDS.map((id, index) => ({
      id,
      name: PLAYER_NAMES[id],
      isHuman: id === HUMAN_ID,
      isLandlord: false,
      hand: hands[index],
    })),
    bottomCards,
    landlordId: null,
    currentPlayerId: HUMAN_ID,
    bidding: { currentBid: 0, highestBidderId: null, bids: [] },
    lastPlay: null,
    passCount: 0,
    winner: null,
    events: [],
    seq: 0,
  };
}

function finishBidding(game) {
  const landlordId = game.bidding.highestBidderId;
  if (!landlordId) throw new Error('finishBidding called without a bidder');
  const landlord = requirePlayer(game, landlordId);
  game.landlordId = landlordId;
  landlord.isLandlord = true;
  landlord.hand = sortCards([...landlord.hand, ...game.bottomCards]);
  game.phase = 'playing';
  game.currentPlayerId = landlordId;
  game.lastPlay = null;
  game.passCount = 0;
}

function redeal(game) {
  game.round += 1;
  const { hands, bottomCards } = dealCards(game.rng);
  game.players.forEach((player, index) => {
    player.hand = hands[index];
    player.isLandlord = false;
  });
  game.bottomCards = bottomCards;
  game.landlordId = null;
  game.bidding = { currentBid: 0, highestBidderId: null, bids: [] };
  game.phase = 'bidding';
  game.currentPlayerId = HUMAN_ID;
  game.lastPlay = null;
  game.passCount = 0;
  pushEvent(game, { type: 'redeal' });
}

export function applyBid(game, playerId, score) {
  if (game.phase !== 'bidding') throw gameError('WRONG_PHASE', '当前阶段不能叫分');
  if (game.currentPlayerId !== playerId) throw gameError('NOT_YOUR_TURN', '还没轮到你叫分');
  if (!Number.isInteger(score) || score < 0 || score > 3) {
    throw gameError('INVALID_BID', '叫分必须为 0、1、2、3 的整数');
  }
  if (score > 0 && score <= game.bidding.currentBid) {
    throw gameError('INVALID_BID', `叫分必须高于当前最高分（${game.bidding.currentBid} 分）`);
  }
  game.bidding.bids.push({ playerId, score });
  pushEvent(game, { type: 'bid', playerId, score });
  if (score > 0) {
    game.bidding.currentBid = score;
    game.bidding.highestBidderId = playerId;
  }
  if (score === 3) {
    finishBidding(game);
    return game;
  }
  if (game.bidding.bids.length >= 3) {
    if (game.bidding.currentBid > 0) finishBidding(game);
    else redeal(game);
    return game;
  }
  game.currentPlayerId = nextPlayerId(playerId);
  return game;
}

export function applyPlay(game, playerId, cards) {
  if (game.phase !== 'playing') throw gameError('WRONG_PHASE', '当前阶段不能出牌');
  if (game.currentPlayerId !== playerId) throw gameError('NOT_YOUR_TURN', '还没轮到你出牌');
  const player = requirePlayer(game, playerId);
  if (!Array.isArray(cards) || cards.length === 0) {
    throw gameError('INVALID_CARDS', '请选择要出的牌');
  }
  const handCounts = new Map();
  for (const card of player.hand) {
    handCounts.set(card, (handCounts.get(card) || 0) + 1);
  }
  const requestedCounts = new Map();
  for (const card of cards) {
    if (typeof card !== 'string' || !handCounts.has(card)) {
      throw gameError('INVALID_CARDS', '所选牌不在你的手牌中');
    }
    const used = (requestedCounts.get(card) || 0) + 1;
    if (used > handCounts.get(card)) {
      throw gameError('INVALID_CARDS', '所选牌不在你的手牌中');
    }
    requestedCounts.set(card, used);
  }
  const patterns = findAllPatterns(cards);
  if (patterns.length === 0) throw gameError('INVALID_CARD_TYPE', '所选牌不构成合法牌型');
  let pattern;
  if (game.lastPlay === null) {
    pattern = canonicalPattern(patterns);
  } else {
    const beating = patterns.filter((item) => canBeat(item, game.lastPlay.pattern));
    if (beating.length === 0) throw gameError('CANNOT_BEAT', '所选牌压不过上一手牌');
    pattern = canonicalPattern(beating);
  }
  const removeCounts = new Map(requestedCounts);
  player.hand = player.hand.filter((card) => {
    const count = removeCounts.get(card) || 0;
    if (count > 0) {
      removeCounts.set(card, count - 1);
      return false;
    }
    return true;
  });
  const playedCards = [...cards];
  game.lastPlay = { playerId, cards: playedCards, pattern };
  game.passCount = 0;
  pushEvent(game, { type: 'play', playerId, cards: playedCards, pattern });
  if (player.hand.length === 0) {
    const side = playerId === game.landlordId ? 'landlord' : 'peasants';
    game.winner = { side, playerId };
    game.phase = 'finished';
    game.currentPlayerId = playerId;
    pushEvent(game, { type: 'finish', playerId, winnerSide: side });
    return game;
  }
  game.currentPlayerId = nextPlayerId(playerId);
  return game;
}

export function applyPass(game, playerId) {
  if (game.phase !== 'playing') throw gameError('WRONG_PHASE', '当前阶段不能过牌');
  if (game.currentPlayerId !== playerId) throw gameError('NOT_YOUR_TURN', '还没轮到你操作');
  if (game.lastPlay === null) {
    throw gameError('CANNOT_PASS_WHEN_LEADING', '你是本轮首出，不能过牌');
  }
  pushEvent(game, { type: 'pass', playerId });
  game.passCount += 1;
  if (game.passCount >= 2) {
    const leaderId = game.lastPlay.playerId;
    game.lastPlay = null;
    game.passCount = 0;
    game.currentPlayerId = leaderId;
    return game;
  }
  game.currentPlayerId = nextPlayerId(playerId);
  return game;
}

export function advanceAi(game, maxSteps = 1000) {
  let steps = 0;
  while (game.phase !== 'finished' && game.currentPlayerId !== HUMAN_ID) {
    steps += 1;
    if (steps > maxSteps) throw new Error('AI 行动次数超过安全上限');
    const playerId = game.currentPlayerId;
    if (game.phase === 'bidding') {
      applyBid(game, playerId, chooseAiBid(game, playerId));
      continue;
    }
    const move = chooseAiMove(game, playerId);
    if (move === null) applyPass(game, playerId);
    else applyPlay(game, playerId, move.cards);
  }
  return game;
}

export function toPublicState(game) {
  return {
    id: game.id,
    phase: game.phase,
    round: game.round,
    humanPlayerId: HUMAN_ID,
    players: game.players.map((player) => {
      const state = {
        id: player.id,
        name: player.name,
        isHuman: player.isHuman,
        isLandlord: player.isLandlord,
        handCount: player.hand.length,
      };
      if (player.isHuman) state.hand = [...player.hand];
      return state;
    }),
    bottomCards: game.phase === 'bidding' ? [] : [...game.bottomCards],
    landlordId: game.landlordId,
    currentPlayerId: game.currentPlayerId,
    bidding: {
      currentBid: game.bidding.currentBid,
      highestBidderId: game.bidding.highestBidderId,
      bids: game.bidding.bids.map((bid) => ({ playerId: bid.playerId, score: bid.score })),
    },
    lastPlay: game.lastPlay
      ? {
        playerId: game.lastPlay.playerId,
        cards: [...game.lastPlay.cards],
        pattern: { ...game.lastPlay.pattern },
      }
      : null,
    passCount: game.passCount,
    winner: game.winner ? { ...game.winner } : null,
    events: structuredClone(game.events),
  };
}
