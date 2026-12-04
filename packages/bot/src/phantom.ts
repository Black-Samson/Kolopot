// Wallet deep links.

/**
 * Phantom's documented "browse" universal link: opens `url` inside Phantom's in-app browser,
 * where the wallet is available (https://docs.phantom.com, Deeplinks → Other methods → Browse).
 * Both parts are URL-encoded; `ref` is our origin.
 */
export function phantomBrowseLink(url: string): string {
  return `https://phantom.com/ul/browse/${encodeURIComponent(url)}?ref=${encodeURIComponent(new URL(url).origin)}`;
}
