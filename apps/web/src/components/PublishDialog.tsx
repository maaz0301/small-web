'use client';
import { useEffect, useState } from 'react';
import type { Person } from '@small-web/shared';
import { parseAddress } from '@small-web/shared';
import { api } from '@/lib/api';
import SitePane from './SitePane';
import Modal from './ui/Modal';
import Field from './ui/Field';
import PersonSelect from './ui/PersonSelect';
import Message from './ui/Message';
import IconPicker from './ui/IconPicker';

const STARTER = `<h1>My page</h1>\n<p>Write plain HTML here. Link to other pages with <a href="tidepool.zz">tidepool.zz</a>.</p>`;

interface Props {
  people: Person[];
  defaultPersonId: string;
  onClose: () => void;
  onPublished: (address: string) => void;
}

export default function PublishDialog({ people, defaultPersonId, onClose, onPublished }: Props) {
  const publishers = people.filter((p) => p.role !== 'browser');
  const [personId, setPersonId] = useState(publishers.find((p) => p.id === defaultPersonId)?.id ?? publishers[0]?.id ?? '');
  const [address, setAddress] = useState('');
  const [title, setTitle] = useState('');
  const [icon, setIcon] = useState<string | undefined>(undefined); // untouched = keep the site's current icon
  const [html, setHtml] = useState(STARTER);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Live preview goes through the same sanitiser and the same sandboxed iframe as real pages.
  useEffect(() => {
    const t = setTimeout(() => {
      api.preview(html).then((r) => setPreview(r.html), (e) => setError(e.message));
    }, 400);
    return () => clearTimeout(t);
  }, [html]);

  async function submit() {
    setError('');
    const a = parseAddress(address);
    if (!a.ok) return setError(a.error);
    setBusy(true);
    try {
      const r = await api.publish({ personId, address: a.address, title, html, ...(icon !== undefined && { icon }) });
      onPublished(r.address);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <Modal title="Publish a site" size="lg" closeOnBackdrop={false} onClose={onClose}>
        <div className="modal-body">
          <div className="form">
            <Field label="Publishing as"><PersonSelect label="Publishing as" people={publishers} value={personId} onChange={setPersonId} /></Field>
            <Field label="Address"><input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="my-page.zz" spellCheck={false} /></Field>
            <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="My page" /></Field>
            <Field label="Icon (an emoji, optional)"><IconPicker value={icon ?? ''} onChange={setIcon} /></Field>
            <Field label="HTML" grow><textarea value={html} onChange={(e) => setHtml(e.target.value)} spellCheck={false} /></Field>
            <Message className="small">Scripts, forms and iframes are removed, images work only as an https link, and external links are made inert. Publishing to an existing address adds a new version.</Message>
            {error && <Message kind="err">{error}</Message>}
            <div className="actions">
              <button onClick={onClose}>Cancel</button>
              <button className="primary" disabled={busy || !personId} onClick={submit}>{busy ? 'Publishing…' : 'Publish'}</button>
            </div>
          </div>
          <div className="preview">
            <div className="muted small">Preview (sandboxed)</div>
            {preview && <SitePane html={preview} title="Preview" />}
          </div>
        </div>
    </Modal>
  );
}
