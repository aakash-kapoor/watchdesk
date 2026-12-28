import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AuthService } from './auth';
import { FIRESTORE_API, FirestoreService } from './firestore';

describe('FirestoreService', () => {
  let service: FirestoreService;
  let currentUserSignal: ReturnType<typeof signal<{ uid: string; isAnonymous: boolean } | null>>;
  let getDocMock: ReturnType<typeof vi.fn>;
  let getDocsMock: ReturnType<typeof vi.fn>;
  let setDocMock: ReturnType<typeof vi.fn>;
  let deleteDocMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    getDocMock = vi.fn().mockResolvedValue({ exists: () => false });
    getDocsMock = vi.fn().mockResolvedValue({ empty: true, forEach: vi.fn() });
    setDocMock = vi.fn().mockResolvedValue(undefined);
    deleteDocMock = vi.fn().mockResolvedValue(undefined);

    currentUserSignal = signal<{ uid: string; isAnonymous: boolean } | null>(null);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { currentUser: currentUserSignal },
        },
        {
          provide: FIRESTORE_API,
          useValue: {
            getFirestore: vi.fn(() => ({})),
            collection: vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') })),
            doc: vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') })),
            setDoc: setDocMock,
            getDoc: getDocMock,
            getDocs: getDocsMock,
            deleteDoc: deleteDocMock,
            onSnapshot: vi.fn(() => () => {}),
            query: vi.fn(() => ({})),
            where: vi.fn(() => ({})),
          },
        },
      ],
    });
    service = TestBed.inject(FirestoreService);
  });

  it('should be created with default courses and empty progress', () => {
    expect(service).toBeTruthy();
    expect(service.getCommunityCourses()().length).toBeGreaterThan(0);
    expect(service.getProgress('unknown-course')).toEqual({
      completedLessons: [],
      progressPercent: 0,
    });
  });

  it('should sync bookmarks and progress when a Firebase user resolves', async () => {
    getDocMock.mockResolvedValueOnce({
      exists: () => true,
      data: () => ({ bookmarks: ['cs50x-2024'] }),
    });
    getDocsMock.mockImplementation(async (ref: { path?: string }) => {
      if (ref?.path === 'users/user-1/progress') {
        const docs = [
          {
            id: 'cs50x-2024',
            data: () => ({ completedLessons: ['1', '2'], progressPercent: 25 }),
          },
        ];
        return {
          empty: false,
          forEach: (cb: (d: (typeof docs)[number]) => void) => docs.forEach(cb),
        };
      }
      return { empty: true, forEach: vi.fn() };
    });

    currentUserSignal.set({ uid: 'user-1', isAnonymous: false });
    TestBed.flushEffects();
    await new Promise((r) => setTimeout(r, 0));

    expect(service.bookmarks()).toEqual(['cs50x-2024']);
    expect(service.getProgress('cs50x-2024')).toEqual({
      completedLessons: ['1', '2'],
      progressPercent: 25,
    });
  });

  it('should save and sync tasks per user and video', async () => {
    currentUserSignal.set({ uid: 'user-1', isAnonymous: false });
    TestBed.flushEffects();

    const tasks = [{ id: 't1', text: 'Review pointers', completed: false }];
    await service.saveTasks('vid123', tasks);

    expect(service.tasks()).toEqual(tasks);
    expect(setDocMock).toHaveBeenCalledWith(
      { path: 'users/user-1/tasks/vid123' },
      expect.objectContaining({ items: tasks }),
      { merge: true }
    );
  });

  it('should remove course progress without deleting default courses', async () => {
    currentUserSignal.set({ uid: 'user-1', isAnonymous: false });
    TestBed.flushEffects();

    await service.saveProgress('cs50x-2024', '1', true, 8);
    expect(service.progressMap()['cs50x-2024']).toBeTruthy();

    await service.deleteCourse('cs50x-2024');

    expect(service.progressMap()['cs50x-2024']).toBeUndefined();
    expect(service.communityCourses().some((c) => c.id === 'cs50x-2024')).toBe(true);
    expect(deleteDocMock).toHaveBeenCalledWith({ path: 'users/user-1/progress/cs50x-2024' });
  });

  it('should delete user-created courses from communityCourses and Firestore', async () => {
    currentUserSignal.set({ uid: 'user-1', isAnonymous: false });
    TestBed.flushEffects();

    await service.saveCommunityCourse({
      id: 'course_custom_1',
      title: 'My Custom Course',
      description: 'Custom',
      thumbnailUrl: '',
      lessons: [],
      createdBy: 'user-1',
      isCommunity: true,
      createdAt: Date.now(),
    });
    await service.saveProgress('course_custom_1', '1', true, 1);

    await service.deleteCourse('course_custom_1');

    expect(service.communityCourses().some((c) => c.id === 'course_custom_1')).toBe(false);
    expect(service.progressMap()['course_custom_1']).toBeUndefined();
    expect(deleteDocMock).toHaveBeenCalledWith({ path: 'courses/course_custom_1' });
  });

  it('should update an existing note in place when editing', async () => {
    await service.saveNote({ id: 'n1', videoId: 'v1', courseId: 'c1', text: 'First', timestamp: 10 });
    await service.saveNote({ id: 'n2', videoId: 'v1', courseId: 'c1', text: 'Second', timestamp: 20 });
    await service.saveNote({ id: 'n1', videoId: 'v1', courseId: 'c1', text: 'First edited', timestamp: 10 });

    expect(service.notes().map((n) => ({ id: n.id, text: n.text }))).toEqual([
      { id: 'n2', text: 'Second' },
      { id: 'n1', text: 'First edited' },
    ]);
  });
});
