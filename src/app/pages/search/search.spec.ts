import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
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
  let router: Router;
  let snapshotParams: Record<string, string>;

  beforeEach(async () => {
    snapshotParams = { q: 'system design' };
    queryParams$ = new BehaviorSubject<Record<string, string>>(snapshotParams);
    searchYouTubeMock = vi.fn().mockResolvedValue([]);

    await TestBed.configureTestingModule({
      imports: [Search],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: queryParams$.asObservable(),
            snapshot: {
              get queryParams() {
                return snapshotParams;
              },
            },
          },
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
            logout: vi.fn(),
          },
        },
        {
          provide: FirestoreService,
          useValue: {
            communityCourses: signal([
              {
                id: 'course_vid99',
                title: 'Saved Course',
                description: '',
                thumbnailUrl: '',
                lessons: [],
                createdBy: 'guest',
                isCommunity: false,
                createdAt: 1,
              },
            ]),
            saveCommunityCourse: vi.fn().mockResolvedValue(undefined),
            bookmarkCourse: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(Search);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create and search using the q query parameter', () => {
    expect(component).toBeTruthy();
    expect(component.query).toBe('system design');
    expect(searchYouTubeMock).toHaveBeenCalledWith('system design');
  });

  it('should start with an empty query when no q param is present', () => {
    snapshotParams = {};
    queryParams$.next({});
    expect(component.query).toBe('');
    expect(component.hasSearched()).toBe(false);
  });

  it('should sync typed search to URL queryParams so back navigation preserves it', async () => {
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    component.query = 'rust programming';
    await component.executeSearch();

    expect(navigateSpy).toHaveBeenCalledWith(
      [],
      expect.objectContaining({
        queryParams: { q: 'rust programming' },
        replaceUrl: true,
      })
    );
    expect(searchYouTubeMock).toHaveBeenCalledWith('rust programming');
  });

  it('should persist saved badge from firestore.communityCourses', () => {
    expect(
      component.isSaved({
        id: 'vid99',
        type: 'video',
        title: 'Saved Course',
        description: '',
        thumbnailUrl: '',
        channelTitle: 'Ch',
      })
    ).toBe(true);
  });
});
