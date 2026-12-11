import { useEffect, useId, useRef, useState } from 'react';

interface Props {
  label: string;
  disabled: boolean;
  tooltip: string;
  practice: boolean;
  onAction: () => void;
}

export function HintControl({ label, disabled, tooltip, practice, onAction }: Props) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const giveUp = label === 'Give Up';
  const confirming = open && giveUp && !disabled;

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!confirming) return;
    cancel.current?.focus({ preventScroll: true });
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Node && !wrap.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [confirming]);

  return <div className="hint-trigger-wrap" ref={wrap} onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
  }} onKeyDown={e => {
    if (confirming && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  }}>
    <button className="secondary-button hint-trigger-button" ref={trigger} type="button" disabled={disabled}
      aria-describedby={confirming ? undefined : id + '-tip'} aria-haspopup={giveUp ? 'dialog' : undefined}
      aria-expanded={giveUp ? confirming : undefined} aria-controls={confirming ? id : undefined}
      onClick={() => { if (giveUp) setOpen(v => !v); else onAction(); }}>
      {label}
    </button>
    {confirming ? <div className="give-up-confirm" id={id} role="dialog" aria-labelledby={id + '-title'} aria-describedby={id + '-detail'}>
      <strong id={id + '-title'}>Give up this game?</strong>
      <p id={id + '-detail'}>{practice ? 'This will reveal the answer.' : 'This will reveal the answer and count as a loss.'}</p>
      <div className="give-up-actions">
        <button ref={cancel} type="button" onClick={close}>Keep playing</button>
        <button type="button" onClick={() => { setOpen(false); onAction(); }}>Give up</button>
      </div>
    </div> : <span id={id + '-tip'} className="hint-trigger-tooltip" role="tooltip">{tooltip}</span>}
  </div>;
}
