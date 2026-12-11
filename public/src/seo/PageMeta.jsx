import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import pages from './pages.json';
import { normalizePath } from './normalizePath';

// Keeps the browser tab title and meta description in step with the current
// route, using the same pages.json the server uses for link previews, so the
// tab always matches what a shared link shows. Only title and description are
// synchronised here; og:* / twitter:* are read by crawlers, which never run
// this code, and are rendered by the server (services/seo.js).

function profileFor(pathname) {
  const key = normalizePath(pathname);
  const route = Object.prototype.hasOwnProperty.call(pages.routes, key) ? pages.routes[key] : null;
  return { ...pages.default, ...(route || {}) };
}

export default function PageMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const { title, description } = profileFor(pathname);
    document.title = title;

    let tag = document.head.querySelector('meta[name="description"]');
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute('name', 'description');
      document.head.appendChild(tag);
    }
    tag.setAttribute('content', description);
  }, [pathname]);

  return null;
}
