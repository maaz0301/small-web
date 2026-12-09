export const ADDRESS_RE = /^[a-z0-9]([a-z0-9-]{0,40}[a-z0-9])?\.zz$/;

export type AddressResult =
  | { ok: true; address: string }
  | { ok: false; error: string };

/**
 * The one place an address is normalised: address bar, link click, publish form, seed.
 * "TIDEPOOL", " zz://tidepool.zz/ " and "https://tidepool" all become "tidepool.zz".
 */
export function parseAddress(input: string): AddressResult {
  let s = String(input ?? '').trim().toLowerCase();
  s = s.replace(/^(zz|https?):\/\//, '').replace(/\/+$/, '');
  if (!s) return { ok: false, error: 'Type an address, like tidepool.zz' };
  if (!s.endsWith('.zz')) s += '.zz';
  if (!ADDRESS_RE.test(s)) {
    return { ok: false, error: `"${input.trim()}" is not a valid address (letters, digits and hyphens, ending .zz)` };
  }
  return { ok: true, address: s };
}

/** Returns the normalised address or null when invalid. */
export function normaliseAddress(input: string): string | null {
  const r = parseAddress(input);
  return r.ok ? r.address : null;
}
