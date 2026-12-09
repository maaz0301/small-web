'use client';
import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark' | 'sepia';
export type UiSize = 'small' | 'medium' | 'large';
export interface Settings { theme: Theme; accent: string; uiSize: UiSize; pageZoom: number }

export const DEFAULTS: Settings = { theme: 'light', accent: '#2563eb', uiSize: 'medium', pageZoom: 1 };
export const ACCENTS = ['#2563eb', '#7c3aed', '#db2777', '#ea580c', '#059669', '#0891b2'];
const SIZES: Record<UiSize, string> = { small: '13px', medium: '14px', large: '16px' };
const KEY = 'smallweb.settings';

/** Only accept values we could have written, so a hand-edited localStorage entry cannot break the page. */
function clean(raw: unknown): Settings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Settings>;
  return {
    theme: (['light', 'dark', 'sepia'] as const).includes(r.theme as Theme) ? (r.theme as Theme) : DEFAULTS.theme,
    accent: typeof r.accent === 'string' && /^#[0-9a-f]{6}$/i.test(r.accent) ? r.accent : DEFAULTS.accent,
    uiSize: (['small', 'medium', 'large'] as const).includes(r.uiSize as UiSize) ? (r.uiSize as UiSize) : DEFAULTS.uiSize,
    pageZoom: typeof r.pageZoom === 'number' && r.pageZoom >= 0.8 && r.pageZoom <= 1.6 ? r.pageZoom : DEFAULTS.pageZoom,
  };
}

/** Appearance settings, remembered per browser and applied as CSS variables on <html>. */
export function useSettings() {
  const [settings, setSettings] = useState<Settings>(DEFAULTS);

  useEffect(() => {
    try { const raw = localStorage.getItem(KEY); if (raw) setSettings(clean(JSON.parse(raw))); } catch { /* keep defaults */ }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    root.style.setProperty('--accent', settings.accent);
    root.style.setProperty('--ui-size', SIZES[settings.uiSize]);
  }, [settings]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => {
    const next = clean({ ...s, ...patch });
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  }), []);
  const reset = useCallback(() => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } setSettings(DEFAULTS); }, []);
  return { settings, update, reset };
}
