export type LibraryLinkLabel = 'Canva' | 'Drive' | 'Link';

export interface LibraryLinkInfo {
  href: string;
  label: LibraryLinkLabel;
}

const HTTP_URL_RE = /^https?:\/\//;

export function parseLibraryCellLink(rawValue: string): LibraryLinkInfo | null {
  const trimmed = rawValue.trim();
  if (!HTTP_URL_RE.test(trimmed)) return null;

  let host = '';
  try {
    host = new URL(trimmed).hostname.toLowerCase();
  } catch {
    return null;
  }

  let label: LibraryLinkLabel = 'Link';
  if (host === 'canva.com' || host.endsWith('.canva.com') || host === 'canva.link') {
    label = 'Canva';
  } else if (host === 'drive.google.com' || host === 'docs.google.com') {
    label = 'Drive';
  }

  return { href: trimmed, label };
}
