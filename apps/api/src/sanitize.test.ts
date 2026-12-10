import { describe, it, expect } from 'vitest';
import { sanitizePage, renderDocument, CSP } from './sanitize';
import { extract } from './extract';

const HOSTILE = `<html><head><title>x</title>
<meta http-equiv="refresh" content="0;url=https://evil.com"><base href="https://evil.com/">
<link rel="stylesheet" href="https://evil.com/a.css">
<style>@import url(https://evil.com/x.css); p{background:url(https://evil.com/p.png);color:red}</style></head>
<body onload="alert(1)"><h1>Hello</h1>
<script>alert('x')</script>
<img src=x onerror="alert(2)">
<a href="javascript:alert(3)">js</a> <a href="https://evil.com">ext</a> <a href="data:text/html,<script>1</script>">d</a>
<a href="Lighthouse" onclick="alert(4)" target="_top">ok</a>
<iframe src="https://evil.com"></iframe><object data="x"></object><embed src="x"><svg onload="alert(5)"></svg>
<form action="https://evil.com"><input name=pw></form><p style="x" id="y">keep me</p></body></html>`;

describe('sanitizePage', () => {
  const out = sanitizePage(HOSTILE);
  it.each([
    '<script', 'alert(', 'onerror', 'onload', 'onclick', 'javascript:', '<iframe', '<object', '<embed', '<svg',
    '<img', '<form', '<input', '<meta', '<base', '<link', 'evil.com', 'target=', 'data:', '@import', 'url(',
  ])('removes %s', (needle) => expect(out.toLowerCase()).not.toContain(needle));
  it('keeps text structure and a valid relative link', () => {
    expect(out).toContain('<h1>Hello</h1>');
    expect(out).toContain('keep me');
    expect(out).toContain('<a href="Lighthouse">ok</a>');
    expect(out).toContain('<a href="#blocked">ext</a>'); // external link kept, made inert
    expect(out).toContain('<a href="#blocked">js</a>');
    expect(out).toContain('color:red');
  });
  it('extracts normalised links only', () => {
    expect(extract(out).links).toEqual(['lighthouse.zz']);
  });
});

describe('renderDocument', () => {
  const doc = renderDocument(sanitizePage(HOSTILE));
  it('starts the head with our CSP and carries no script', () => {
    expect(doc).toContain(`<head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}">`);
    expect(doc.toLowerCase()).not.toContain('<script');
  });
  it('CSP forbids scripts, forms, base and frames', () => {
    for (const d of ["script-src 'none'", "form-action 'none'", "base-uri 'none'", "frame-src 'none'", "default-src 'none'"])
      expect(CSP).toContain(d);
  });
});

describe('extract', () => {
  it('keeps words from adjacent blocks apart', () => {
    expect(extract('<h1>Tide</h1><p>granite</p><ul><li>a</li><li>b</li></ul>').text).toBe('Tide granite a b');
  });
});

describe('links written with the small web\'s own origin', () => {
  const link = (href: string) => sanitizePage(`<a href="${href}">x</a>`);
  it('become relative addresses', () => {
    expect(link('http://localhost:3000/lighthouse')).toBe('<a href="lighthouse">x</a>');
    expect(link('http://localhost:3000/old-pier')).toBe('<a href="old-pier">x</a>');
    expect(link('http://127.0.0.1:3000/Tidepool.zz/')).toBe('<a href="tidepool.zz">x</a>');
  });
  it('still block anything else', () => {
    for (const h of [
      'http://localhost:4000/api/sites', // another port
      'http://localhost:3000/a/b', // not a single address
      'http://localhost:3000/lighthouse?x=1', 'http://localhost:3000/lighthouse#top',
      'http://user:pw@localhost:3000/lighthouse',
      'http://localhost.evil.com/lighthouse', 'https://evil.com/lighthouse',
      'javascript:alert(1)', 'http://localhost:3000/..%2f..',
    ]) expect(link(h)).toBe('<a href="#blocked">x</a>');
  });
});

describe('images', () => {
  const img = (src: string, extra = '') => sanitizePage(`<img src="${src}" alt="boat" ${extra}>`);
  it('are kept when they are an http(s) link, lazy and without a Referer', () => {
    const out = img('https://example.com/boat.jpg', 'width="300" onerror="alert(1)" style="x" srcset="https://e.com/b 2x"');
    expect(out).toContain('src="https://example.com/boat.jpg"');
    expect(out).toContain('alt="boat"'); expect(out).toContain('width="300"');
    expect(out).toContain('loading="lazy"'); expect(out).toContain('referrerpolicy="no-referrer"');
    for (const bad of ['onerror', 'style=', 'srcset', 'alert']) expect(out).not.toContain(bad);
  });
  it('are dropped (alt text kept) for anything that is not a plain http(s) link', () => {
    for (const src of ['x', '/local.png', '//evil.com/a.png', 'data:image/png;base64,AAAA', 'javascript:alert(1)', 'blob:http://a/b', 'ftp://a/b.png'])
      expect(img(src)).not.toContain('<img');
    expect(img('x')).toContain('boat');
    expect(img('https://a.com/x" onerror="y')).not.toContain('onerror'); // a quote cannot smuggle in a handler
  });
  it('are allowed by the page policy only over http(s)', () => {
    expect(CSP).toContain('img-src https: http:');
    expect(CSP).not.toMatch(/img-src[^;]*data:/);
  });
});

describe('class attribute', () => {
  it('is kept so a page can style itself, but style=, id and handlers are not', () => {
    const out = sanitizePage('<p class="big note" id="x" style="color:red" onclick="a()">hi</p>');
    expect(out).toContain('class="big note"');
    for (const bad of ['id=', 'style=', 'onclick']) expect(out).not.toContain(bad);
  });
});
