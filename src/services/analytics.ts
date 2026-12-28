// Google Analytics 4 (GA4) loader & dynamic SPA SEO metadata helpers

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const GA_ID_PATTERN = /^(G|AW|DC|GT)-[A-Z0-9]+$/i;

let initializedMeasurementId: string | null = null;
let lastTrackedPath: string | null = null;

export function isValidGaMeasurementId(id?: string | null): id is string {
  if (!id) return false;
  return GA_ID_PATTERN.test(id.trim());
}

/**
 * Dynamically initializes Google Analytics 4 (gtag.js) if it wasn't already
 * injected into <head> by the server or Vite build. Safely no-ops when unconfigured
 * or already initialized in <head>.
 */
export function initGoogleAnalytics(measurementId?: string | null): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  const trimmed = measurementId?.trim();
  if (!isValidGaMeasurementId(trimmed)) {
    return false;
  }

  if (initializedMeasurementId === trimmed) {
    return true;
  }

  initializedMeasurementId = trimmed;

  window.dataLayer = window.dataLayer || [];
  if (!window.gtag) {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }

  // If server.ts or Vite already injected the official Google tag in <head>,
  // don't inject a second script or double-fire the initial page_view.
  const existingTag = document.querySelector<HTMLScriptElement>(
    'script[src*="googletagmanager.com/gtag/js"]'
  );
  if (existingTag) {
    lastTrackedPath = window.location.pathname + window.location.search;
    return true;
  }

  // Fallback client-side injection when running without server HTML injection
  const scriptId = 'mta-bus-2030-ga4-script';
  if (!document.getElementById(scriptId)) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(trimmed)}`;
    document.head.appendChild(script);
  }

  const initialPath = window.location.pathname + window.location.search;
  lastTrackedPath = initialPath;
  window.gtag('js', new Date());
  window.gtag('config', trimmed, {
    send_page_view: true,
    page_path: initialPath,
    page_title: document.title,
  });

  return true;
}

export function trackPageView(path: string, title?: string): void {
  if (typeof window === 'undefined' || !window.gtag || !initializedMeasurementId) {
    return;
  }
  if (lastTrackedPath === path) {
    return;
  }
  lastTrackedPath = path;
  window.gtag('event', 'page_view', {
    page_path: path,
    page_title: title || document.title,
    page_location: window.location.href,
  });
}

export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean | undefined>
): void {
  if (typeof window === 'undefined' || !window.gtag || !initializedMeasurementId) {
    return;
  }
  const cleanParams: Record<string, string | number | boolean> = {};
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        cleanParams[key] = value;
      }
    }
  }
  window.gtag('event', eventName, cleanParams);
}

const DEFAULT_TITLE = 'MTA Bus 2030 – Live NYC MTA Bus Tracker & 3D Map';
const DEFAULT_DESCRIPTION =
  'Track live NYC MTA buses in real time across Brooklyn, Queens, and Manhattan. Check nearby stops, live ETAs, 3D city views, and route speed analytics.';

/**
 * Keeps document title, meta description, canonical URL, and OpenGraph URL
 * aligned with the active view/route for clean SPA SEO & share links.
 */
export function syncSeoDocumentMetadata(options: {
  title?: string;
  description?: string;
}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return;
  }

  const nextTitle = options.title || DEFAULT_TITLE;
  const nextDescription = options.description || DEFAULT_DESCRIPTION;
  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;

  if (document.title !== nextTitle) {
    document.title = nextTitle;
  }

  const setMetaContent = (selector: string, content: string) => {
    const el = document.querySelector<HTMLMetaElement>(selector);
    if (el && el.content !== content) {
      el.content = content;
    }
  };

  setMetaContent('meta[name="description"]', nextDescription);
  setMetaContent('meta[property="og:title"]', nextTitle);
  setMetaContent('meta[property="og:description"]', nextDescription);
  setMetaContent('meta[property="og:url"]', canonicalUrl);
  setMetaContent('meta[name="twitter:title"]', nextTitle);
  setMetaContent('meta[name="twitter:description"]', nextDescription);

  const canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (canonicalEl && canonicalEl.href !== canonicalUrl) {
    canonicalEl.href = canonicalUrl;
  }
}
