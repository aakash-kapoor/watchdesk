import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService, FIREBASE_AUTH_API } from './auth';

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    localStorage.clear();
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
            signInAnonymously: vi.fn(),
            signOut: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });
    service = TestBed.inject(AuthService);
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
});
