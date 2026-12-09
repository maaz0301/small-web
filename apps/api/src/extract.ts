import { parse } from 'node-html-parser';
import { normaliseAddress } from '@small-web/shared';

/** Plain text (for search) and normalised link targets, via a real HTML parser. */
export function extract(sanitisedHtml: string): { text: string; links: string[] } {
  // node-html-parser's .text glues adjacent blocks ("Tide"+"granite"), so pad block tags first.
  const spaced = sanitisedHtml.replace(/<\/?(?:p|h[1-6]|li|ul|ol|div|section|article|header|footer|nav|blockquote|pre|table|tr|td|th|caption|br|hr|details|summary)(?![a-z0-9])/gi, ' $&');
  const root = parse(spaced);
  const links: string[] = [];
  for (const a of root.querySelectorAll('a')) {
    const href = a.getAttribute('href');
    const n = href ? normaliseAddress(href) : null;
    if (n && !links.includes(n)) links.push(n);
  }
  root.querySelectorAll('style, title').forEach((n) => n.remove());
  const text = root.text.replace(/\s+/g, ' ').trim();
  return { text, links };
}
