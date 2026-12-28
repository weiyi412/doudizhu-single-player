import { Button } from './Button';
import { LogoMark } from './LogoMark';

interface ErrorScreenProps {
  title: string;
  message: string;
  actionLabel: string;
  onAction: () => void;
}

export function ErrorScreen({ title, message, actionLabel, onAction }: ErrorScreenProps) {
  return (
    <main className="screen-center error-screen" aria-labelledby="error-screen-title">
      <div className="error-screen__card">
        <div className="error-screen__mark">
          <LogoMark size={48} />
        </div>
        <span className="error-screen__icon" aria-hidden="true">
          !
        </span>
        <h1 id="error-screen-title" className="error-screen__title">
          {title}
        </h1>
        <p className="error-screen__message" role="alert">
          {message}
        </p>
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>
    </main>
  );
}
