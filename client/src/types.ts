export type Phase = 'bidding' | 'playing' | 'finished';

export type PatternType =
  | 'SINGLE'
  | 'PAIR'
  | 'TRIPLE'
  | 'TRIPLE_SINGLE'
  | 'TRIPLE_PAIR'
  | 'STRAIGHT'
  | 'PAIR_STRAIGHT'
  | 'AIRPLANE'
  | 'FOUR_TWO_SINGLES'
  | 'FOUR_TWO_PAIRS'
  | 'BOMB'
  | 'ROCKET';

export type WingType = 'none' | 'single' | 'pair';

export interface CardPattern {
  type: PatternType;
  mainRank: string;
  totalCards: number;
  sequenceLength: number | null;
  wingType: WingType | null;
}

export interface PlayerState {
  id: string;
  name: string;
  isHuman: boolean;
  isLandlord: boolean;
  handCount: number;
  hand?: string[];
}

export interface BidRecord {
  playerId: string;
  score: number;
}

export interface BiddingState {
  currentBid: number;
  highestBidderId: string | null;
  bids: BidRecord[];
}

export interface LastPlay {
  playerId: string;
  cards: string[];
  pattern: CardPattern;
}

export interface Winner {
  side: 'landlord' | 'peasants';
  playerId: string;
}

export type GameEvent =
  | { seq: number; type: 'bid'; playerId: string; score: number }
  | { seq: number; type: 'play'; playerId: string; cards: string[]; pattern: CardPattern }
  | { seq: number; type: 'pass'; playerId: string }
  | { seq: number; type: 'redeal' }
  | { seq: number; type: 'finish'; playerId: string; winnerSide: 'landlord' | 'peasants' };

export interface GameState {
  id: string;
  phase: Phase;
  round: number;
  humanPlayerId: string;
  players: PlayerState[];
  bottomCards: string[];
  landlordId: string | null;
  currentPlayerId: string;
  bidding: BiddingState;
  lastPlay: LastPlay | null;
  passCount: number;
  winner: Winner | null;
  events: GameEvent[];
}

export interface ApiSuccess {
  ok: true;
  game: GameState;
}

export interface ApiErrorBody {
  ok: false;
  error: string;
  code: string;
}

export type BidScore = 0 | 1 | 2 | 3;
