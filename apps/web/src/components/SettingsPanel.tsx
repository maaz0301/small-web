'use client';
import Modal from './ui/Modal';
import Field from './ui/Field';
import Segmented from './ui/Segmented';
import { ACCENTS, type Settings } from '@/hooks/useSettings';

interface Props { settings: Settings; onChange: (p: Partial<Settings>) => void; onReset: () => void; onClose: () => void }

/** Look and feel. Everything is saved in this browser and applies at once. */
export default function SettingsPanel({ settings, onChange, onReset, onClose }: Props) {
  return (
    <Modal title="Customize" size="sm" onClose={onClose}>
      <div className="modal-pad form">
        <Field label="Theme">
          <Segmented label="Theme" value={settings.theme} onChange={(theme) => onChange({ theme })}
            options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'sepia', label: 'Sepia' }]} />
        </Field>
        <Field label="Accent colour">
          <div className="swatches">
            {ACCENTS.map((c) => (
              <button key={c} type="button" className={`swatch ${c === settings.accent ? 'on' : ''}`} style={{ background: c }}
                aria-label={`Accent ${c}`} aria-pressed={c === settings.accent} onClick={() => onChange({ accent: c })} />
            ))}
            <input type="color" aria-label="Custom accent colour" value={settings.accent} onChange={(e) => onChange({ accent: e.target.value })} />
          </div>
        </Field>
        <Field label="Interface size">
          <Segmented label="Interface size" value={settings.uiSize} onChange={(uiSize) => onChange({ uiSize })}
            options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]} />
        </Field>
        <Field label="Page text size">
          <Segmented label="Page text size" value={settings.pageZoom} onChange={(pageZoom) => onChange({ pageZoom })}
            options={[{ value: 0.9, label: '90%' }, { value: 1, label: '100%' }, { value: 1.15, label: '115%' }, { value: 1.3, label: '130%' }]} />
        </Field>
        <div className="actions">
          <button onClick={onReset}>Reset to defaults</button>
          <button className="primary" onClick={onClose}>Done</button>
        </div>
      </div>
    </Modal>
  );
}
