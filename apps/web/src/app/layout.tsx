import './globals.css';
import type { ReactNode } from 'react';

export const metadata = { title: 'The Small Web', description: 'A tiny web and a browser to read it with' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
