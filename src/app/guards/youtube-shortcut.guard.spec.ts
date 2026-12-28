import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../services/auth';
import { youtubeShortcutGuard } from './youtube-shortcut.guard';

describe('youtubeShortcutGuard', () => {
  let router: Router;
  let isLoggedInSignal: ReturnType<typeof signal<boolean>>;
  let loginAnonymouslyMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    isLoggedInSignal = signal(false);
    loginAnonymouslyMock = vi.fn().mockImplementation(async () => {
      isLoggedInSignal.set(true);
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isLoading: signal(false),
            isLoggedIn: isLoggedInSignal,
            currentUser: signal(null),
            loginAnonymously: loginAnonymouslyMock,
          },
        },
      ],
    });
    router = TestBed.inject(Router);
  });

  it('redirects YouTube shortcut paths to /player and starts guest session if needed', async () => {
    const result = await TestBed.runInInjectionContext(() =>
      youtubeShortcutGuard(
        {} as ActivatedRouteSnapshot,
        { url: '/https:/www.youtube.com/watch?v=2w-bZacYy1k' } as RouterStateSnapshot
      )
    );

    expect(loginAnonymouslyMock).toHaveBeenCalled();
    expect(result instanceof UrlTree).toBe(true);
    expect(router.serializeUrl(result as UrlTree)).toBe('/player?v=2w-bZacYy1k');
  });

  it('redirects unknown non-YouTube paths to /', async () => {
    const result = await TestBed.runInInjectionContext(() =>
      youtubeShortcutGuard(
        {} as ActivatedRouteSnapshot,
        { url: '/some-random-page' } as RouterStateSnapshot
      )
    );

    expect(loginAnonymouslyMock).not.toHaveBeenCalled();
    expect(router.serializeUrl(result as UrlTree)).toBe('/');
  });
});
