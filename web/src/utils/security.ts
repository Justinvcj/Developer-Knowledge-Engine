const SLUG_RE = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
const SHA_RE = /^[0-9a-f]{40}$/;

export function buildGitHubUrl(
  slug: string,
  sha: string,
  path: string,
  line?: number
): string | null {
  if (!SLUG_RE.test(slug) || !SHA_RE.test(sha)) return null;

  const segments = path.split('/').map(s => encodeURIComponent(s));
  const encodedPath = segments.join('/');
  const lineAnchor = line && line > 0 ? `#L${Math.floor(line)}` : '';

  return `https://github.com/${slug}/blob/${sha}/${encodedPath}${lineAnchor}`;
}

export function safeText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  return '';
}
