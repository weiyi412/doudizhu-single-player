import { PlayingCard } from './PlayingCard';

interface BottomCardsProps {
  cards: string[];
  landlordName: string | null;
}

export function BottomCards({ cards, landlordName }: BottomCardsProps) {
  const revealed = cards.length === 3;

  return (
    <section className="bottom-cards" aria-label="底牌">
      <div className="bottom-cards__header">
        <span className="bottom-cards__label">底牌</span>
        <span className="bottom-cards__hint">
          {landlordName ? `归 ${landlordName}` : '叫分后揭晓'}
        </span>
      </div>
      <div className="bottom-cards__row">
        {revealed
          ? cards.map((card, index) => (
              <PlayingCard key={`${card}-${index}`} value={card} size="small" />
            ))
          : Array.from({ length: 3 }, (_, index) => (
              <PlayingCard key={index} size="small" faceDown />
            ))}
      </div>
    </section>
  );
}
