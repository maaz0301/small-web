'use client';
import { useState } from 'react';
import type { Person } from '@small-web/shared';
import { api } from '@/lib/api';
import Modal from './ui/Modal';
import Field from './ui/Field';
import Segmented from './ui/Segmented';
import Message from './ui/Message';

type Role = Person['role'];
interface Props { onClose: () => void; onAdded: (p: Person) => void }

/** There are no accounts: a person is just a name to browse or publish as, and the history belongs to it. */
export default function AddPersonDialog({ onClose, onAdded }: Props) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('both');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError('Type a name.');
    setBusy(true); setError('');
    try { onAdded(await api.addPerson(name, role)); }
    catch (err: any) { setError(err.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Add a person" size="sm" onClose={onClose}>
      <form className="modal-pad form" onSubmit={submit}>
        <Field label="Name"><input autoFocus value={name} maxLength={30} onChange={(e) => setName(e.target.value)} placeholder="e.g. Gita" /></Field>
        <Field label="Can">
          <Segmented label="Role" value={role} onChange={setRole}
            options={[{ value: 'browser', label: 'Browse' }, { value: 'publisher', label: 'Publish' }, { value: 'both', label: 'Both' }]} />
        </Field>
        <Message className="small">Each person has their own history and back/forward trail.</Message>
        {error && <Message kind="err">{error}</Message>}
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy}>{busy ? 'Adding…' : 'Add person'}</button>
        </div>
      </form>
    </Modal>
  );
}
