import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { YoutubeApi } from '../../services/youtube-api';
import { Search } from './search';

describe('Search', () => {
  let component: Search;
  let fixture: ComponentFixture<Search>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Search],
      providers: [
        provideRouter([]),
        {
          provide: YoutubeApi,
          useValue: {
            searchYouTube: vi.fn().mockResolvedValue([]),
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

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
