import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService, FIREBASE_AUTH_API } from './auth';

describe('AuthService', () => {
  let service: AuthService;
  let router: Router;
  let signInAnonymouslyMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    signInAnonymouslyMock = vi.fn().mockResolvedValue({
      user: { uid: 'anon-1', isAnonymous: true },
    });

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: FIREBASE_AUTH_API,
          useValue: {
            getAuth: vi.fn(() => ({})),
            GoogleAuthProvider: vi.fn(),
            onAuthStateChanged: vi.fn((_auth, cb) => {
              cb(null);
              return () => {};
            }),
            signInWithPopup: vi.fn(),
            signInAnonymously: signInAnonymouslyMock,
            signOut: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });
    service = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
    expect(service.isLoading()).toBe(false);
    expect(service.isLoggedIn()).toBe(false);
  });

  it('should compute user initials', () => {
    expect(service.getUserInitials()).toBe('G');
    service.currentUser.set({
      uid: 'u1',
      displayName: 'Aakash Kapoor',
      email: 'aakash@example.com',
      photoURL: '',
      isAnonymous: false,
    });
    expect(service.getUserInitials()).toBe('AK');
  });

  it('should navigate to returnUrl after anonymous login when present', async () => {
    vi.spyOn(router, 'url', 'get').mockReturnValue('/?returnUrl=%2Fsearch%3Fq%3Dml');
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    await service.loginAnonymously();

    expect(navSpy).toHaveBeenCalledWith('/search?q=ml');
  });
});
