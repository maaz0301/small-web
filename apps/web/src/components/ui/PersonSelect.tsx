import type { Person } from '@small-web/shared';

/** Name picker (there are no accounts: a name is who the history belongs to). */
export default function PersonSelect({ people, value, onChange, label }: { people: Person[]; value: string; onChange: (id: string) => void; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
    </select>
  );
}
