import { useEffect, useState, type ReactNode } from 'react';

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onPop = () => onClose();
    history.pushState({ sheet: true }, '');
    window.addEventListener('popstate', onPop); // Android back button closes the sheet
    return () => {
      window.removeEventListener('popstate', onPop);
      if (history.state?.sheet) history.back();
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="grab" />
        {title && <h3>{title}</h3>}
        {children}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T | undefined; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({ value, onChange, step = 1, min = 0, max = 999, label }: {
  value: number | undefined; onChange: (v: number | undefined) => void; step?: number; min?: number; max?: number; label: string;
}) {
  const bump = (d: number) => onChange(Math.min(max, Math.max(min, Math.round(((value ?? 0) + d) * 10) / 10)));
  return (
    <label className="field">
      <span>{label}</span>
      <div className="stepper">
        <button type="button" aria-label={`Less ${label}`} onClick={() => bump(-step)}>−</button>
        <input className="input" inputMode="decimal" value={value ?? ''} placeholder="–"
          onChange={(e) => { const n = parseFloat(e.target.value); onChange(Number.isFinite(n) ? n : undefined); }} />
        <button type="button" aria-label={`More ${label}`} onClick={() => bump(step)}>+</button>
      </div>
    </label>
  );
}

export function ScoreRing({ score, size = 64 }: { score: number; size?: number }) {
  const r = size / 2 - 6, c = 2 * Math.PI * r;
  const color = score >= 8 ? 'var(--ok)' : score >= 5 ? 'var(--due)' : 'var(--late)';
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface2)" strokeWidth="7" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
          strokeDasharray={`${(c * score) / 10} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      <span style={{ fontSize: size * 0.32 }}>{score}</span>
    </div>
  );
}

export function useBlobUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) { setUrl(undefined); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function BlobImg({ blob, className, alt = '' }: { blob: Blob | undefined; className?: string; alt?: string }) {
  const url = useBlobUrl(blob);
  return url ? <img src={url} className={className} alt={alt} draggable={false} /> : <div className={className} />;
}

let toastSet: ((s: string | null) => void) | null = null;
export function toast(msg: string) { toastSet?.(msg); }

export function ToastHost() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { toastSet = setMsg; return () => { toastSet = null; }; }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3200);
    return () => clearTimeout(t);
  }, [msg]);
  return msg ? <div className="toast" role="status" onClick={() => setMsg(null)}>{msg}</div> : null;
}

export function Badge({ status }: { status: string }) {
  return <span className={`badge b-${status}`}>{status}</span>;
}
