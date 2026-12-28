import type { CardPattern, GameState, PlayerState } from '../types';

const DEFAULT_HAND = [
  '3',
  '3',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
  '2',
  '小王',
  '大王',
];

export function makePlayers(hand: string[], landlordId: string | null = null): PlayerState[] {
  return [
    {
      id: 'player-0',
      name: '你',
      isHuman: true,
      isLandlord: landlordId === 'player-0',
      handCount: hand.length,
      hand: [...hand],
    },
    {
      id: 'player-1',
      name: '电脑A',
      isHuman: false,
      isLandlord: landlordId === 'player-1',
      handCount: 17,
    },
    {
      id: 'player-2',
      name: '电脑B',
      isHuman: false,
      isLandlord: landlordId === 'player-2',
      handCount: 17,
    },
  ];
}

export function makePattern(overrides: Partial<CardPattern> = {}): CardPattern {
  return {
    type: 'SINGLE',
    mainRank: '3',
    totalCards: 1,
    sequenceLength: null,
    wingType: null,
    ...overrides,
  };
}

export function createBiddingGame(overrides: Partial<GameState> = {}): GameState {
  return {
    id: 'game-1',
    phase: 'bidding',
    round: 1,
    humanPlayerId: 'player-0',
    players: makePlayers(DEFAULT_HAND),
    bottomCards: [],
    landlordId: null,
    currentPlayerId: 'player-0',
    bidding: {
      currentBid: 0,
      highestBidderId: null,
      bids: [],
    },
    lastPlay: null,
    passCount: 0,
    winner: null,
    events: [],
    ...overrides,
  };
}

export function createPlayingGame(overrides: Partial<GameState> = {}): GameState {
  return {
    ...createBiddingGame(),
    phase: 'playing',
    landlordId: 'player-0',
    players: makePlayers(DEFAULT_HAND, 'player-0'),
    bottomCards: ['7', '8', '9'],
    bidding: {
      currentBid: 1,
      highestBidderId: 'player-0',
      bids: [{ playerId: 'player-0', score: 1 }],
    },
    ...overrides,
  };
}
