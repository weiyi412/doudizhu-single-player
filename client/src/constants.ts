import type { CardPattern, GameEvent, PatternType } from './types';

export const HUMAN_ID = 'player-0';

export const RANK_ORDER = [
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
] as const;

export const PATTERN_LABEL: Record<PatternType, string> = {
  SINGLE: '单张',
  PAIR: '对子',
  TRIPLE: '三张',
  TRIPLE_SINGLE: '三带一',
  TRIPLE_PAIR: '三带二',
  STRAIGHT: '顺子',
  PAIR_STRAIGHT: '连对',
  AIRPLANE: '飞机',
  FOUR_TWO_SINGLES: '四带两单',
  FOUR_TWO_PAIRS: '四带两对',
  BOMB: '炸弹',
  ROCKET: '火箭',
};

export function getPatternLabel(pattern: CardPattern | null | undefined): string {
  if (!pattern) return '';
  if (pattern.type === 'AIRPLANE') {
    if (pattern.wingType === 'single') return '飞机带单';
    if (pattern.wingType === 'pair') return '飞机带对';
    return '飞机';
  }
  return PATTERN_LABEL[pattern.type];
}

export function isRedCard(card: string): boolean {
  return card === '2' || card === '小王' || card === '大王';
}

export function isJokerCard(card: string): boolean {
  return card === '小王' || card === '大王';
}

export function getPlayerName(
  playerId: string | null | undefined,
  players: Array<{ id: string; name: string }>,
): string {
  if (!playerId) return '未知玩家';
  return players.find((player) => player.id === playerId)?.name ?? playerId;
}

export function formatCompactEvent(event: GameEvent): string {
  switch (event.type) {
    case 'bid':
      return event.score === 0 ? '不叫' : `叫 ${event.score} 分`;
    case 'play':
      return `出 ${event.cards.join(' ')}（${getPatternLabel(event.pattern)}）`;
    case 'pass':
      return '不出';
    case 'redeal':
      return '重新发牌';
    case 'finish':
      return event.winnerSide === 'landlord' ? '出完 · 地主获胜' : '出完 · 农民获胜';
  }
}

export function formatEventDescription(
  event: GameEvent,
  playerName: (playerId: string) => string,
): string {
  switch (event.type) {
    case 'bid':
      return `${playerName(event.playerId)}${event.score === 0 ? '不叫' : `叫 ${event.score} 分`}`;
    case 'play':
      return `${playerName(event.playerId)}出 ${event.cards.join(' ')}（${getPatternLabel(event.pattern)}）`;
    case 'pass':
      return `${playerName(event.playerId)}不出`;
    case 'redeal':
      return '三家都不叫，重新发牌';
    case 'finish':
      return `${playerName(event.playerId)}出完 · ${
        event.winnerSide === 'landlord' ? '地主获胜' : '农民获胜'
      }`;
  }
}

export function getCardCopyLabels(hand: string[]): string[] {
  const seen = new Map<string, number>();
  return hand.map((card) => {
    const copyIndex = seen.get(card) ?? 0;
    seen.set(card, copyIndex + 1);
    return `${card} 第 ${copyIndex + 1} 张`;
  });
}
