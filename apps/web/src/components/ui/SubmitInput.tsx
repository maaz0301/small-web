import type { ReactNode, Ref } from 'react';

/** A one-field form that submits on Enter (address bar and search box). An optional icon sits inside the pill. */
export default function SubmitInput({ className, label, value, onChange, onSubmit, placeholder, spellCheck, icon, inputRef }: {
  className: string; label: string; value: string; onChange: (v: string) => void;
  onSubmit: () => void; placeholder: string; spellCheck?: boolean; icon?: ReactNode; inputRef?: Ref<HTMLInputElement>;
}) {
  return (
    <form className={className} onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      {icon && <span className="field-ico">{icon}</span>}
      <input ref={inputRef} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.currentTarget.select()} placeholder={placeholder} spellCheck={spellCheck} />
    </form>
  );
}
