/**
 * LAYER 1 of 2 for untrusted HTML (layer 2 is the sandboxed iframe in apps/web SitePane.tsx).
 *
 * THREAT: any publisher can write HTML that is later shown inside everyone's browser UI.
 * This file strips everything that can execute, navigate, load, or restyle outside the page.
 *
 * WHAT AUTHORS CAN NO LONGER WRITE: JavaScript (<script>, on* handlers, javascript: URLs),

 * audio/video/svg, images other than <img src="https://..."> (no data: or relative sources, no srcset), <iframe>/<object>/<embed>, forms and inputs, <link>/<meta>/<base>
 * (so no external stylesheets/fonts, no meta-refresh, no base-URL hijack), and any link whose
 * target is not a relative address (https://evil.com is kept as text but made inert: href="#blocked"). They keep text structure,
 * tables, details/summary and inline <style> (with @import and url() removed).
 */
import sanitizeHtml from 'sanitize-html';
import { parse } from 'node-html-parser';

export const ALLOWED_TAGS = [
  'html', 'head', 'title', 'body',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'a', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'strong', 'br', 'hr',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption',
  'div', 'span', 'section', 'article', 'header', 'footer', 'nav', 'details', 'summary', 'style', 'img',
];

/** Remove CSS features that can fetch resources or import other sheets. */
function cleanCss(css: string): string {
  return css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/url\s*\([^)]*\)/gi, 'none')
    .replace(/expression\s*\([^)]*\)/gi, 'none')
    .replace(/<\/?style[^>]*>/gi, '');
}

/** Matches anything that is not a plain relative address: https:, javascript:, data:, zz:, //host. */
const EXTERNAL_HREF = /^\s*(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
export const INERT_HREF = '#blocked';

/**
 * The small web's own origin(s): a link written as http://localhost:3000/lighthouse points INTO the
 * small web, so it becomes the relative address "lighthouse". Only the origin, exactly one path
 * segment that is a valid address, and nothing else (no query, fragment, credentials or other port)
 * qualifies; every other absolute URL still goes through the inert path below.
 */
const OWN_ORIGINS = (process.env.SMALL_WEB_ORIGINS ?? 'http://localhost:3000,http://127.0.0.1:3000').split(',').map((o) => o.trim());
const OWN_PATH = /^\/([a-z0-9][a-z0-9-]*(?:\.zz)?)\/?$/i;
export function ownAddress(href: string | undefined): string | null {
  if (!href) return null;
  let u: URL;
  try { u = new URL(href.trim()); } catch { return null; }
  if (!OWN_ORIGINS.includes(u.origin) || u.username || u.password || u.search || u.hash) return null;
  const m = OWN_PATH.exec(u.pathname);
  return m ? m[1].toLowerCase() : null;
}

/**
 * External links are kept in the page (the text still looks like a link) but their target is replaced
 * with an inert fragment, so the original URL is never stored or served. The browser's click handler
 * (SitePane.tsx) sees an invalid address and shows an "external links are disabled" notice.
 */
function inertExternalHref(tagName: string, attribs: Record<string, string>) {
  const href = attribs.href;
  const own = ownAddress(href);
  if (own) return { tagName, attribs: { ...attribs, href: own } };
  if (href !== undefined && EXTERNAL_HREF.test(href)) return { tagName, attribs: { ...attribs, href: INERT_HREF } };
  return { tagName, attribs };
}

/**
 * Images are shown only when they are a link (http/https). Each one is forced to load lazily and to send no
 * Referer, so the page the reader is on is not leaked to the image's host. An image without such a link is dropped.
 */
function imageFromLink(tagName: string, attribs: Record<string, string>) {
  const src = (attribs.src ?? '').trim();
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(src)) return { tagName: 'span', attribs: {}, text: attribs.alt ?? '' };
  return { tagName, attribs: { ...attribs, src, loading: 'lazy', referrerpolicy: 'no-referrer' } };
}

export function sanitizePage(raw: string): string {
  const out = sanitizeHtml(raw, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { '*': ['class'], a: ['href'], img: ['src', 'alt', 'width', 'height', 'loading', 'referrerpolicy'] }, // class only hooks the page's own <style>; no on*, style=, id, target, srcset ...
    allowedSchemes: [], // belt and braces: nothing with a scheme survives (see transformTags)
    allowedSchemesByTag: { img: ['http', 'https'] }, // an image may only be a plain http(s) link: no data:, javascript:, blob:
    transformTags: { a: inertExternalHref, img: imageFromLink }, // external links stay visible but go nowhere
    allowProtocolRelative: false,
    allowVulnerableTags: true, // we allow <style>; its text is cleaned in textFilter below
    disallowedTagsMode: 'discard', // <script>/<iframe> etc. removed with their content
    nonTextTags: ['script', 'textarea', 'noscript', 'option'], // content dropped entirely (style kept)
  });
  // sanitize-html passes <style> text through untouched, so clean it here.
  return out.replace(/(<style>)([\s\S]*?)(<\/style>)/gi, (_m, a, css, b) => a + cleanCss(css) + b);
}

export const CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src https: http:; script-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'";

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Builds the full document placed in the iframe's srcdoc. The CSP meta is the FIRST thing in
 * <head>, written by us, never by the author (their <meta> tags are already stripped).
 */
export function renderDocument(sanitised: string): string {
  const root = parse(sanitised);
  const styles = root.querySelectorAll('style').map((s) => `<style>${cleanCss(s.text)}</style>`).join('');
  const body = root.querySelector('body');
  root.querySelectorAll('style, title, head').forEach((n) => n.remove());
  const inner = (body ?? root).innerHTML;
  return (
    `<!doctype html><html><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${CSP}">` +
    `<style>body{font:16px/1.6 Georgia,serif;margin:0;padding:24px 28px;color:#1c2630;background:#fbfaf7}` +
    `a{color:#0b5cad}</style>${styles}</head><body>${inner}</body></html>`
  );
}

export function pageTitleFallback(raw: string): string {
  const h1 = parse(sanitizePage(raw)).querySelector('h1');
  return esc(h1?.text.trim() || '').slice(0, 120);
}
