/** Round badge: the person's picture if they have one, otherwise their initial on a colour taken from the name. */
export default function Avatar({ name, src, size = 28 }: { name: string; src?: string; size?: number }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="avatar avatar-img" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />;
  }
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className="avatar" aria-hidden style={{ width: size, height: size, background: `hsl(${h} 55% 45%)`, fontSize: size * 0.46 }}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
