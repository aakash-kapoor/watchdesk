import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth';
import { AuthPage } from './auth';

describe('AuthPage', () => {
  let component: AuthPage;
  let fixture: ComponentFixture<AuthPage>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let loginWithEmailMock: ReturnType<typeof vi.fn>;
  let signUpWithEmailMock: ReturnType<typeof vi.fn>;
  let loginWithGoogleMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryParams$ = new BehaviorSubject<Record<string, string>>({});
    loginWithEmailMock = vi.fn().mockResolvedValue({ uid: 'u1' });
    signUpWithEmailMock = vi.fn().mockResolvedValue({ uid: 'u2' });
    loginWithGoogleMock = vi.fn().mockResolvedValue({ uid: 'u3' });

    await TestBed.configureTestingModule({
      imports: [AuthPage],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParams: queryParams$.asObservable() },
        },
        {
          provide: AuthService,
          useValue: {
            isLoggedIn: signal(false),
            currentUser: signal(null),
            loginWithEmail: loginWithEmailMock,
            signUpWithEmail: signUpWithEmailMock,
            loginWithGoogle: loginWithGoogleMock,
            loginAnonymously: vi.fn(),
            sendPasswordReset: vi.fn(),
            getAuthErrorMessage: () => 'Auth error',
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AuthPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create in signin mode by default and support signup query param', () => {
    expect(component).toBeTruthy();
    expect(component.mode()).toBe('signin');

    queryParams$.next({ mode: 'signup' });
    expect(component.mode()).toBe('signup');
  });

  it('should validate and submit email sign-in and sign-up', async () => {
    component.email = 'learner@example.com';
    component.password = '123456';
    await component.submitEmailAuth();
    expect(loginWithEmailMock).toHaveBeenCalledWith('learner@example.com', '123456', {
      returnUrl: undefined,
    });

    component.switchMode('signup');
    component.displayName = 'Aakash';
    await component.submitEmailAuth();
    expect(signUpWithEmailMock).toHaveBeenCalledWith('Aakash', 'learner@example.com', '123456', {
      returnUrl: undefined,
    });
  });
});
