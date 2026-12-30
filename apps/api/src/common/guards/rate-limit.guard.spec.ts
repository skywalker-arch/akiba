import { ExecutionContext, HttpException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RateLimitGuard, RateLimitOptions } from './rate-limit.guard';

function createContext(ip: string, body: unknown = {}) {
  const setHeader = jest.fn();
  const context = {
    getHandler: () => 'handler',
    getClass: () => 'class',
    switchToHttp: () => ({
      getRequest: () => ({ ip, body }),
      getResponse: () => ({ setHeader }),
    }),
  } as unknown as ExecutionContext;

  return { context, setHeader };
}

describe('RateLimitGuard', () => {
  const options: RateLimitOptions = {
    bucket: 'login',
    limit: 3,
    windowMs: 60_000,
    perEmail: true,
  };

  function createGuard(value: RateLimitOptions | undefined = options) {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(value),
    } as unknown as Reflector;
    return new RateLimitGuard(reflector);
  }

  it('allows requests under the limit and blocks the next one with Retry-After', () => {
    const guard = createGuard();

    for (let i = 0; i < 3; i += 1) {
      const { context } = createContext('1.1.1.1');
      expect(guard.canActivate(context)).toBe(true);
    }

    const { context, setHeader } = createContext('1.1.1.1');
    expect(() => guard.canActivate(context)).toThrow(HttpException);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });

  it('tracks different clients independently', () => {
    const guard = createGuard();

    for (let i = 0; i < 3; i += 1) {
      guard.canActivate(createContext('1.1.1.1').context);
    }

    expect(guard.canActivate(createContext('2.2.2.2').context)).toBe(true);
  });

  it('limits repeated attempts against one email across different IPs', () => {
    const guard = createGuard();

    for (let i = 0; i < 3; i += 1) {
      guard.canActivate(
        createContext(`10.0.0.${i}`, { email: 'Victim@Example.com' }).context,
      );
    }

    expect(() =>
      guard.canActivate(
        createContext('10.0.0.99', { email: 'victim@example.com' }).context,
      ),
    ).toThrow(HttpException);
  });

  it('does nothing for routes without rate limit metadata', () => {
    const guard = createGuard(null as unknown as undefined);

    for (let i = 0; i < 20; i += 1) {
      expect(guard.canActivate(createContext('1.1.1.1').context)).toBe(true);
    }
  });
});
