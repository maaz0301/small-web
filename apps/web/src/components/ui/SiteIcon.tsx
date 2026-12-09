import Logo from './Logo';

/** A site's emoji icon, or the app mark when the site has none. */
export default function SiteIcon({ icon, size = 16 }: { icon?: string; size?: number }) {
  if (!icon) return <Logo size={size} />;
  return <span className="site-icon" aria-hidden style={{ fontSize: size, width: size + 2, height: size + 2 }}>{icon}</span>;
}
