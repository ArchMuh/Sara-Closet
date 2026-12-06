import { isShopUrl, parseProductPage, productFromBrowser, productFromUrl, referenceFromUrl, sameModel, shopLink } from '../productPage';

// Synthetic pages shaped like schema.org product markup; not copies of a real shop page.
const LD_PAGE = `<!DOCTYPE html><html><head>
<meta property="og:title" content="Fallback title | ZARA United Arab Emirates">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[]}</script>
<script type="application/ld+json">[{"@context":"https://schema.org/","@type":"Product","name":"WIDE-LEG TWILL TROUSERS","brand":{"@type":"Brand","name":"ZARA"},
"description":"High-waist trousers. Composition: 100% cotton.","color":"Burgundy","sku":"404467385","mpn":"07844577681",
"image":["https://static.zara.net/assets/public/abc/07844577681-e1.jpg?w=750","https://static.zara.net/assets/public/abc/07844577681-e2.jpg"],
"offers":{"@type":"Offer","price":"249.00","priceCurrency":"AED","availability":"https://schema.org/InStock"}}]</script>
</head><body></body></html>`;

const OG_PAGE = `<html><head>
<meta property="og:title" content="Linen shirt &amp; belt - Stradivarius">
<meta content="http://static.e-stradivarius.net/img/1.jpg" property="og:image">
<meta property="og:description" content="Shirt made of 55% linen, 45% cotton.">
<meta property="product:price:amount" content="119.90"><meta property="product:price:currency" content="AED">
</head></html>`;

describe('shopLink', () => {
  it('accepts links to Inditex shop sites from a QR code', () => {
    expect(shopLink('https://www.zara.com/ae/en/wide-leg-trousers-p07844577.html?v1=404467385')).toMatchObject({ brand: 'Zara', site: 'zara.com' });
    expect(shopLink('http://zara.com/qr/07844577681056')).toMatchObject({ url: 'https://zara.com/qr/07844577681056' });
    expect(shopLink('www.bershka.com/ae/p123.html')).toMatchObject({ brand: 'Bershka' });
  });
  it('rejects other sites, look-alikes and non-links', () => {
    expect(shopLink('https://zara.com.evil.example/p')).toBeNull();
    expect(shopLink('https://notzara.com/p')).toBeNull();
    expect(shopLink('WIFI:S:shop;T:WPA;P:x;;')).toBeNull();
    expect(shopLink('')).toBeNull();
    expect(isShopUrl('https://static.zara.net/x.jpg')).toBe(false);
    expect(isShopUrl('https://www.zara.com/ae/en/x-p07844577.html')).toBe(true);
  });
});

describe('article numbers', () => {
  it('reads model/quality from Inditex product links and compares with the tag', () => {
    expect(referenceFromUrl('https://www.zara.com/ae/en/wide-leg-trousers-p07844577.html?v1=1')).toBe('7844/577');
    expect(referenceFromUrl('https://www.zara.com/ae/en/man-l534.html')).toBeNull();
    expect(sameModel('7844/577', '7844/577/681')).toBe(true);
    expect(sameModel('7844/578', '7844/577/681')).toBe(false);
    expect(sameModel(null, '7844/577/681')).toBe(false);
  });
});

