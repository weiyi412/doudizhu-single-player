import { getCardCopyLabels } from '../constants';
import { Badge } from './Badge';
import { PlayingCard } from './PlayingCard';
import { Spinner } from './Spinner';

interface HandAreaProps {
  hand: string[];
  selected: number[];
  disabled: boolean;
  pending: boolean;
  identity: string;
  onToggle: (index: number) => void;
}

export function HandArea({
  hand,
  selected,
  disabled,
  pending,
  identity,
  onToggle,
}: HandAreaProps) {
  const selectedSet = new Set(selected);
  const labels = getCardCopyLabels(hand);
  const identityTone =
    identity === '地主' ? 'gold' : identity === '农民' ? 'green' : 'neutral';

  return (
    <section className="hand-area" aria-label="我的手牌">
      <header className="hand-area__header">
        <div className="hand-area__heading">
          <h2 className="hand-area__title">我的手牌</h2>
          <Badge tone={identityTone}>{identity}</Badge>
          <span className="hand-area__count">{hand.length} 张</span>
        </div>
        <div className="hand-area__meta">
          {pending && (
            <span className="hand-area__thinking">
              <Spinner size="sm" />
              电脑思考中…
            </span>
          )}
          {selected.length > 0 && (
            <span className="hand-area__selected">已选 {selected.length} 张</span>
          )}
        </div>
      </header>

      <div
        className={`hand-cards ${disabled ? 'is-disabled' : ''}`.trim()}
        role="group"
        aria-label="手牌列表"
      >
        {hand.length === 0 ? (
          <p className="hand-area__empty">暂无手牌</p>
        ) : (
          hand.map((card, index) => {
            const isSelected = selectedSet.has(index);
            return (
              <PlayingCard
                key={`${index}-${card}`}
                value={card}
                size="hand"
                selected={isSelected}
                disabled={disabled}
                onClick={() => onToggle(index)}
                ariaLabel={labels[index]}
                style={{ zIndex: isSelected ? 80 : index + 1 }}
              />
            );
          })
        )}
      </div>
    </section>
  );
}
