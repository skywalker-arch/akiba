import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

export const RATE_LIMIT_KEY = 'akiba:rate-limit';

export type RateLimitOptions = {
  /** Maximum requests allowed per window for one client key. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Logical bucket name so different routes do not share counters. */
  bucket: string;
  /** Also key on the submitted email so one account cannot be brute-forced across IPs. */
  perEmail?: boolean;
};

export const RateLimit = (options: RateLimitOptions) =>
  SetMetadata(RATE_LIMIT_KEY, options);

type Entry = { count: number; resetAt: number };

const MAX_TRACKED_KEYS = 10_000;

/**
 * Lightweight fixed-window, in-memory rate limiter for sensitive public routes
 * (login/registration). State is per process; behind several instances use an
 * edge limiter in addition. Behind a reverse proxy set TRUST_PROXY so that
 * `req.ip` is the real client address instead of the proxy.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const options = this.reflector.getAllAndOverride<
      RateLimitOptions | undefined
    >(RATE_LIMIT_KEY, [context.getHandler(), context.getClass()]);

    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();
    const now = Date.now();

    const keys = [`${options.bucket}:ip:${request.ip ?? 'unknown'}`];

    if (options.perEmail) {
      const email = (request.body as { email?: unknown } | undefined)?.email;
      if (typeof email === 'string' && email.trim()) {
        keys.push(`${options.bucket}:email:${email.trim().toLowerCase()}`);
      }
    }

    this.evictIfNeeded(now);

    let exceededEntry: Entry | null = null;

    for (const key of keys) {
      const entry = this.entries.get(key);

      if (!entry || entry.resetAt <= now) {
        this.entries.set(key, { count: 1, resetAt: now + options.windowMs });
        continue;
      }

      entry.count += 1;

      if (entry.count > options.limit) {
        exceededEntry = entry;
      }
    }

    if (exceededEntry) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((exceededEntry.resetAt - now) / 1000),
      );
      response.setHeader('Retry-After', String(retryAfterSeconds));

      throw new HttpException(
        'Too many attempts. Please wait a few minutes and try again.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }

  private evictIfNeeded(now: number) {
    if (this.entries.size < MAX_TRACKED_KEYS) {
      return;
    }

    for (const [key, entry] of this.entries) {
      if (entry.resetAt <= now) {
        this.entries.delete(key);
      }
    }

    // Still full of live entries: drop the oldest to keep memory bounded.
    if (this.entries.size >= MAX_TRACKED_KEYS) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) {
        this.entries.delete(oldest);
      }
    }
  }
}
