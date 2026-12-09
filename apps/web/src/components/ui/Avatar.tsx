/** Round initial badge; the colour comes from the name so a person always looks the same. */
export default function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className="avatar" aria-hidden style={{ width: size, height: size, background: `hsl(${h} 55% 45%)`, fontSize: size * 0.46 }}>
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}
