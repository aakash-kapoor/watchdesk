import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth';
import { Landing } from './landing';

describe('Landing', () => {
  let component: Landing;
  let fixture: ComponentFixture<Landing>;
  let router: Router;
  let loginAnonymouslyMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    loginAnonymouslyMock = vi.fn().mockResolvedValue({ uid: 'guest_1' });

    await TestBed.configureTestingModule({
      imports: [Landing],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isLoggedIn: signal(false),
            isLoading: signal(false),
            currentUser: signal(null),
            loginAnonymously: loginAnonymouslyMock,
            loginWithGoogle: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Landing);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should extract YouTube video and playlist IDs', () => {
    expect(component.extractYouTubeIds('https://www.youtube.com/watch?v=2w-bZacYy1k')).toEqual({
      videoId: '2w-bZacYy1k',
    });
    expect(
      component.extractYouTubeIds(
        'watchdesk-ng.web.app/https://www.youtube.com/watch?v=8hly31xKli0&list=PLhQjrBD2T381WAHyx1pq-sBfykqMBI7V4'
      )
    ).toEqual({
      playlistId: 'PLhQjrBD2T381WAHyx1pq-sBfykqMBI7V4',
      videoId: '8hly31xKli0',
    });
  });

  it('should create guest session before navigating from topic chips', async () => {
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await component.searchTopic('System Design');

    expect(loginAnonymouslyMock).toHaveBeenCalledWith({ navigate: false });
    expect(navSpy).toHaveBeenCalledWith(['/search'], { queryParams: { q: 'System Design' } });
  });
});
