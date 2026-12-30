import type { NextFunction, Request, Response } from 'express';

/**
 * Baseline security headers for a JSON API (the relevant subset of what helmet
 * sets, without adding a dependency). The API never serves HTML, so a
 * locked-down CSP is safe.
 */
export function securityHeaders(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; frame-ancestors 'none'",
  );
  response.setHeader(
    'Strict-Transport-Security',
    'max-age=15552000; includeSubDomains',
  );
  response.removeHeader('X-Powered-By');
  next();
}
