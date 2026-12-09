import { useEffect, useRef, useState } from 'react';
import { GuestVictorySignupPrompt } from './GuestVictorySignupPrompt';

export function GuestVictorySignupOverlay() {
  const [isDismissed, setIsDismissed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element || isDismissed) return;
    const board = element.closest('.game-board-shell');
    element.showModal();
    return () => {
      element.close();
      // The Guess button is disabled after a win, so focus a result action if needed.
      if (board?.isConnected && document.activeElement === document.body) {
        board.querySelector<HTMLElement>('a[href], button:not(:disabled)')?.focus({ preventScroll: true });
      }
    };
  }, [isDismissed]);

  if (isDismissed) {
    return null;
  }

  return (
    <dialog
      ref={dialog}
      className="guest-victory-signup-overlay"
      aria-label="Sign up to save your win"
      onCancel={event => { event.preventDefault(); setIsDismissed(true); }}
      onClick={event => { if (event.target === event.currentTarget) setIsDismissed(true); }}
    >
      <div className="guest-victory-signup-overlay-panel glass-card">
        <header className="guest-victory-signup-overlay-header">
          <p className="card-kicker">Save This Win</p>
          <button
            className="guest-victory-signup-overlay-close"
            type="button"
            aria-label="Close sign up popup"
            autoFocus
            onClick={() => setIsDismissed(true)}
          >
            Close
          </button>
        </header>
        <GuestVictorySignupPrompt />
      </div>
    </dialog>
  );
}
