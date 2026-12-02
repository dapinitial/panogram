// A photo's optional link out: where the trip's owner hosts the rest (an album, a video). Stored in
// the reel's settings as `photoLinks` (the photo's URL → the link), so moving a photo between markers
// or the tray needs nothing. Only a full https address is ever stored, and the same check runs again
// where the link is drawn: a saved trip's JSON is not trusted. Pure: no DOM, store or network.

/** The longest link kept, in characters. */
export const PHOTO_LINK_MAX = 500;
/** The field's one refusal, for anything that is not a full https address. */
export const LINK_ERROR = "Enter a full https:// address.";

export type PhotoLinks = Record<string, string>;

// Characters that can make an address read as something it is not: control characters, and the marks
// and embeddings that reorder text (bidirectional controls).
const DISGUISE = /[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

/**
 * The link as it is stored (trimmed), or the field's refusal: http, javascript:, data:, a bare word, a
 * broken address, and the disguises: a username or password before the host (`https://google.com@evil.com`
 * goes to evil.com) or a control or bidirectional-text character.
 */
export function checkLink(input: string): { link: string } | { error: string } {
  const link = input.trim();
  if (!link || link.length > PHOTO_LINK_MAX || !/^https:\/\//i.test(link) || /\s/.test(link) || DISGUISE.test(link)) return { error: LINK_ERROR };
  try {
    const u = new URL(link);
    if (u.protocol !== "https:" || !u.hostname || u.username || u.password || link.slice(8).split(/[/?#]/)[0].includes("@")) return { error: LINK_ERROR };
  } catch { return { error: LINK_ERROR }; }
  return { link };
}

/** The link to draw for a photo: its stored link if that is still valid, otherwise none. */
export function linkFor(links: PhotoLinks | undefined, url: string): string | null {
  if (!links || typeof links !== "object" || !Object.hasOwn(links, url)) return null;
  const v: unknown = links[url];
  if (typeof v !== "string") return null;
  const r = checkLink(v);
  return "link" in r && r.link === v ? r.link : null; // stored exactly as checkLink gives it, nothing trimmed away
}

/** The links a film may draw (each still valid), or undefined for none: then the card has no link at all. */
export function drawnLinks(links: PhotoLinks | undefined): PhotoLinks | undefined {
  if (!links || typeof links !== "object" || Array.isArray(links)) return undefined;
  const ok = Object.keys(links).flatMap((url) => { const l = linkFor(links, url); return l ? [[url, l] as const] : []; });
  return ok.length ? Object.fromEntries(ok) : undefined;
}

/** The links with one photo's set (a valid link) or removed (undefined). No links left is no map at all. */
export function withPhotoLink(links: PhotoLinks | undefined, url: string, link: string | undefined): PhotoLinks | undefined {
  const next: PhotoLinks = { ...links };
  if (link === undefined) delete next[url]; else next[url] = link;
  return Object.keys(next).length ? next : undefined;
}

/** Only the links of photos still in the trip (the same map when nothing goes); none left is no map. */
export function prunePhotoLinks(links: PhotoLinks | undefined, photos: string[]): PhotoLinks | undefined {
  if (!links) return undefined;
  const keep = new Set(photos);
  const kept = Object.entries(links).filter(([url]) => keep.has(url));
  if (kept.length === Object.keys(links).length) return kept.length ? links : undefined;
  return kept.length ? Object.fromEntries(kept) : undefined;
}

/** The links of photos whose address changed (a local preview uploaded): same link, new key. The same map when none moved. */
export function swapLinkKeys(links: PhotoLinks | undefined, swaps: Map<string, string>): PhotoLinks | undefined {
  if (!links || !Object.keys(links).some((k) => swaps.has(k))) return links;
  return Object.fromEntries(Object.entries(links).map(([k, v]) => [swaps.get(k) ?? k, v]));
}
