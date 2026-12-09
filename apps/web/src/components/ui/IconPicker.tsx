const PRESETS = ['🌊', '🐚', '⚓', '🗼', '🌿', '🐟', '⛵', '🌅', '📖', '🎣', '🧭', '🌧️'];

/** Pick one emoji from a short list, or type or paste any emoji. Choosing none shows the app mark instead. */
export default function IconPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="icon-picker">
      <div className="icon-presets" role="listbox" aria-label="Site icon">
        <button type="button" role="option" aria-selected={value === ''} className={value === '' ? 'on' : ''} title="No icon" onClick={() => onChange('')}>∅</button>
        {PRESETS.map((e) => (
          <button key={e} type="button" role="option" aria-selected={value === e} className={value === e ? 'on' : ''} onClick={() => onChange(e)}>{e}</button>
        ))}
      </div>
      <input aria-label="Or type an emoji" className="icon-input" value={value} maxLength={8} placeholder="or type one" onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
