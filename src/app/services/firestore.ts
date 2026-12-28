import { Injectable, InjectionToken, effect, inject, signal, untracked } from '@angular/core';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  query,
  where
} from 'firebase/firestore';
import { AuthService } from './auth';
import { Note } from '../models/note';
import { Course } from '../models/course';
import { Task } from '../models/task';

export const FIRESTORE_API = new InjectionToken('FIRESTORE_API', {
  providedIn: 'root',
  factory: () => ({
    getFirestore,
    collection,
    doc,
    setDoc,
    getDoc,
    getDocs,
    deleteDoc,
    onSnapshot,
    query,
    where,
  }),
});

export interface CourseProgress {
  completedLessons: string[];
  progressPercent: number;
}

@Injectable({
  providedIn: 'root',
})
export class FirestoreService {
  private static readonly DEFAULT_COURSE_IDS = new Set([
    'cs50x-2024',
    'angular-21-mastery',
    'ts-advanced-patterns',
  ]);

  private fs = inject(FIRESTORE_API);
  private db = this.fs.getFirestore();
  private notesUnsubscribe: (() => void) | null = null;
  private tasksUnsubscribe: (() => void) | null = null;

  // Signals for state
  readonly notes = signal<Note[]>([]);
  readonly tasks = signal<Task[]>([]);
  readonly bookmarks = signal<string[]>([]);
  readonly communityCourses = signal<Course[]>([]);
  readonly progressMap = signal<Record<string, CourseProgress>>({});

  constructor(private auth: AuthService) {
    this.initDefaultCommunityCourses();
    effect(() => {
      const user = this.auth.currentUser();
      untracked(() => this.loadUserState(user));
    });
  }

  private get uid(): string {
    return this.auth.currentUser()?.uid || 'guest';
  }

  private canSyncUser(user: { uid: string } | null): boolean {
    return !!user && !user.uid.startsWith('guest_');
  }

  private loadUserState(user: { uid: string } | null) {
    const uid = user?.uid || 'guest';

    // Load cached bookmarks
    const cachedBookmarks = localStorage.getItem(`watchdesk_bookmarks_${uid}`);
    if (cachedBookmarks) {
      try {
        this.bookmarks.set(JSON.parse(cachedBookmarks));
      } catch {
        this.bookmarks.set([]);
      }
    } else {
      this.bookmarks.set([]);
    }

    // Load cached progress
    const cachedProgress = localStorage.getItem(`watchdesk_progress_${uid}`);
    if (cachedProgress) {
      try {
        this.progressMap.set(JSON.parse(cachedProgress));
      } catch {
        this.progressMap.set({});
      }
    } else {
      this.progressMap.set({});
    }

    if (this.canSyncUser(user)) {
      this.syncUserDataFromFirestore(uid);
    }
  }

