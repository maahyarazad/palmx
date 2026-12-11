// Normalises a URL or pathname to a bare, lowercase path so the browser agrees
// with the server on which page a link points to.
//
// Rules (mirrored by cleanPath in services/seo.js; tests/normalize-parity.test.js
// keeps the two in sync): drop ?query and #fragment, lowercase, collapse repeated
// slashes, remove a trailing slash unless the path is the root.
export function normalizePath(rawUrl) {
  let p = typeof rawUrl === 'string' ? rawUrl : '';
  p = p.split('#')[0].split('?')[0].toLowerCase().replace(/\/{2,}/g, '/');
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1) p = p.replace(/\/+$/, '') || '/';
  return p;
}
