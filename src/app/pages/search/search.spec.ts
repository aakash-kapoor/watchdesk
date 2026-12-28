import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { YoutubeApi } from '../../services/youtube-api';
import { Search } from './search';

describe('Search', () => {
  let component: Search;
  let fixture: ComponentFixture<Search>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let searchYouTubeMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryParams$ = new BehaviorSubject<Record<string, string>>({ q: 'system design' });
    searchYouTubeMock = vi.fn().mockResolvedValue([]);

    await TestBed.configureTestingModule({
      imports: [Search],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParams: queryParams$.asObservable() },
        },
        {
          provide: YoutubeApi,
          useValue: {
            searchYouTube: searchYouTubeMock,
            getPlaylistItems: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(null),
            getUserInitials: () => 'G',
          },
        },
        {
          provide: FirestoreService,
          useValue: {
            saveCommunityCourse: vi.fn().mockResolvedValue(undefined),
            bookmarkCourse: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Search);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create and search using the q query parameter', () => {
    expect(component).toBeTruthy();
    expect(component.query).toBe('system design');
    expect(searchYouTubeMock).toHaveBeenCalledWith('system design');
  });

  it('should update search when q query param changes', () => {
    queryParams$.next({ q: 'angular signals' });
    expect(component.query).toBe('angular signals');
    expect(searchYouTubeMock).toHaveBeenCalledWith('angular signals');
  });
});
