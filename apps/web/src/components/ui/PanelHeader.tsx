/** Title plus close button. Used by the history side panel and the publish dialog. */
export default function PanelHeader({ title, onClose, closeLabel = 'Close' }: { title: string; onClose: () => void; closeLabel?: string }) {
  return <header><strong>{title}</strong><button onClick={onClose} aria-label={closeLabel}>×</button></header>;
}
