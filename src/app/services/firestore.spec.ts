import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

const { getDocMock, getDocsMock, setDocMock } = vi.hoisted(() => ({
  getDocMock: vi.fn(),
  getDocsMock: vi.fn(),
  setDocMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(() => ({})),
  collection: vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') })),
  doc: vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') })),
  setDoc: setDocMock,
  getDoc: getDocMock,
  getDocs: getDocsMock,
  deleteDoc: vi.fn().mockResolvedValue(undefined),
  onSnapshot: vi.fn(() => () => {}),
  query: vi.fn(() => ({})),
  where: vi.fn(() => ({})),
}));

import { AuthService } from './auth';
import { FirestoreService } from './firestore';

describe('FirestoreService', () => {
  let service: FirestoreService;
  let currentUserSignal: ReturnType<typeof signal<{ uid: string; isAnonymous: boolean } | null>>;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();

    getDocMock.mockResolvedValue({ exists: () => false });
    getDocsMock.mockResolvedValue({ empty: true, forEach: vi.fn() });

    currentUserSignal = signal<{ uid: string; isAnonymous: boolean } | null>(null);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AuthService,
          useValue: { currentUser: currentUserSignal },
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
});
