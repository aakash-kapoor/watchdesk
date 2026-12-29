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

export interface UserPreferences {
  defaultPlaybackRate: number;
  defaultAutoAdvance: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class FirestoreService {
  private fs = inject(FIRESTORE_API);
  private db = this.fs.getFirestore();
  private notesUnsubscribe: (() => void) | null = null;
  private tasksUnsubscribe: (() => void) | null = null;
  private activeNotesVideoId: string | null = null;
  private activeTasksVideoId: string | null = null;
  private loadedUid: string | null = null;

  // Signals for state
  readonly isSyncing = signal<boolean>(false);
  readonly notes = signal<Note[]>([]);
  readonly tasks = signal<Task[]>([]);
  readonly bookmarks = signal<string[]>([]);
  readonly communityCourses = signal<Course[]>([]);
  readonly progressMap = signal<Record<string, CourseProgress>>({});
  readonly resumeMap = signal<Record<string, number>>({});
  readonly preferences = signal<UserPreferences>({
    defaultPlaybackRate: 1,
    defaultAutoAdvance: true,
  });

  constructor(private auth: AuthService) {
    effect(() => {
      const user = this.auth.currentUser();
      const nextUid = user?.uid || 'guest';
      untracked(() => {
        if (this.loadedUid === nextUid) {
          return;
        }
        this.loadedUid = nextUid;
        this.loadUserState(user);
      });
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

    // Load cached user courses (isolated per uid)
    const cachedCourses = localStorage.getItem(`watchdesk_courses_${uid}`);
    if (cachedCourses) {
      try {
        const parsed = JSON.parse(cachedCourses) as Course[];
        this.communityCourses.set(Array.isArray(parsed) ? parsed : []);
      } catch {
        this.communityCourses.set([]);
      }
    } else {
      this.communityCourses.set([]);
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

    // Load cached preferences
    const cachedPrefs = localStorage.getItem(`watchdesk_prefs_${uid}`);
    if (cachedPrefs) {
      try {
        const parsed = JSON.parse(cachedPrefs) as Partial<UserPreferences>;
        this.preferences.set({
          defaultPlaybackRate: typeof parsed.defaultPlaybackRate === 'number' ? parsed.defaultPlaybackRate : 1,
          defaultAutoAdvance: typeof parsed.defaultAutoAdvance === 'boolean' ? parsed.defaultAutoAdvance : true,
        });
      } catch {
        this.preferences.set({ defaultPlaybackRate: 1, defaultAutoAdvance: true });
      }
    } else {
      this.preferences.set({ defaultPlaybackRate: 1, defaultAutoAdvance: true });
    }

    if (this.canSyncUser(user)) {
      this.syncUserDataFromFirestore(uid, !user?.isAnonymous);
    }
  }

  private async syncUserDataFromFirestore(uid: string, allowGuestMigration = false) {
    this.isSyncing.set(true);
    try {
    try {
      const userDocRef = this.fs.doc(this.db, 'users', uid);
      const snap = await this.fs.getDoc(userDocRef);
      if (snap.exists()) {
        const data = snap.data();
        if (Array.isArray(data['bookmarks'])) {
          this.bookmarks.set(data['bookmarks']);
          localStorage.setItem(`watchdesk_bookmarks_${uid}`, JSON.stringify(data['bookmarks']));
        }
        if (data['preferences'] && typeof data['preferences'] === 'object') {
          const prefs = data['preferences'] as Partial<UserPreferences>;
          const normalized: UserPreferences = {
            defaultPlaybackRate: typeof prefs.defaultPlaybackRate === 'number' ? prefs.defaultPlaybackRate : 1,
            defaultAutoAdvance: typeof prefs.defaultAutoAdvance === 'boolean' ? prefs.defaultAutoAdvance : true,
          };
          this.preferences.set(normalized);
          localStorage.setItem(`watchdesk_prefs_${uid}`, JSON.stringify(normalized));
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
        this.communityCourses.set(remoteUserCourses);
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
    } finally {
      if (this.uid === uid) {
        this.isSyncing.set(false);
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

    // 6. Migrate user playback preferences
    const guestPrefsRaw = localStorage.getItem(`watchdesk_prefs_${guestUid}`);
    if (guestPrefsRaw) {
      try {
        const guestPrefs = JSON.parse(guestPrefsRaw) as Partial<UserPreferences>;
        if (!localStorage.getItem(`watchdesk_prefs_${targetUid}`)) {
          await this.savePreferences({
            defaultPlaybackRate:
              typeof guestPrefs.defaultPlaybackRate === 'number'
                ? guestPrefs.defaultPlaybackRate
                : 1,
            defaultAutoAdvance:
              typeof guestPrefs.defaultAutoAdvance === 'boolean'
                ? guestPrefs.defaultAutoAdvance
                : true,
          });
        }
      } catch {}
      localStorage.removeItem(`watchdesk_prefs_${guestUid}`);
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
      } catch {
        this.notes.set([]);
      }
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
            } else if (!snapshot.metadata?.fromCache && hasSeenRemoteNotes) {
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

  // --- COMMUNITY / AUDITED COURSES ---
  canDeleteCourse(course: Course): boolean {
    return course.createdBy === this.uid || course.createdBy === 'user' || !course.isCommunity;
  }

  async saveCommunityCourse(course: Course) {
    const updated = [course, ...this.communityCourses().filter((c) => c.id !== course.id)];
    this.communityCourses.set(updated);
    this.saveUserCoursesToStorage(this.uid, updated);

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
    this.saveUserCoursesToStorage(this.uid, nextCourses);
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
      const initialProg = { completedLessons: [], progressPercent: 0 };
      const updated = {
        ...current,
        [course.id]: initialProg,
      };
      this.progressMap.set(updated);
      localStorage.setItem(`watchdesk_progress_${this.uid}`, JSON.stringify(updated));

      if (this.canSyncUser(this.auth.currentUser())) {
        const progressRef = this.fs.doc(this.db, 'users', this.uid, 'progress', course.id);
        this.fs.setDoc(progressRef, { ...initialProg, updatedAt: Date.now() }, { merge: true }).catch((e) => {
          console.warn('Failed to sync audited course progress to Firestore:', e);
        });
      }
    }
  }

  async savePreferences(prefs: UserPreferences) {
    this.preferences.set(prefs);
    localStorage.setItem(`watchdesk_prefs_${this.uid}`, JSON.stringify(prefs));

    if (this.canSyncUser(this.auth.currentUser())) {
      try {
        const userDocRef = this.fs.doc(this.db, 'users', this.uid);
        await this.fs.setDoc(userDocRef, { preferences: prefs }, { merge: true });
      } catch (e) {
        console.warn('Failed to save preferences to Firestore:', e);
      }
    }
  }

  getTotalSavedNotesCount(): number {
    const prefix = `watchdesk_notes_${this.uid}_`;
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      try {
        const parsed = JSON.parse(localStorage.getItem(k) || '[]');
        if (Array.isArray(parsed)) total += parsed.length;
      } catch {}
    }
    return Math.max(total, this.notes().length);
  }

  getCommunityCourses() {
    return this.communityCourses;
  }
}

export { FirestoreService as Firestore };
