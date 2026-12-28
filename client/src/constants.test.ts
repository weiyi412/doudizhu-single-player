import { describe, expect, it } from 'vitest';
import { getCardCopyLabels, getPatternLabel, PATTERN_LABEL } from './constants';
import type { PatternType } from './types';

const EXPECTED_LABELS: Record<PatternType, string> = {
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

describe('牌型与牌面标签', () => {
  it('覆盖 12 种 PatternType 的中文标签', () => {
    expect(Object.keys(PATTERN_LABEL)).toHaveLength(12);
    for (const [type, label] of Object.entries(EXPECTED_LABELS)) {
      expect(
        getPatternLabel({
          type: type as PatternType,
          mainRank: '3',
          totalCards: 1,
          sequenceLength: null,
          wingType: null,
        }),
      ).toBe(label);
    }
  });

  it('飞机按 wingType 显示不带/带单/带对', () => {
    const base = {
      type: 'AIRPLANE' as const,
      mainRank: '4',
      totalCards: 6,
      sequenceLength: 2,
    };
    expect(getPatternLabel({ ...base, wingType: 'none' })).toBe('飞机');
    expect(getPatternLabel({ ...base, wingType: 'single' })).toBe('飞机带单');
    expect(getPatternLabel({ ...base, wingType: 'pair' })).toBe('飞机带对');
    expect(getPatternLabel(null)).toBe('');
  });

  it('同点数牌生成独立且可区分的无障碍标签', () => {
    expect(getCardCopyLabels(['3', '3', '4', '3', '大王'])).toEqual([
      '3 第 1 张',
      '3 第 2 张',
      '4 第 1 张',
      '3 第 3 张',
      '大王 第 1 张',
    ]);
  });
});
