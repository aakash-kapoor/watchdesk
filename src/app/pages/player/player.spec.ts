import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Note } from '../../models/note';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { YoutubeApi } from '../../services/youtube-api';
import { YoutubePlayer } from '../../services/youtube-player';
import { Player } from './player';

describe('Player', () => {
  let component: Player;
  let fixture: ComponentFixture<Player>;
  let currentTimeSignal: ReturnType<typeof signal<number>>;
  let playerStateSignal: ReturnType<typeof signal<number>>;
  let initPlayerMock: ReturnType<typeof vi.fn>;
  let saveNoteMock: ReturnType<typeof vi.fn>;

  let recordCourseStartedMock: ReturnType<typeof vi.fn>;
  let deleteCourseMock: ReturnType<typeof vi.fn>;
  let destroyPlayerMock: ReturnType<typeof vi.fn>;
  let progressMapSignal: ReturnType<typeof signal<Record<string, { completedLessons: string[]; progressPercent: number }>>>;

  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem(
      'watchdesk_resume_guest',
      JSON.stringify({ 'F9-yqoS7b8w': { time: 185, updatedAt: Date.now() } })
    );

    currentTimeSignal = signal(0);
    playerStateSignal = signal(-1);
    initPlayerMock = vi.fn().mockResolvedValue(undefined);
    saveNoteMock = vi.fn().mockResolvedValue(undefined);
    destroyPlayerMock = vi.fn();
    progressMapSignal = signal({
      'video_F9-yqoS7b8w': { completedLessons: [], progressPercent: 0 },
    });
    recordCourseStartedMock = vi.fn().mockImplementation((course: { id: string }) => {
      progressMapSignal.update((map) => ({
        ...map,
        [course.id]: { completedLessons: [], progressPercent: 0 },
      }));
    });
    deleteCourseMock = vi.fn().mockImplementation(async (courseId: string) => {
      progressMapSignal.update((map) => {
        const next = { ...map };
        delete next[courseId];
        return next;
      });
    });

    await TestBed.configureTestingModule({
      imports: [Player],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: {
            queryParams: of({ v: 'F9-yqoS7b8w' }),
          },
        },
        {
          provide: YoutubePlayer,
          useValue: {
            currentTime: currentTimeSignal,
            duration: signal(600),
            playerState: playerStateSignal,
            isPlaying: signal(false),
            playbackRate: signal(1),
            initPlayer: initPlayerMock,
            loadVideo: vi.fn(),
            togglePlay: vi.fn(),
            skip: vi.fn(),
            setSpeed: vi.fn(),
            seekTo: vi.fn(),
            destroy: destroyPlayerMock,
          },
        },
        {
          provide: YoutubeApi,
          useValue: {
            getTranscript: vi.fn().mockResolvedValue([]),
            getVideoDetails: vi.fn().mockResolvedValue({
              id: 'F9-yqoS7b8w',
              title: 'Lecture 4 — Memory',
              duration: '2:17:00',
              thumbnailUrl: '',
              description: '00:00 Intro\n12:04 Stack vs Heap',
            }),
            getPlaylistDetails: vi.fn().mockResolvedValue(null),
            getPlaylistItems: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: FirestoreService,
          useValue: {
            notes: signal<Note[]>([
              {
                id: 'n1',
                videoId: 'F9-yqoS7b8w',
                courseId: 'video_F9-yqoS7b8w',
                uid: 'guest',
                text: 'Original note',
                timestamp: 120,
                createdAt: 1000,
              },
            ]),
            tasks: signal([]),
            bookmarks: signal([]),
            getNotes: vi.fn(),
            getTasks: vi.fn(),
            saveTasks: vi.fn(),
            getResumeTime: vi.fn(() => 185),
            saveResumeTime: vi.fn(),
            getProgress: () => ({ completedLessons: [], progressPercent: 0 }),
            progressMap: progressMapSignal,
            isSyncing: signal(false),
            getCommunityCourses: () => signal([]),
            communityCourses: signal([]),
            recordCourseStarted: recordCourseStartedMock,
            deleteCourse: deleteCourseMock,
            saveProgress: vi.fn(),
            saveNote: saveNoteMock,
            deleteNote: vi.fn(),
            bookmarkCourse: vi.fn(),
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
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Player);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create and resume from saved playback timestamp', () => {
    expect(component).toBeTruthy();
    expect(component.resumedFromSeconds()).toBe(185);
    expect(initPlayerMock).toHaveBeenCalledWith('yt-player-target', 'F9-yqoS7b8w', true, 185);
  });

  it('should parse chapters from video description and track active chapter', () => {
    expect(component.chapters()).toEqual([
      { timestamp: 0, label: '0:00', title: 'Intro' },
      { timestamp: 724, label: '12:04', title: 'Stack vs Heap' },
    ]);
    currentTimeSignal.set(730);
    expect(component.activeChapterIndex()).toBe(1);
  });

  it('should edit an existing note inline and build Markdown export', async () => {
    const note = component.notes()[0];
    component.startEditNote(note, new Event('click'));
    expect(component.editingNoteId()).toBe('n1');

    component.editingNoteText = 'Updated note';
    await component.saveEditedNote(note);

    expect(saveNoteMock).toHaveBeenCalledWith(expect.objectContaining({ id: 'n1', text: 'Updated note' }));
    expect(component.editingNoteId()).toBeNull();
    expect(component.getNotesMarkdown()).toContain('Original note');
  });

  it('should format seconds into mm:ss and h:mm:ss', () => {
    expect(component.formatTime(65)).toBe('1:05');
    expect(component.formatTime(3661)).toBe('1:01:01');
  });

  it('should toggle and expand right sidebar when selecting a tool', () => {
    component.toggleRightSidebar();
    expect(component.isRightSidebarCollapsed()).toBe(true);

    component.selectRightTool('transcript');
    expect(component.isRightSidebarCollapsed()).toBe(false);
    expect(component.rightToolTab()).toBe('transcript');
  });

  it('should navigate prev/next lessons and complete & advance', () => {
    component.isSingleVideoMode.set(false);
    component.lessons.set([
      { id: 'l1', videoId: 'v1', title: 'Lesson 1', duration: '5:00', order: 0, completed: false },
      { id: 'l2', videoId: 'v2', title: 'Lesson 2', duration: '6:00', order: 1, completed: false },
    ]);
    component.activeLessonId.set('l1');

    expect(component.hasPreviousLesson()).toBe(false);
    expect(component.hasNextLesson()).toBe(true);

    component.completeAndNextLesson();
    expect(component.lessons()[0].completed).toBe(true);
    expect(component.activeLessonId()).toBe('l2');
    expect(component.hasPreviousLesson()).toBe(true);
    expect(component.hasNextLesson()).toBe(false);

    component.goToPreviousLesson();
    expect(component.activeLessonId()).toBe('l1');
  });

  it('should load chapters, summary points, and transcript when switching playlist lessons', async () => {
    const ytApi = TestBed.inject(YoutubeApi);
    vi.spyOn(ytApi, 'getVideoDetails').mockResolvedValueOnce({
      id: 'v2',
      title: 'Lesson 2',
      duration: '12:00',
      thumbnailUrl: '',
      description: [
        'Deep dive into dynamic arrays in C.',
        '00:00 Arrays Recap',
        '06:30 Heap Resizing',
      ].join('\n'),
    });
    vi.spyOn(ytApi, 'getTranscript').mockResolvedValueOnce([
      { start: 0, dur: 10, text: 'Let us recap arrays in C.' },
    ]);

    component.isSingleVideoMode.set(false);
    component.selectLesson({
      id: 'l2',
      videoId: 'v2',
      title: 'Lesson 2',
      duration: '12:00',
      order: 1,
      completed: false,
    });
    await new Promise((r) => setTimeout(r, 0));

    expect(component.chapters()).toEqual([
      { timestamp: 0, label: '0:00', title: 'Arrays Recap' },
      { timestamp: 390, label: '6:30', title: 'Heap Resizing' },
    ]);
    expect(component.summaryPoints()).toEqual(['Deep dive into dynamic arrays in C.']);
    expect(component.transcriptLines()).toEqual([
      { start: 0, dur: 10, text: 'Let us recap arrays in C.' },
    ]);
  });

  it('should gate video playback until auditCourse() is called and lock again on dropCourse()', async () => {
    progressMapSignal.set({});
    initPlayerMock.mockClear();

    const gatedFixture = TestBed.createComponent(Player);
    const gatedComponent = gatedFixture.componentInstance;
    await gatedFixture.whenStable();

    expect(gatedComponent.isAudited()).toBe(false);
    expect(initPlayerMock).not.toHaveBeenCalled();

    gatedComponent.auditCourse();

    expect(recordCourseStartedMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'video_F9-yqoS7b8w' })
    );
    expect(gatedComponent.isAudited()).toBe(true);
    expect(initPlayerMock).toHaveBeenCalledWith('yt-player-target', 'F9-yqoS7b8w', true, 185);

    await gatedComponent.dropCourse();

    expect(deleteCourseMock).toHaveBeenCalledWith('video_F9-yqoS7b8w');
    expect(destroyPlayerMock).toHaveBeenCalled();
    expect(gatedComponent.isAudited()).toBe(false);
  });

  it('should compute estimated total course duration across playlist lessons', () => {
    component.isSingleVideoMode.set(false);
    component.lessons.set([
      { id: '1', videoId: 'v1', title: 'L1', duration: '1:15:00', order: 0, completed: false },
      { id: '2', videoId: 'v2', title: 'L2', duration: '30:00', order: 1, completed: false },
    ]);

    expect(component.totalDurationLabel()).toBe('About 1 hr 45 min to complete');
  });
});
