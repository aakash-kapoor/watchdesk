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
  let onSnapshotMock: ReturnType<typeof vi.fn>;
  let consumePendingGuestMigrationUidMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    getDocMock = vi.fn().mockResolvedValue({ exists: () => false });
    getDocsMock = vi.fn().mockResolvedValue({ empty: true, forEach: vi.fn() });
    setDocMock = vi.fn().mockResolvedValue(undefined);
    deleteDocMock = vi.fn().mockResolvedValue(undefined);
    onSnapshotMock = vi.fn(() => () => {});
    consumePendingGuestMigrationUidMock = vi.fn(() => null);

    currentUserSignal = signal<{ uid: string; isAnonymous: boolean } | null>(null);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: {
            currentUser: currentUserSignal,
            consumePendingGuestMigrationUid: consumePendingGuestMigrationUidMock,
          },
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
            onSnapshot: onSnapshotMock,
            query: vi.fn(() => ({})),
            where: vi.fn(() => ({})),
          },
        },
      ],
    });
    service = TestBed.inject(FirestoreService);
  });

  it('should be created with empty courses and empty progress', () => {
    expect(service).toBeTruthy();
    expect(service.getCommunityCourses()()).toEqual([]);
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

  it('should remove course progress without deleting saved course', async () => {
    currentUserSignal.set({ uid: 'user-1', isAnonymous: false });
    TestBed.flushEffects();

    await service.saveCommunityCourse({
      id: 'course_saved_1',
      title: 'Saved Course',
      description: 'Saved',
      thumbnailUrl: '',
      lessons: [],
      createdBy: 'user-1',
      isCommunity: false,
      createdAt: Date.now(),
    });
    await service.saveProgress('course_saved_1', '1', true, 8);
    expect(service.progressMap()['course_saved_1']).toBeTruthy();

    await service.removeCourseProgress('course_saved_1');

    expect(service.progressMap()['course_saved_1']).toBeUndefined();
    expect(service.communityCourses().some((c) => c.id === 'course_saved_1')).toBe(true);
    expect(deleteDocMock).toHaveBeenCalledWith({ path: 'users/user-1/progress/course_saved_1' });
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
    expect(deleteDocMock).toHaveBeenCalledWith({ path: 'users/user-1/courses/course_custom_1' });
    expect(deleteDocMock).toHaveBeenCalledWith({ path: 'courses/course_custom_1' });
  });

  it('should isolate saved courses when logging out and switching to guest', async () => {
    currentUserSignal.set({ uid: 'google-user-1', isAnonymous: false });
    TestBed.flushEffects();

    await service.saveCommunityCourse({
      id: 'course_private_1',
      title: 'Private Google Course',
      description: 'Only for Google user',
      thumbnailUrl: '',
      lessons: [],
      createdBy: 'google-user-1',
      isCommunity: false,
      createdAt: Date.now(),
    });
    expect(service.communityCourses().some((c) => c.id === 'course_private_1')).toBe(true);

    // Log out and log in as guest
    currentUserSignal.set(null);
    TestBed.flushEffects();
    currentUserSignal.set({ uid: 'guest_abc123', isAnonymous: true });
    TestBed.flushEffects();

    expect(service.communityCourses().some((c) => c.id === 'course_private_1')).toBe(false);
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

  it('should clear notes when server emits an empty snapshot for a video', () => {
    currentUserSignal.set({ uid: 'user-1', isAnonymous: false });
    TestBed.flushEffects();

    let snapshotCb: ((snap: any) => void) | undefined;
    onSnapshotMock.mockImplementation((_q, cb) => {
      snapshotCb = cb;
      return () => {};
    });

    service.getNotes('custom-vid');
    snapshotCb?.({
      empty: false,
      metadata: { fromCache: false },
      forEach: (cb: (d: { data: () => unknown }) => void) =>
        cb({ data: () => ({ id: 'n1', videoId: 'custom-vid', courseId: 'c1', uid: 'user-1', text: 'Hi', timestamp: 5, createdAt: 1 }) }),
    });
    expect(service.notes()).toHaveLength(1);

    snapshotCb?.({ empty: true, metadata: { fromCache: false }, forEach: vi.fn() });
    expect(service.notes()).toEqual([]);
  });

  it('should clear notes when switching to a video without cached notes', async () => {
    await service.saveNote({ id: 'n1', videoId: 'vid-a', courseId: 'c1', text: 'Note A', timestamp: 10 });
    expect(service.notes()).toHaveLength(1);

    service.getNotes('vid-b');
    expect(service.notes()).toEqual([]);
  });

  it('should not leak legacy unscoped tasks across users', () => {
    localStorage.setItem('watchdesk_tasks_vid-x', JSON.stringify([{ id: '1', text: 'Old', completed: false }]));
    currentUserSignal.set({ uid: 'user-2', isAnonymous: false });
    TestBed.flushEffects();

    service.getTasks('vid-x');
    expect(service.tasks()).toEqual([]);
  });

  it('should save and sync resume timestamps per user and video', async () => {
    currentUserSignal.set({ uid: 'user-1', isAnonymous: false });
    TestBed.flushEffects();

    await service.saveResumeTime('vid-9', 245);
    expect(service.getResumeTime('vid-9')).toBe(245);
    expect(setDocMock).toHaveBeenCalledWith(
      { path: 'users/user-1/resume/vid-9' },
      expect.objectContaining({ time: 245 }),
      { merge: true }
    );
  });

  it('should migrate guest bookmarks, courses, and resume times to Google user', async () => {
    localStorage.setItem('watchdesk_bookmarks_guest_old', JSON.stringify(['cs50x-2024']));
    localStorage.setItem(
      'watchdesk_resume_guest_old',
      JSON.stringify({ 'F9-yqoS7b8w': 310 })
    );
    localStorage.setItem(
      'watchdesk_courses_guest_old',
      JSON.stringify([
        {
          id: 'course_guest_1',
          title: 'Guest Saved',
          description: '',
          thumbnailUrl: '',
          lessons: [],
          createdBy: 'guest_old',
          isCommunity: false,
          createdAt: 1,
        },
      ])
    );
    consumePendingGuestMigrationUidMock.mockReturnValue('guest_old');

    currentUserSignal.set({ uid: 'google-uid', isAnonymous: false });
    TestBed.flushEffects();
    await new Promise((r) => setTimeout(r, 10));

    expect(service.bookmarks()).toContain('cs50x-2024');
    expect(service.getResumeTime('F9-yqoS7b8w')).toBe(310);
    expect(service.communityCourses().some((c) => c.id === 'course_guest_1')).toBe(true);
    expect(localStorage.getItem('watchdesk_bookmarks_guest_old')).toBeNull();
  });

  it('should migrate active video notes and tasks in place when guest signs in', async () => {
    currentUserSignal.set({ uid: 'guest_live', isAnonymous: true });
    TestBed.flushEffects();

    await service.saveNote({
      id: 'n_guest_1',
      videoId: 'vid-active',
      courseId: 'video_vid-active',
      text: 'Guest note',
      timestamp: 42,
    });
    await service.saveTasks('vid-active', [{ id: 't1', text: 'Guest goal', completed: false }]);
    service.getNotes('vid-active');
    service.getTasks('vid-active');

    consumePendingGuestMigrationUidMock.mockReturnValue('guest_live');
    currentUserSignal.set({ uid: 'google-uid-2', isAnonymous: false });
    TestBed.flushEffects();
    await new Promise((r) => setTimeout(r, 15));

    expect(service.notes().some((n) => n.text === 'Guest note')).toBe(true);
    expect(service.tasks().some((t) => t.text === 'Guest goal')).toBe(true);
  });

  it('should not reload or clear notes when currentUser updates with the same uid', async () => {
    currentUserSignal.set({ uid: 'user-same', isAnonymous: false });
    TestBed.flushEffects();

    await service.saveNote({
      id: 'n_same',
      videoId: 'v-same',
      courseId: 'c-same',
      text: 'Keep me',
      timestamp: 5,
    });
    expect(service.notes()).toHaveLength(1);

    currentUserSignal.set({ uid: 'user-same', isAnonymous: false });
    TestBed.flushEffects();

    expect(service.notes()).toHaveLength(1);
    expect(service.notes()[0].text).toBe('Keep me');
  });
});
