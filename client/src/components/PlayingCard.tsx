import type { CSSProperties } from 'react';
import { isJokerCard, isRedCard } from '../constants';

export type PlayingCardSize = 'hand' | 'table' | 'small';

interface PlayingCardProps {
  value?: string;
  size?: PlayingCardSize;
  selected?: boolean;
  faceDown?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
  style?: CSSProperties;
}

export function PlayingCard({
  value,
  size = 'hand',
  selected = false,
  faceDown = false,
  disabled = false,
  onClick,
  ariaLabel,
  className = '',
  style,
}: PlayingCardProps) {
  if (faceDown) {
    return (
      <div
        className={`playing-card playing-card--${size} playing-card--back ${className}`.trim()}
        role="img"
        aria-label="牌背"
        style={style}
      >
        <span className="playing-card__back-mark" aria-hidden="true" />
      </div>
    );
  }

  const card = value ?? '';
  const classes = [
    'playing-card',
    `playing-card--${size}`,
    isRedCard(card) ? 'is-red' : '',
    isJokerCard(card) ? 'is-joker' : '',
    card === '10' ? 'is-ten' : '',
    selected ? 'is-selected' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <span className="playing-card__rank">{card}</span>
      <span className="playing-card__shine" aria-hidden="true" />
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={classes}
        style={style}
        aria-label={ariaLabel ?? card}
        aria-pressed={selected}
        disabled={disabled}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return (
    <div className={classes} style={style} role="img" aria-label={ariaLabel ?? card}>
      {content}
    </div>
  );
}
