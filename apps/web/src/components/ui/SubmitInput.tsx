/** A one-field form that submits on Enter (address bar and search box). */
export default function SubmitInput({ className, label, value, onChange, onSubmit, placeholder, spellCheck }: {
  className: string; label: string; value: string; onChange: (v: string) => void;
  onSubmit: () => void; placeholder: string; spellCheck?: boolean;
}) {
  return (
    <form className={className} onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
      <input aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} spellCheck={spellCheck} />
    </form>
  );
}
