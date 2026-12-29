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
  private activeNotesVideoId: string | null = null;
  private activeTasksVideoId: string | null = null;

  // Signals for state
  readonly notes = signal<Note[]>([]);
  readonly tasks = signal<Task[]>([]);
  readonly bookmarks = signal<string[]>([]);
  readonly communityCourses = signal<Course[]>([]);
  readonly progressMap = signal<Record<string, CourseProgress>>({});
  readonly resumeMap = signal<Record<string, number>>({});

  constructor(private auth: AuthService) {
    this.communityCourses.set(this.getDefaultCourses());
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

  private loadUserState(user: { uid: string; isAnonymous?: boolean } | null) {
    const uid = user?.uid || 'guest';

    // Tear down active per-video listeners and clear previous user's notes/tasks
    if (this.notesUnsubscribe) {
      this.notesUnsubscribe();
      this.notesUnsubscribe = null;
    }
    if (this.tasksUnsubscribe) {
      this.tasksUnsubscribe();
      this.tasksUnsubscribe = null;
    }
    if (!user) {
      this.activeNotesVideoId = null;
      this.activeTasksVideoId = null;
    }
    this.notes.set([]);
    this.tasks.set([]);

    // Load cached user courses (isolated per uid) + built-in starter courses
    const defaults = this.getDefaultCourses();
    const cachedCourses = localStorage.getItem(`watchdesk_courses_${uid}`);
    if (cachedCourses) {
      try {
        const parsed = JSON.parse(cachedCourses) as Course[];
        const merged = [
          ...parsed,
          ...defaults.filter((d) => !parsed.some((c) => c.id === d.id)),
        ];
        this.communityCourses.set(merged);
      } catch {
        this.communityCourses.set(defaults);
      }
    } else {
      this.communityCourses.set(defaults);
    }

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

    // Load cached resume timestamps
    this.resumeMap.set(this.readResumeMapFromStorage(uid));

    if (this.canSyncUser(user)) {
      this.syncUserDataFromFirestore(uid, !user?.isAnonymous);
    }
  }

  private async syncUserDataFromFirestore(uid: string, allowGuestMigration = false) {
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

    try {
      const userCoursesCol = this.fs.collection(this.db, 'users', uid, 'courses');
      const userCoursesSnap = await this.fs.getDocs(userCoursesCol);
      const legacyCol = this.fs.collection(this.db, 'courses');
      const legacyQuery = this.fs.query(legacyCol, this.fs.where('createdBy', '==', uid));
      const legacySnap = await this.fs.getDocs(legacyQuery);

      const remoteUserCourses: Course[] = [];
      if (!userCoursesSnap.empty) {
        userCoursesSnap.forEach((d) => remoteUserCourses.push(d.data() as Course));
      }
      if (!legacySnap.empty) {
        legacySnap.forEach((d) => {
          const c = d.data() as Course;
          if (!remoteUserCourses.some((u) => u.id === c.id)) {
            remoteUserCourses.push(c);
          }
        });
      }

      if (remoteUserCourses.length > 0 && this.uid === uid) {
        const defaults = this.getDefaultCourses();
        const combined = [
          ...remoteUserCourses,
          ...defaults.filter((d) => !remoteUserCourses.some((r) => r.id === d.id)),
        ];
        this.communityCourses.set(combined);
        this.saveUserCoursesToStorage(uid, remoteUserCourses);
      }
    } catch (e) {
      console.warn('Could not sync user courses from Firestore:', e);
    }

    try {
      const resumeCol = this.fs.collection(this.db, 'users', uid, 'resume');
      const resumeSnap = await this.fs.getDocs(resumeCol);
      if (!resumeSnap.empty) {
        const merged: Record<string, number> = { ...this.resumeMap() };
        resumeSnap.forEach((d) => {
          const t = d.data()['time'];
          if (typeof t === 'number' && t >= 5) {
            merged[d.id] = Math.floor(t);
          }
        });
        this.resumeMap.set(merged);
        this.writeResumeMapToStorage(uid, merged);
      }
    } catch (e) {
      console.warn('Could not sync resume timestamps from Firestore:', e);
    }

    if (allowGuestMigration) {
      const guestUid = this.auth.consumePendingGuestMigrationUid?.(uid);
      if (guestUid) {
        await this.migrateGuestData(guestUid, uid);
      }
    }

    if (this.uid === uid) {
      if (this.activeNotesVideoId) {
        this.getNotes(this.activeNotesVideoId);
      }
      if (this.activeTasksVideoId) {
        this.getTasks(this.activeTasksVideoId);
      }
    }
  }

  // --- RESUME TIMESTAMPS ---
  getResumeTime(videoId: string): number {
    if (!videoId) return 0;
    const t = this.resumeMap()[videoId];
    return typeof t === 'number' && t >= 5 ? Math.floor(t) : 0;
  }

  async saveResumeTime(videoId: string, seconds: number) {
    if (!videoId) return;
    const floored = Math.floor(seconds);
    const updated = { ...this.resumeMap() };

    if (floored < 5) {
      delete updated[videoId];
    } else {
      updated[videoId] = floored;
    }

    this.resumeMap.set(updated);
    this.writeResumeMapToStorage(this.uid, updated);

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const resumeRef = this.fs.doc(this.db, 'users', this.uid, 'resume', videoId);
        if (floored < 5) {
          await this.fs.deleteDoc(resumeRef);
        } else {
          await this.fs.setDoc(resumeRef, { time: floored, updatedAt: Date.now() }, { merge: true });
        }
      } catch (e) {
        console.warn('Failed to save resume timestamp to Firestore:', e);
      }
    }
  }

  private readResumeMapFromStorage(uid: string): Record<string, number> {
    const raw = localStorage.getItem(`watchdesk_resume_${uid}`);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw) as Record<string, number | { time?: number }>;
      const normalized: Record<string, number> = {};
      for (const [vid, val] of Object.entries(parsed)) {
        const t = typeof val === 'number' ? val : val?.time;
        if (typeof t === 'number' && t >= 5) {
          normalized[vid] = Math.floor(t);
        }
      }
      return normalized;
    } catch {
      return {};
    }
  }

  private writeResumeMapToStorage(uid: string, map: Record<string, number>) {
    localStorage.setItem(`watchdesk_resume_${uid}`, JSON.stringify(map));
  }

  private async migrateGuestData(guestUid: string, targetUid: string) {
    if (this.uid !== targetUid) return;

    // 1. Migrate bookmarks
    const guestBookmarksRaw = localStorage.getItem(`watchdesk_bookmarks_${guestUid}`);
    if (guestBookmarksRaw) {
      try {
        const guestBookmarks = JSON.parse(guestBookmarksRaw) as string[];
        if (Array.isArray(guestBookmarks) && guestBookmarks.length > 0) {
          const merged = Array.from(new Set([...this.bookmarks(), ...guestBookmarks]));
          this.bookmarks.set(merged);
          localStorage.setItem(`watchdesk_bookmarks_${targetUid}`, JSON.stringify(merged));
          const userDocRef = this.fs.doc(this.db, 'users', targetUid);
          await this.fs.setDoc(userDocRef, { bookmarks: merged }, { merge: true });
        }
      } catch {}
      localStorage.removeItem(`watchdesk_bookmarks_${guestUid}`);
    }

    // 2. Migrate progress
    const guestProgRaw = localStorage.getItem(`watchdesk_progress_${guestUid}`);
    if (guestProgRaw) {
      try {
        const guestProg = JSON.parse(guestProgRaw) as Record<string, CourseProgress>;
        const mergedProg = { ...this.progressMap() };
        for (const [courseId, prog] of Object.entries(guestProg)) {
          const existing = mergedProg[courseId];
          if (!existing || prog.completedLessons.length > existing.completedLessons.length) {
            mergedProg[courseId] = prog;
            const progressRef = this.fs.doc(this.db, 'users', targetUid, 'progress', courseId);
            await this.fs.setDoc(progressRef, { ...prog, updatedAt: Date.now() }, { merge: true });
          }
        }
        this.progressMap.set(mergedProg);
        localStorage.setItem(`watchdesk_progress_${targetUid}`, JSON.stringify(mergedProg));
      } catch {}
      localStorage.removeItem(`watchdesk_progress_${guestUid}`);
    }

    // 3. Migrate user-saved courses
    const guestCoursesRaw = localStorage.getItem(`watchdesk_courses_${guestUid}`);
    if (guestCoursesRaw) {
      try {
        const guestCourses = JSON.parse(guestCoursesRaw) as Course[];
        for (const c of guestCourses) {
          await this.saveCommunityCourse({ ...c, createdBy: targetUid });
        }
      } catch {}
      localStorage.removeItem(`watchdesk_courses_${guestUid}`);
    }

    // 4. Migrate resume timestamps
    const guestResume = this.readResumeMapFromStorage(guestUid);
    for (const [vid, time] of Object.entries(guestResume)) {
      if (!this.resumeMap()[vid]) {
        await this.saveResumeTime(vid, time);
      }
    }
    localStorage.removeItem(`watchdesk_resume_${guestUid}`);

    // 5. Migrate notes & tasks
    const notePrefix = `watchdesk_notes_${guestUid}_`;
    const taskPrefix = `watchdesk_tasks_${guestUid}_`;
    const keysToMigrate: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith(notePrefix) || k.startsWith(taskPrefix))) {
        keysToMigrate.push(k);
      }
    }

    for (const key of keysToMigrate) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        if (key.startsWith(notePrefix)) {
          const guestNotes = JSON.parse(raw) as Note[];
          for (const n of guestNotes) {
            if (!n.id.startsWith('demo-')) {
              await this.saveNote({ ...n, uid: targetUid });
            }
          }
        } else if (key.startsWith(taskPrefix)) {
          const vid = key.slice(taskPrefix.length);
          const guestTasks = JSON.parse(raw) as Task[];
          if (guestTasks.length > 0 && !localStorage.getItem(`watchdesk_tasks_${targetUid}_${vid}`)) {
            await this.saveTasks(vid, guestTasks);
          }
        }
      } catch {}
      localStorage.removeItem(key);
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
    this.activeNotesVideoId = videoId;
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
    } else if (videoId === 'F9-yqoS7b8w') {
      // Default demo notes for CS50x Memory lecture
      const demoNotes: Note[] = [
        {
          id: 'demo-1',
          videoId: 'F9-yqoS7b8w',
          courseId: 'cs50x-2024',
          uid: this.uid,
          text: 'Stack = local variables, automatically reclaimed. Heap = dynamic allocation via malloc, must free manually or memory leak.',
          timestamp: 724, // 12:04
          createdAt: Date.now() - 3600000 * 24,
        },
        {
          id: 'demo-2',
          videoId: 'F9-yqoS7b8w',
          courseId: 'cs50x-2024',
          uid: this.uid,
          text: 'Segmentation fault occurs when accessing unauthorized memory addresses. NULL pointer dereference is the classic cause.',
          timestamp: 1491, // 24:51
          createdAt: Date.now() - 3600000 * 12,
        },
        {
          id: 'demo-3',
          videoId: 'F9-yqoS7b8w',
          courseId: 'cs50x-2024',
          uid: this.uid,
          text: 'int *p = &x means p stores the memory address of x. *p dereferences the pointer to access the value at that address.',
          timestamp: 2208, // 36:48
          createdAt: Date.now() - 3600000 * 2,
        },
      ];
      this.notes.set(demoNotes);
      this.saveNotesToStorage(videoId, demoNotes);
    } else {
      this.notes.set([]);
    }

    // Try listening to Firestore
    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const notesCol = this.fs.collection(this.db, 'users', this.uid, 'notes');
        const q = this.fs.query(notesCol, this.fs.where('videoId', '==', videoId));
        let hasSeenRemoteNotes = false;
        this.notesUnsubscribe = this.fs.onSnapshot(
          q,
          (snapshot) => {
            if (!snapshot.empty) {
              hasSeenRemoteNotes = true;
              const fetched: Note[] = [];
              snapshot.forEach((d) => fetched.push(d.data() as Note));
              fetched.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
              this.notes.set(fetched);
              this.saveNotesToStorage(videoId, fetched);
            } else if (!snapshot.metadata?.fromCache && (hasSeenRemoteNotes || videoId !== 'F9-yqoS7b8w')) {
              this.notes.set([]);
              this.saveNotesToStorage(videoId, []);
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
    this.activeTasksVideoId = videoId;
    if (this.tasksUnsubscribe) {
      this.tasksUnsubscribe();
      this.tasksUnsubscribe = null;
    }

    const storageKey = `watchdesk_tasks_${this.uid}_${videoId}`;
    const stored = localStorage.getItem(storageKey);
    if (stored) {
      try {
        this.tasks.set(JSON.parse(stored));
      } catch {
        this.tasks.set([]);
      }
    } else if (videoId === 'F9-yqoS7b8w') {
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
    this.saveUserCoursesToStorage(
      this.uid,
      updated.filter((c) => !FirestoreService.DEFAULT_COURSE_IDS.has(c.id))
    );

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const courseRef = this.fs.doc(this.db, 'users', this.uid, 'courses', course.id);
        await this.fs.setDoc(courseRef, course, { merge: true });
      } catch (e) {
        console.warn('Failed to save user course to Firestore:', e);
      }
    }
  }

  private saveUserCoursesToStorage(uid: string, list: Course[]) {
    localStorage.setItem(`watchdesk_courses_${uid}`, JSON.stringify(list));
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

    const nextCourses = this.communityCourses().filter((c) => c.id !== courseId);
    this.communityCourses.set(nextCourses);
    this.saveUserCoursesToStorage(
      this.uid,
      nextCourses.filter((c) => !FirestoreService.DEFAULT_COURSE_IDS.has(c.id))
    );
    await this.removeCourseProgress(courseId);

    if (this.bookmarks().includes(courseId)) {
      await this.bookmarkCourse(courseId);
    }

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const userCourseRef = this.fs.doc(this.db, 'users', this.uid, 'courses', courseId);
        await this.fs.deleteDoc(userCourseRef);
      } catch (e) {
        console.warn('Failed to delete user course from Firestore:', e);
      }

      if (target?.createdBy === this.uid) {
        try {
          const legacyCourseRef = this.fs.doc(this.db, 'courses', courseId);
          await this.fs.deleteDoc(legacyCourseRef);
        } catch (e) {
          console.warn('Failed to delete legacy course from Firestore:', e);
        }
      }
    }
  }

  private clearLastSessionIfMatches(courseId: string) {
    for (const key of [`watchdesk_last_session_${this.uid}`, 'watchdesk_last_session']) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed?.courseId === courseId) {
          localStorage.removeItem(key);
        }
      } catch {}
    }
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

  private getDefaultCourses(): Course[] {
    return [
      {
        id: 'cs50x-2024',
        title: 'CS50x — Introduction to Computer Science',
        description: 'Harvard University course on computer science concepts, C, Python, SQL, data structures, algorithms, and web development.',
        thumbnailUrl: 'https://i.ytimg.com/vi/3LPJfIKxwWc/hqdefault.jpg',
        playlistId: 'PLhQjrBD2T381WAHyx1pq-sBfykqMBI7V4',
        createdBy: 'cs50-harvard',
        isCommunity: true,
        createdAt: Date.now() - 10000000,
        lessons: [
          { id: '1', videoId: '3LPJfIKxwWc', title: 'Lecture 0 — Scratch & Computational Thinking', duration: '2:04:55', order: 0, completed: false },
          { id: '2', videoId: 'cwtpLIWylAw', title: 'Lecture 1 — C & Compilation', duration: '2:27:41', order: 1, completed: false },
          { id: '3', videoId: '4vU4aEFmTSo', title: 'Lecture 2 — Arrays & Memory Layout', duration: '2:12:04', order: 2, completed: false },
          { id: '4', videoId: 'jZzyERW7h1A', title: 'Lecture 3 — Algorithms & Big O', duration: '2:02:12', order: 3, completed: false },
          { id: '5', videoId: 'F9-yqoS7b8w', title: 'Lecture 4 — Memory & Pointers', duration: '2:17:23', order: 4, completed: false },
          { id: '6', videoId: '0euvEdPwQnQ', title: 'Lecture 5 — Data Structures', duration: '2:02:49', order: 5, completed: false },
          { id: '7', videoId: 'EHi0RDZ31VA', title: 'Lecture 6 — Python Scripting', duration: '2:09:03', order: 6, completed: false },
          { id: '8', videoId: '1RCMYG8RUSE', title: 'Lecture 7 — SQL & Schemas', duration: '2:14:05', order: 7, completed: false },
        ],
      },
      {
        id: 'angular-21-mastery',
        title: 'Angular Tutorial for Beginners',
        description: 'Master Angular fundamentals: components, templates, interpolation, data binding, services, and routing.',
        thumbnailUrl: 'https://i.ytimg.com/vi/0eWrpsCLMJQ/hqdefault.jpg',
        playlistId: 'PLC3y8-rFHvwhBRAgFinJR8KHIrCdTkZcZ',
        createdBy: 'community-dev',
        isCommunity: true,
        createdAt: Date.now() - 8000000,
        lessons: [
          { id: 'a1', videoId: '0eWrpsCLMJQ', title: 'Angular Tutorial - 1 - Introduction', duration: '6:16', order: 0, completed: false },
          { id: 'a2', videoId: 'FVPGJHinItI', title: 'Angular Tutorial - 2 - Getting Started', duration: '4:15', order: 1, completed: false },
          { id: 'a3', videoId: 'mDoHtD1hI3I', title: 'Angular Tutorial - 3 - Hello World App', duration: '7:53', order: 2, completed: false },
          { id: 'a4', videoId: '16rQyEQtpyQ', title: 'Angular Tutorial - 4 - Components', duration: '13:22', order: 3, completed: false },
        ],
      },
      {
        id: 'ts-advanced-patterns',
        title: 'TypeScript Foundations & Strict Types',
        description: 'Learn TypeScript setup, compilation, basic types, objects, arrays, and type-safe architectures.',
        thumbnailUrl: 'https://i.ytimg.com/vi/2pZmKW9-I_k/hqdefault.jpg',
        playlistId: 'PL4cUxeGkcC9gUgr39Q_yD6v-bSyMwKPUI',
        createdBy: 'community-dev',
        isCommunity: true,
        createdAt: Date.now() - 5000000,
        lessons: [
          { id: 't1', videoId: '2pZmKW9-I_k', title: 'TypeScript Tutorial #1 - Introduction & Setup', duration: '6:46', order: 0, completed: false },
          { id: 't2', videoId: 'iTZ1-85I77c', title: 'TypeScript Tutorial #2 - Compiling TypeScript', duration: '10:31', order: 1, completed: false },
          { id: 't3', videoId: '0DzDqtcxnz0', title: 'TypeScript Tutorial #3 - Type Basics', duration: '7:35', order: 2, completed: false },
          { id: 't4', videoId: '157NopQ-chU', title: 'TypeScript Tutorial #4 - Objects & Arrays', duration: '7:36', order: 3, completed: false },
        ],
      },
    ];
  }
}

export { FirestoreService as Firestore };
