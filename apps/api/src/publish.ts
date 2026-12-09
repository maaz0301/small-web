import { sanitizePage } from './sanitize';
import { extract } from './extract';

/** Shared by the publish endpoint and the seed so both go through the same pipeline. */
export function preparePage(rawHtml: string) {
  const html = sanitizePage(rawHtml);
  return { html, ...extract(html) };
}
