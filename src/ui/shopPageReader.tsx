import { useRef, useState } from 'react';
import { View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import type { ProductCandidate } from '../core/match';
import { isShopUrl, productFromBrowser, type BrowserPageData } from '../core/productPage';
import { t } from '../i18n';
import { Button, Loading, Txt } from './components';
import { space } from './theme';

/**
 * Opens a shop's product page in a small, visible in-app browser and reads the product from it once
 * the real page shows (a shop's "checking your browser" step passes the way it does in Safari; nothing
 * here tries to get around it). Only the shop's own site can load in it. Nothing is kept afterwards
 * (private browsing). Used when a plain request was refused (Zara and other Inditex shops).
 */

// Runs in the page: waits for the product to appear, then sends back only what the app reads.
const READ_PAGE = `(function () {
  var tries = 0;
  function text(el) { return el ? (el.textContent || '').replace(/\\s+/g, ' ').trim() : null; }
  function grab() {
    tries++;
    var parts = [];
    document.querySelectorAll('script[type="application/ld+json"]').forEach(function (s) { parts.push('<script type="application/ld+json">' + s.textContent + '</' + 'script>'); });
    document.querySelectorAll('meta[property], meta[name]').forEach(function (m) { parts.push(m.outerHTML); });
    var html = parts.join('\\n');
    var imgs = Array.prototype.slice.call(document.images)
      .filter(function (i) { var s = i.currentSrc || i.src || ''; return s.indexOf('https://') === 0 && i.naturalWidth >= 300 && i.naturalHeight >= 300; })
      .sort(function (a, b) { return b.naturalWidth * b.naturalHeight - a.naturalWidth * a.naturalHeight; })
      .map(function (i) { return i.currentSrc || i.src; });
    var priceEl = document.querySelector('[class*="price-current"], [class*="money-amount__main"], [class*="price"] [class*="amount"], [itemprop="price"], [class*="price"]');
    var h1 = text(document.querySelector('h1'));
    var hasProduct = html.indexOf('"Product"') >= 0 || html.indexOf('og:image') >= 0 || (h1 && imgs.length > 0);
    if (hasProduct || tries >= 30) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ url: location.href, html: html.slice(0, 400000), h1: h1, images: imgs.slice(0, 6), price: text(priceEl), gaveUp: !hasProduct }));
      return;
    }
    setTimeout(grab, 700);
  }
  setTimeout(grab, 600);
})(); true;`;

export function ShopPageReader({ url, brand, onDone, onCancel }: { url: string; brand?: string | null; onDone: (c: ProductCandidate | null) => void; onCancel: () => void }) {
  const finished = useRef(false);
  const [loading, setLoading] = useState(true);

  const onMessage = (e: WebViewMessageEvent) => {
    if (finished.current) return;
    let data: (BrowserPageData & { gaveUp?: boolean }) | null = null;
    try {
      data = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (!data || typeof data.url !== 'string') return;
    // Still on the shop's check page: keep waiting for the real page unless the script gave up.
    const c = productFromBrowser(data, brand);
    if (!c && !data.gaveUp) return;
    finished.current = true;
    onDone(c);
  };

  return (
    <View style={{ gap: space.sm }}>
      <Txt variant="small" muted>
        {t('scan.browserReading')}
      </Txt>
      <View style={{ height: 380, borderWidth: 1, borderColor: '#0002', overflow: 'hidden' }}>
        <WebView
          source={{ uri: url }}
          incognito
          injectedJavaScript={READ_PAGE}
          onMessage={onMessage}
          onLoadEnd={() => setLoading(false)}
          // Only the shop's own pages load at the top level; its images and checks load inside them.
          onShouldStartLoadWithRequest={(r) => r.isTopFrame === false || isShopUrl(r.url) || r.url === 'about:blank'}
          setSupportMultipleWindows={false}
          allowsLinkPreview={false}
        />
        {loading ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <Loading />
          </View>
        ) : null}
      </View>
      <Button label={t('common.cancel')} variant="text" onPress={onCancel} />
    </View>
  );
}
