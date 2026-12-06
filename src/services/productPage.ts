/**
 * Opens the product page a tag's QR code points to, from the phone, and reads it (core/productPage).
 * One request, only when the user scans; nothing about the user is sent. If the shop blocks it or the
 * page has no product data, the app offers to open the page in the browser instead.
 */
import * as Network from 'expo-network';

import type { ProductCandidate } from '../core/match';
import { isShopUrl, parseProductPage, productFromUrl } from '../core/productPage';

export type PageRead =
  | { kind: 'ok'; candidate: ProductCandidate }
  /** The page was refused (bot check) but the link itself named the product: name + article, no photo. */
  | { kind: 'partial'; candidate: ProductCandidate }
  | { kind: 'offline' }
  | { kind: 'blocked'; status: number }
  | { kind: 'noData' }
  | { kind: 'error'; reason: string };

const MAX_CHARS = 4_000_000;

export async function readProductPage(url: string, brandHint?: string | null): Promise<PageRead> {
  try {
    const net = await Network.getNetworkStateAsync();
    if (net.isConnected === false) return { kind: 'offline' };
  } catch {
    /* unknown: try anyway */
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: ctl.signal,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
      },
    });
    // Redirects (e.g. a short QR link to the local store) must still end on a shop site.
    const finalUrl = res.url || url;
    if (!isShopUrl(finalUrl)) return { kind: 'noData' };
    const fromLink = productFromUrl(finalUrl, brandHint);
    if (!res.ok) return fromLink ? { kind: 'partial', candidate: fromLink } : { kind: 'blocked', status: res.status };
    const html = (await res.text()).slice(0, MAX_CHARS);
    const candidate = parseProductPage(html, finalUrl, brandHint);
    if (candidate) return { kind: 'ok', candidate };
    return fromLink ? { kind: 'partial', candidate: fromLink } : { kind: 'noData' };
  } catch (e) {
    return { kind: 'error', reason: (e as Error).name === 'AbortError' ? 'timed out' : (e as Error).message || 'unknown error' };
  } finally {
    clearTimeout(timer);
  }
}
