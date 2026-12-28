import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { YoutubeApi } from '../../services/youtube-api';
import { YoutubePlayer } from '../../services/youtube-player';
import { Player } from './player';

describe('Player', () => {
  let component: Player;
  let fixture: ComponentFixture<Player>;

  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [Player],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: of({ v: '2w-bZacYy1k' }),
          },
        },
        {
          provide: YoutubePlayer,
          useValue: {
            currentTime: signal(0),
            duration: signal(600),
            isPlaying: signal(false),
            playbackRate: signal(1),
            initPlayer: vi.fn().mockResolvedValue(undefined),
            loadVideo: vi.fn(),
            togglePlay: vi.fn(),
            skip: vi.fn(),
            setSpeed: vi.fn(),
            seekTo: vi.fn(),
            destroy: vi.fn(),
          },
        },
        {
          provide: YoutubeApi,
          useValue: {
            getTranscript: vi.fn().mockReturnValue([]),
            getVideoDetails: vi.fn().mockResolvedValue({
              id: '2w-bZacYy1k',
              title: 'Lecture 4 — Memory',
              duration: '2:17:00',
              thumbnailUrl: '',
              description: '',
            }),
            getPlaylistDetails: vi.fn().mockResolvedValue(null),
            getPlaylistItems: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: FirestoreService,
          useValue: {
            notes: signal([]),
            tasks: signal([]),
            bookmarks: signal([]),
            getNotes: vi.fn(),
            getTasks: vi.fn(),
            saveTasks: vi.fn(),
            getProgress: () => ({ completedLessons: [], progressPercent: 0 }),
            getCommunityCourses: () => signal([]),
            recordCourseStarted: vi.fn(),
            saveProgress: vi.fn(),
            saveNote: vi.fn(),
            deleteNote: vi.fn(),
            bookmarkCourse: vi.fn(),
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal(null),
            getUserInitials: () => 'G',
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Player);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should format seconds into mm:ss and h:mm:ss', () => {
    expect(component.formatTime(65)).toBe('1:05');
    expect(component.formatTime(3661)).toBe('1:01:01');
  });
});
