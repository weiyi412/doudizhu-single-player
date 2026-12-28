import { LogoMark } from './LogoMark';
import { Spinner } from './Spinner';

export function LoadingScreen() {
  return (
    <div className="screen-center loading-screen" role="status" aria-live="polite">
      <div className="loading-screen__mark">
        <LogoMark size={56} />
      </div>
      <Spinner size="lg" label="正在洗牌" />
      <h1 className="loading-screen__title">正在洗牌…</h1>
      <p className="loading-screen__subtitle">斗地主 · 单机三人局</p>
    </div>
  );
}
