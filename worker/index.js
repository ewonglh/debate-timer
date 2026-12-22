/**
 * Cloudflare Worker entry point for Debate Timer.
 * Serves static assets from ./dist/public via env.ASSETS and exposes /download
 * to download the self-contained single-file offline debate-timer.html.
 */

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self';"
};

// Optional FRAME_ANCESTORS variable: a space-separated list of sites allowed to embed the timer.
function withHeaders(response, env, extraHeaders = {}) {
  const headers = new Headers(response.headers);
  if (env.FRAME_ANCESTORS) {
    headers.set(
      'Content-Security-Policy',
      SECURITY_HEADERS['Content-Security-Policy'].replace(
        "frame-ancestors 'self'",
        `frame-ancestors 'self' ${env.FRAME_ANCESTORS}`
      )
    );
  }
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (key === 'X-Frame-Options' && env.FRAME_ANCESTORS) continue; // It cannot list other sites.
    if (!headers.has(key)) headers.set(key, value);
  }
  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }

    const url = new URL(request.url);

    if (url.pathname === '/download' || url.pathname === '/download/') {
      const assetUrl = new URL('/debate-timer.html', url.origin);
      let assetResponse = await env.ASSETS.fetch(new Request(assetUrl, request));
      if (assetResponse.status >= 300 && assetResponse.status < 400) {
        const location = assetResponse.headers.get('location');
        if (location) {
          assetResponse = await env.ASSETS.fetch(new Request(new URL(location, url.origin), request));
        }
      }
      if (!assetResponse.ok) {
        return new Response('Offline timer bundle not found.', { status: 404 });
      }
      return withHeaders(assetResponse, env, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': 'attachment; filename="debate-timer.html"',
        'Cache-Control': 'public, max-age=300'
      });
    }

    const response = await env.ASSETS.fetch(request);
    const isHtml = (response.headers.get('content-type') || '').includes('text/html');
    const cacheControl = isHtml
      ? 'public, max-age=0, must-revalidate'
      : 'public, max-age=31536000, immutable';

    return withHeaders(response, env, { 'Cache-Control': cacheControl });
  }
};