  private async syncUserDataFromFirestore(uid: string) {
    try {
      const userDocRef = this.fs.doc(this.db, 'users', uid);
      const snap = await this.fs.getDoc(userDocRef);
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data['bookmarks'])) {
          this.bookmarks.set(data['bookmarks']);
          localStorage.setItem(`watchdesk_bookmarks_${uid}`, JSON.stringify(data['bookmarks']));
        }
      }
    } catch (e) {
      console.warn('Could not sync user document from Firestore:', e);
    }

    try {
      const progressCol = this.fs.collection(this.db, 'users', uid, 'progress');
      const progSnap = await this.fs.getDocs(progressCol);
      if (!progSnap.empty) {
        const merged: Record<string, CourseProgress> = { ...this.progressMap() };
        progSnap.forEach((d) => {
          const data = d.data();
          merged[d.id] = {
            completedLessons: Array.isArray(data['completedLessons']) ? data['completedLessons'] : [],
            progressPercent: typeof data['progressPercent'] === 'number' ? data['progressPercent'] : 0,
          };
        });
        this.progressMap.set(merged);
        localStorage.setItem(`watchdesk_progress_${uid}`, JSON.stringify(merged));
      }
    } catch (e) {
      console.warn('Could not sync user progress from Firestore:', e);
    }
  }

  // --- NOTES ---
  async saveNote(note: Partial<Note>): Promise<Note> {
    const id = note.id || 'note_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const newNote: Note = {
      id,
      videoId: note.videoId || '',
      courseId: note.courseId || '',
      uid: this.uid,
      text: note.text || '',
      timestamp: note.timestamp || 0,
      createdAt: note.createdAt || Date.now(),
    };

    // Update signal immediately for instant UI response (preserve position when editing)
    const exists = this.notes().some((n) => n.id === id);
    const updated = exists
      ? this.notes().map((n) => (n.id === id ? newNote : n))
      : [newNote, ...this.notes()];
    this.notes.set(updated);
    this.saveNotesToStorage(newNote.videoId, updated);

    // Save to Firestore
    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const noteDocRef = this.fs.doc(this.db, 'users', this.uid, 'notes', id);
        await this.fs.setDoc(noteDocRef, newNote);
      } catch (e) {
        console.warn('Failed to save note to Firestore, persisted locally:', e);
      }
    }

    return newNote;
  }

  getNotes(videoId: string) {
    if (this.notesUnsubscribe) {
      this.notesUnsubscribe();
      this.notesUnsubscribe = null;
    }

    // Load from local storage
    const cached = localStorage.getItem(`watchdesk_notes_${this.uid}_${videoId}`);
    if (cached) {
      try {
        this.notes.set(JSON.parse(cached));
      } catch {}
    } else if (videoId === '2w-bZacYy1k') {
      // Default demo notes for CS50x Memory lecture
      const demoNotes: Note[] = [
        {
          id: 'demo-1',
          videoId: '2w-bZacYy1k',
          courseId: 'cs50x-2024',
          uid: this.uid,
          text: 'Stack = local variables, automatically reclaimed. Heap = dynamic allocation via malloc, must free manually or memory leak.',
          timestamp: 724, // 12:04
          createdAt: Date.now() - 3600000 * 24,
        },
        {
          id: 'demo-2',
          videoId: '2w-bZacYy1k',
          courseId: 'cs50x-2024',
          uid: this.uid,
          text: 'Segmentation fault occurs when accessing unauthorized memory addresses. NULL pointer dereference is the classic cause.',
          timestamp: 1491, // 24:51
          createdAt: Date.now() - 3600000 * 12,
        },
        {
          id: 'demo-3',
          videoId: '2w-bZacYy1k',
          courseId: 'cs50x-2024',
          uid: this.uid,
          text: 'int *p = &x means p stores the memory address of x. *p dereferences the pointer to access the value at that address.',
          timestamp: 2208, // 36:48
          createdAt: Date.now() - 3600000 * 2,
        },
      ];
      this.notes.set(demoNotes);
      this.saveNotesToStorage(videoId, demoNotes);
    }

    // Try listening to Firestore
    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const notesCol = this.fs.collection(this.db, 'users', this.uid, 'notes');
        const q = this.fs.query(notesCol, this.fs.where('videoId', '==', videoId));
        this.notesUnsubscribe = this.fs.onSnapshot(
          q,
          (snapshot) => {
            if (!snapshot.empty) {
              const fetched: Note[] = [];
              snapshot.forEach((d) => fetched.push(d.data() as Note));
              fetched.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
              this.notes.set(fetched);
              this.saveNotesToStorage(videoId, fetched);
            }
          },
          (err) => {
            console.warn('Firestore onSnapshot error for notes:', err);
          }
        );
      } catch (e) {
        console.warn('Error setting up notes listener:', e);
      }
    }

    return this.notes;
  }

  async deleteNote(noteId: string, videoId?: string) {
    const updated = this.notes().filter((n) => n.id !== noteId);
    this.notes.set(updated);
    if (videoId) {
      this.saveNotesToStorage(videoId, updated);
    }

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const noteRef = this.fs.doc(this.db, 'users', this.uid, 'notes', noteId);
        await this.fs.deleteDoc(noteRef);
      } catch (e) {
        console.warn('Failed to delete note from Firestore, deleted locally:', e);
      }
    }
  }

  private saveNotesToStorage(videoId: string, list: Note[]) {
    localStorage.setItem(`watchdesk_notes_${this.uid}_${videoId}`, JSON.stringify(list));
  }

  // --- TASKS ---
  getTasks(videoId: string) {
    if (this.tasksUnsubscribe) {
      this.tasksUnsubscribe();
      this.tasksUnsubscribe = null;
    }

    const storageKey = `watchdesk_tasks_${this.uid}_${videoId}`;
    const stored = localStorage.getItem(storageKey) ?? localStorage.getItem(`watchdesk_tasks_${videoId}`);
    if (stored) {
      try {
        this.tasks.set(JSON.parse(stored));
      } catch {
        this.tasks.set([]);
      }
    } else if (videoId === '2w-bZacYy1k') {
      const demoTasks: Task[] = [
        { id: '1', text: 'Watch Lecture 4 on Pointers & Memory', completed: true },
        { id: '2', text: 'Implement swap function using pointer references', completed: false },
        { id: '3', text: 'Complete Problem Set 4: Filter and Recover', completed: false },
      ];
      this.tasks.set(demoTasks);
      this.saveTasksToStorage(videoId, demoTasks);
    } else {
      this.tasks.set([]);
    }

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const taskDocRef = this.fs.doc(this.db, 'users', this.uid, 'tasks', videoId);
        this.tasksUnsubscribe = this.fs.onSnapshot(
          taskDocRef,
          (snap) => {
            if (snap.exists()) {
              const items = snap.data()?.['items'];
              if (Array.isArray(items)) {
                this.tasks.set(items);
                this.saveTasksToStorage(videoId, items);
              }
            }
          },
          (err) => {
            console.warn('Firestore onSnapshot error for tasks:', err);
          }
        );
      } catch (e) {
        console.warn('Error setting up tasks listener:', e);
      }
    }

    return this.tasks;
  }

  async saveTasks(videoId: string, list: Task[]) {
    this.tasks.set(list);
    this.saveTasksToStorage(videoId, list);

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const taskDocRef = this.fs.doc(this.db, 'users', this.uid, 'tasks', videoId);
        await this.fs.setDoc(taskDocRef, { items: list, updatedAt: Date.now() }, { merge: true });
      } catch (e) {
        console.warn('Failed to save tasks to Firestore, persisted locally:', e);
      }
    }
  }

  private saveTasksToStorage(videoId: string, list: Task[]) {
    localStorage.setItem(`watchdesk_tasks_${this.uid}_${videoId}`, JSON.stringify(list));
  }

  // --- PROGRESS ---
  async saveProgress(courseId: string, lessonId: string, completed: boolean, totalLessons = 10) {
    const currentMap = { ...this.progressMap() };
    const courseProg = currentMap[courseId] || { completedLessons: [], progressPercent: 0 };
    let completedLessons = [...courseProg.completedLessons];

    if (completed) {
      if (!completedLessons.includes(lessonId)) {
        completedLessons.push(lessonId);
      }
    } else {
      completedLessons = completedLessons.filter((id) => id !== lessonId);
    }

    const total = Math.max(1, totalLessons);
    const progressPercent = Math.min(100, Math.round((completedLessons.length / total) * 100));

    currentMap[courseId] = { completedLessons, progressPercent };
    this.progressMap.set(currentMap);
    localStorage.setItem(`watchdesk_progress_${this.uid}`, JSON.stringify(currentMap));

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const progressRef = this.fs.doc(this.db, 'users', this.uid, 'progress', courseId);
        await this.fs.setDoc(progressRef, { completedLessons, progressPercent, updatedAt: Date.now() }, { merge: true });
      } catch (e) {
        console.warn('Failed to save progress to Firestore:', e);
      }
    }
  }

  getProgress(courseId: string) {
    const current = this.progressMap()[courseId];
    return current || { completedLessons: [], progressPercent: 0 };
  }

  // --- BOOKMARKS ---
  async bookmarkCourse(courseId: string) {
    const current = this.bookmarks();
    let updated: string[];
    if (current.includes(courseId)) {
      updated = current.filter((id) => id !== courseId);
    } else {
      updated = [...current, courseId];
    }
    this.bookmarks.set(updated);
    localStorage.setItem(`watchdesk_bookmarks_${this.uid}`, JSON.stringify(updated));

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const userDocRef = this.fs.doc(this.db, 'users', this.uid);
        await this.fs.setDoc(userDocRef, { bookmarks: updated }, { merge: true });
      } catch (e) {
        console.warn('Failed to save bookmark to Firestore:', e);
      }
    }
  }

  getBookmarks() {
    return this.bookmarks;
  }

  // --- COMMUNITY COURSES ---
  canDeleteCourse(course: Course): boolean {
    if (FirestoreService.DEFAULT_COURSE_IDS.has(course.id)) return false;
    return course.createdBy === this.uid || course.createdBy === 'user' || !course.isCommunity;
  }

  async saveCommunityCourse(course: Course) {
    const updated = [course, ...this.communityCourses().filter((c) => c.id !== course.id)];
    this.communityCourses.set(updated);

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const courseRef = this.fs.doc(this.db, 'courses', course.id);
        await this.fs.setDoc(courseRef, course, { merge: true });
      } catch (e) {
        console.warn('Failed to save community course to Firestore:', e);
      }
    }
  }

  async removeCourseProgress(courseId: string) {
    const currentMap = { ...this.progressMap() };
    if (courseId in currentMap) {
      delete currentMap[courseId];
      this.progressMap.set(currentMap);
      localStorage.setItem(`watchdesk_progress_${this.uid}`, JSON.stringify(currentMap));
    }

    this.clearLastSessionIfMatches(courseId);

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const progressRef = this.fs.doc(this.db, 'users', this.uid, 'progress', courseId);
        await this.fs.deleteDoc(progressRef);
      } catch (e) {
        console.warn('Failed to delete course progress from Firestore:', e);
      }
    }
  }

  async deleteCourse(courseId: string) {
    const target = this.communityCourses().find((c) => c.id === courseId);
    if (target && !this.canDeleteCourse(target)) {
      await this.removeCourseProgress(courseId);
      return;
    }

    this.communityCourses.update((list) => list.filter((c) => c.id !== courseId));
    await this.removeCourseProgress(courseId);

    if (this.bookmarks().includes(courseId)) {
      await this.bookmarkCourse(courseId);
    }

    if (this.canSyncUser(this.auth.currentUser()) && target?.createdBy === this.uid) {
      try {
        const courseRef = this.fs.doc(this.db, 'courses', courseId);
        await this.fs.deleteDoc(courseRef);
      } catch (e) {
        console.warn('Failed to delete course from Firestore:', e);
      }
    }
  }

  private clearLastSessionIfMatches(courseId: string) {
    const raw = localStorage.getItem('watchdesk_last_session');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.courseId === courseId) {
        localStorage.removeItem('watchdesk_last_session');
      }
    } catch {}
  }

  recordCourseStarted(course: Course) {
    const existing = this.communityCourses().find((c) => c.id === course.id);
    if (!existing) {
      this.saveCommunityCourse(course);
    }
    const current = this.progressMap();
    if (!current[course.id]) {
      const updated = {
        ...current,
        [course.id]: { completedLessons: [], progressPercent: 0 },
      };
      this.progressMap.set(updated);
      localStorage.setItem(`watchdesk_progress_${this.uid}`, JSON.stringify(updated));
    }
  }

  getCommunityCourses() {
    return this.communityCourses;
  }

  private initDefaultCommunityCourses() {
    const defaults: Course[] = [
      {
        id: 'cs50x-2024',
        title: 'CS50x — Introduction to Computer Science',
        description: 'Harvard University course on computer science concepts, C, Python, SQL, data structures, algorithms, and web development.',
        thumbnailUrl: 'https://i.ytimg.com/vi/8hly31xKli0/hqdefault.jpg',
        playlistId: 'PLhQjrBD2T381WAHyx1pq-sBfykqMBI7V4',
        createdBy: 'cs50-harvard',
        isCommunity: true,
        createdAt: Date.now() - 10000000,
        lessons: [
          { id: '1', videoId: '8hly31xKli0', title: 'Lecture 0 — Scratch & Computational Thinking', duration: '1h 14m', order: 0, completed: false },
          { id: '2', videoId: 'zYierUhIFNQ', title: 'Lecture 1 — C & Compilation', duration: '2h 03m', order: 1, completed: false },
          { id: '3', videoId: 'p3q548a3n30', title: 'Lecture 2 — Arrays & Memory Layout', duration: '1h 52m', order: 2, completed: false },
          { id: '4', videoId: '4oqjcKGX1b4', title: 'Lecture 3 — Algorithms & Big O', duration: '1h 59m', order: 3, completed: false },
          { id: '5', videoId: '2w-bZacYy1k', title: 'Lecture 4 — Memory & Pointers', duration: '2h 17m', order: 4, completed: false },
          { id: '6', videoId: '55l-aZ7_OUT', title: 'Lecture 5 — Data Structures', duration: '2h 04m', order: 5, completed: false },
          { id: '7', videoId: 'xP5q8n9Y42g', title: 'Lecture 6 — Python Scripting', duration: '1h 44m', order: 6, completed: false },
          { id: '8', videoId: '0p4v8XqPq5M', title: 'Lecture 7 — SQL & Schemas', duration: '1h 38m', order: 7, completed: false },
        ],
      },
      {
        id: 'angular-21-mastery',
        title: 'Angular 21 & Signals Deep Dive',
        description: 'Master modern Angular: standalone architecture, fine-grained signals, computed state, effects, and modern router features.',
        thumbnailUrl: 'https://i.ytimg.com/vi/3qBXWUpoPHo/hqdefault.jpg',
        playlistId: 'PL4cUxeGkcC9joIM91nLzd_qaH_AimmdAR',
        createdBy: 'community-dev',
        isCommunity: true,
        createdAt: Date.now() - 8000000,
        lessons: [
          { id: 'a1', videoId: '3qBXWUpoPHo', title: 'Introduction to Angular 21 Standalone', duration: '18:30', order: 0, completed: false },
          { id: 'a2', videoId: 'kJQP7kiw5Fk', title: 'Signals vs Observables in Practice', duration: '24:15', order: 1, completed: false },
          { id: 'a3', videoId: 'gieEQFIfgYc', title: 'Computed Signals & Linked Signals', duration: '22:00', order: 2, completed: false },
          { id: 'a4', videoId: 'W6NZfCO5SIk', title: 'Modern Routing & Deferrable Views', duration: '31:40', order: 3, completed: false },
        ],
      },
      {
        id: 'ts-advanced-patterns',
        title: 'TypeScript Advanced Patterns & Types',
        description: 'Generics, conditional types, template literal types, mapped types, and type-safe architectures.',
        thumbnailUrl: 'https://i.ytimg.com/vi/gieEQFIfgYc/hqdefault.jpg',
        playlistId: 'PL0Zuz27SZ-6PRCpm9clX0WiBEMB70dWwd',
        createdBy: 'community-dev',
        isCommunity: true,
        createdAt: Date.now() - 5000000,
        lessons: [
          { id: 't1', videoId: 'gieEQFIfgYc', title: 'TypeScript Foundations & Strict Mode', duration: '28:10', order: 0, completed: false },
          { id: 't2', videoId: '8aGhZQkoFbQ', title: 'Conditional Types & Infer Keyword', duration: '35:20', order: 1, completed: false },
          { id: 't3', videoId: 'W6NZfCO5SIk', title: 'Type Guards & Brand Types', duration: '29:45', order: 2, completed: false },
        ],
      },
    ];

    this.communityCourses.set(defaults);

    // Fetch any remote community courses
    try {
      const coursesCol = this.fs.collection(this.db, 'courses');
      this.fs.getDocs(coursesCol).then((snap) => {
        if (!snap.empty) {
          const fetched: Course[] = [];
          snap.forEach((d) => fetched.push(d.data() as Course));
          // merge defaults with fetched
          const combined = [...fetched, ...defaults.filter((d) => !fetched.some((f) => f.id === d.id))];
          this.communityCourses.set(combined);
        }
      }).catch((e) => {
        console.warn('Could not fetch community courses from Firestore:', e);
      });
    } catch (e) {
      console.warn('Firestore community courses error:', e);
    }
  }
}

export { FirestoreService as Firestore };
