import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService, FIREBASE_AUTH_API } from './auth';

describe('AuthService', () => {
  let service: AuthService;
  let router: Router;
  let signInAnonymouslyMock: ReturnType<typeof vi.fn>;
  let signInWithEmailMock: ReturnType<typeof vi.fn>;
  let createUserWithEmailMock: ReturnType<typeof vi.fn>;
  let updateProfileMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    signInAnonymouslyMock = vi.fn().mockResolvedValue({
      user: { uid: 'anon-1', isAnonymous: true },
    });
    signInWithEmailMock = vi.fn().mockResolvedValue({
      user: { uid: 'email-1', email: 'test@example.com', isAnonymous: false },
    });
    createUserWithEmailMock = vi.fn().mockResolvedValue({
      user: { uid: 'email-2', email: 'new@example.com', isAnonymous: false },
    });
    updateProfileMock = vi.fn().mockResolvedValue(undefined);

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
            signInWithEmailAndPassword: signInWithEmailMock,
            createUserWithEmailAndPassword: createUserWithEmailMock,
            sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
            updateProfile: updateProfileMock,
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

  it('should sign up with email, update displayName, and capture guest migration uid', async () => {
    localStorage.setItem('watchdesk_guest_user', JSON.stringify({ uid: 'guest_abc', isAnonymous: true }));
    const navSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    await service.signUpWithEmail('Aakash', 'new@example.com', 'secret123');

    expect(createUserWithEmailMock).toHaveBeenCalledWith({}, 'new@example.com', 'secret123');
    expect(updateProfileMock).toHaveBeenCalled();
    expect(service.consumePendingGuestMigrationUid('email-2')).toBe('guest_abc');
    expect(navSpy).toHaveBeenCalledWith('/dashboard');
  });

  it('should sign in with email and map Firebase auth errors cleanly', async () => {
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    await service.loginWithEmail('test@example.com', 'secret123');
    expect(signInWithEmailMock).toHaveBeenCalledWith({}, 'test@example.com', 'secret123');

    expect(service.getAuthErrorMessage({ code: 'auth/email-already-in-use' })).toContain('already exists');
  });
});