describe('parseProductPage', () => {
  it('reads schema.org Product data', () => {
    const c = parseProductPage(LD_PAGE, 'https://www.zara.com/ae/en/wide-leg-trousers-p07844577.html?v1=404467385')!;
    expect(c).toMatchObject({
      title: 'WIDE-LEG TWILL TROUSERS',
      brand: 'Zara',
      styleCode: '7844/577',
      color: 'Burgundy',
      material: '100% cotton',
      price: '249.00 AED',
      image: 'https://static.zara.net/assets/public/abc/07844577681-e1.jpg?w=750',
      source: 'zara.com',
      size: null,
    });
  });
  it('falls back to Open Graph and product meta tags', () => {
    const c = parseProductPage(OG_PAGE, 'https://www.stradivarius.com/ae/linen-shirt-l02345678')!;
    expect(c).toMatchObject({ title: 'Linen shirt & belt', brand: 'Stradivarius', price: '119.90 AED', image: 'https://static.e-stradivarius.net/img/1.jpg', material: '55% linen' });
  });
  it('returns null for a page without product data (e.g. a bot check)', () => {
    expect(parseProductPage('<html><head><title>Access denied</title></head></html>', 'https://www.zara.com/ae/en/x-p07844577.html')).toBeNull();
    expect(parseProductPage('<script type="application/ld+json">{broken</script>', 'https://www.zara.com/')).toBeNull();
  });
  it('handles @graph and product groups', () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":"ProductGroup","name":"Knit top","image":"//cdn.example/top.jpg","hasVariant":[{"@type":"Product","offers":{"price":59}}]}]}</script>`;
    const c = parseProductPage(html, 'https://www.oysho.com/ae/knit-top-p01234567.html')!;
    expect(c).toMatchObject({ title: 'Knit top', image: 'https://cdn.example/top.jpg', brand: 'Oysho', styleCode: '1234/567' });
  });
});

describe('productFromUrl (page blocked by a bot check)', () => {
  // The real QR on a Zara tag (http://www.zara.com/qr/0784357768102) redirects to this link.
  const LINK = 'https://www.zara.com/us/en/stand-up-collar-bomber-jacket-p07843577.html?v1=563625608&bm-verify=xyz';
  it('reads the name and article number from the link', () => {
    expect(shopLink('http://www.zara.com/qr/0784357768102')).toMatchObject({ url: 'https://www.zara.com/qr/0784357768102', brand: 'Zara' });
    expect(productFromUrl(LINK)).toMatchObject({
      title: 'Stand up collar bomber jacket',
      brand: 'Zara',
      styleCode: '7843/577',
      url: 'https://www.zara.com/us/en/stand-up-collar-bomber-jacket-p07843577.html',
      image: null,
      source: 'zara.com',
    });
    expect(sameModel(productFromUrl(LINK)!.styleCode, '7843/577/681')).toBe(true);
  });
  it('the challenge page itself has no product data', () => {
    const challenge = '<html><head><meta http-equiv="refresh" content="5; URL=\'/x?bm-verify=1\'" /><title>&nbsp;</title></head><body><iframe src="/interstitial/ic.html"></iframe></body></html>';
    expect(parseProductPage(challenge, LINK)).toBeNull();
  });
  it('ignores links that are not product pages', () => {
    expect(productFromUrl('https://www.zara.com/qr/0784357768102')).toBeNull();
    expect(productFromUrl('https://example.com/a-p07843577.html')).toBeNull();
  });
});

describe('productFromBrowser (page read in the in-app browser)', () => {
  const url = 'https://www.zara.com/ae/en/stand-up-collar-bomber-jacket-p07843577.html?v1=563625608';
  it('uses structured data when the page has it, filling gaps from the visible page', () => {
    const c = productFromBrowser({ url, html: LD_PAGE, h1: 'ignored', images: ['https://static.zara.net/big.jpg'], price: null })!;
    expect(c).toMatchObject({ title: 'WIDE-LEG TWILL TROUSERS', price: '249.00 AED', url: 'https://www.zara.com/ae/en/stand-up-collar-bomber-jacket-p07843577.html' });
  });
  it('falls back to the heading, largest photo and price text', () => {
    const c = productFromBrowser({ url, html: '<meta name="viewport" content="x">', h1: 'STAND-UP COLLAR BOMBER JACKET', images: ['https://static.zara.net/photos/1.jpg', 'https://static.zara.net/photos/2.jpg'], price: '349.00 AED  Price' })!;
    expect(c).toMatchObject({ title: 'STAND-UP COLLAR BOMBER JACKET', image: 'https://static.zara.net/photos/1.jpg', price: '349.00 AED', styleCode: '7843/577', brand: 'Zara' });
  });
  it('returns null while still on the check page or off the shop site', () => {
    expect(productFromBrowser({ url, html: '', h1: null, images: [], price: null })).toBeNull();
    expect(productFromBrowser({ url: 'https://evil.example/p-p07843577.html', html: LD_PAGE, h1: 'x', images: [], price: null })).toBeNull();
  });
});
