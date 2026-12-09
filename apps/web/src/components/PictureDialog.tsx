'use client';
import { useRef, useState } from 'react';
import type { Person } from '@small-web/shared';
import { api } from '@/lib/api';
import { toAvatar } from '@/lib/image';
import Modal from './ui/Modal';
import Avatar from './ui/Avatar';
import Message from './ui/Message';

/** Choose, replace or remove the picture shown for one person. The picture is cropped to a small square first. */
export default function PictureDialog({ person, onClose, onSaved }: { person: Person; onClose: () => void; onSaved: (p: Person) => void }) {
  const [draft, setDraft] = useState<string | null | undefined>(undefined); // undefined = unchanged, null = remove
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const shown = draft === undefined ? person.avatar : draft ?? undefined;

  async function choose(f?: File) {
    if (!f) return;
    setError('');
    try { setDraft(await toAvatar(f)); } catch (e: any) { setError(e.message); }
  }
  async function save() {
    if (draft === undefined) return onClose();
    setBusy(true); setError('');
    try {
      if (draft) await api.setAvatar(person.id, draft); else await api.clearAvatar(person.id);
      const { avatar: _old, ...rest } = person;
      onSaved(draft ? { ...rest, avatar: draft } : rest);
    } catch (e: any) { setError(e.message); }
    finally { setBusy(false); }
  }

  return (
    <Modal title={`Picture for ${person.name}`} size="sm" onClose={onClose}>
      <div className="modal-pad form">
        <div className="picture-preview"><Avatar name={person.name} src={shown} size={96} /></div>
        <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
        <div className="actions picture-actions">
          <button type="button" onClick={() => file.current?.click()}>{shown ? 'Choose another…' : 'Choose a picture…'}</button>
          {shown && <button type="button" onClick={() => setDraft(null)}>Remove picture</button>}
        </div>
        <Message className="small">The picture is cropped to a square and shrunk to 128 px. It shows next to {person.name}'s name.</Message>
        {error && <Message kind="err">{error}</Message>}
        <div className="actions">
          <button type="button" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={busy || draft === undefined} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </Modal>
  );
}
