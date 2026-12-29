import {
  Component,
  DestroyRef,
  OnInit,
  OnDestroy,
  AfterViewInit,
  effect,
  signal,
  computed,
  inject,
  untracked,
  ElementRef,
  ViewChild,
  HostListener
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { YoutubePlayer } from '../../services/youtube-player';
import { YoutubeApi } from '../../services/youtube-api';
import { FirestoreService } from '../../services/firestore';
import { AuthService } from '../../services/auth';
import { Lesson } from '../../models/lesson';
import { Note } from '../../models/note';
import { TranscriptLine } from '../../models/transcript';
import { Task } from '../../models/task';
import { Course } from '../../models/course';
import { VideoChapter, extractSummaryPoints, parseChaptersFromDescription } from '../../utils/video-chapters';
import { buildNotesMarkdown } from '../../utils/notes-markdown';

@Component({
  selector: 'app-player',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './player.html',
  styleUrl: './player.scss',
})
export class Player implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('scrubberEl') scrubberEl?: ElementRef<HTMLDivElement>;

  readonly player = inject(YoutubePlayer);
  readonly ytApi = inject(YoutubeApi);
  readonly firestore = inject(FirestoreService);
  readonly auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  // Signals
  readonly isSingleVideoMode = signal<boolean>(false);
  readonly currentVideoId = signal<string>('');
  readonly currentPlaylistId = signal<string>('');
  readonly courseId = signal<string>('');
  readonly courseTitle = signal<string>('Loading course...');
  readonly courseChannelTitle = signal<string>('');
  readonly courseThumbnailUrl = signal<string>('');
  readonly singleVideoDuration = signal<string>('');
  readonly currentVideoTitle = signal<string>('Loading video...');
  readonly currentVideoDescription = signal<string>('');
  readonly isLoadingVideoDetails = signal<boolean>(false);
  
  readonly lessons = signal<Lesson[]>([]);
  readonly activeLessonId = signal<string>('');
  readonly centerTab = signal<'overview' | 'summary'>('overview');
  readonly rightToolTab = signal<'notes' | 'transcript' | 'tasks'>('notes');
  readonly isRightSidebarCollapsed = signal<boolean>(false);
  searchQuery = '';
  readonly transcriptLines = signal<TranscriptLine[]>([]);
  readonly transcriptSearchQuery = signal<string>('');
  readonly isLoadingTranscript = signal<boolean>(false);
  newNoteText = '';
  readonly editingNoteId = signal<string | null>(null);
  editingNoteText = '';
  readonly copiedMarkdown = signal<boolean>(false);
  readonly resumedFromSeconds = signal<number>(0);
  readonly autoAdvance = signal<boolean>(true);
  readonly showSpeedMenu = signal<boolean>(false);
  readonly mobileTab = signal<'lessons' | 'player' | 'notes'>('player');

  readonly activeLessonIndex = computed(() =>
    this.lessons().findIndex((l) => l.id === this.activeLessonId())
  );

  readonly hasPreviousLesson = computed(() => this.activeLessonIndex() > 0);

  readonly hasNextLesson = computed(() => {
    const idx = this.activeLessonIndex();
    return idx >= 0 && idx < this.lessons().length - 1;
  });

  readonly activeLesson = computed(() => {
    const idx = this.activeLessonIndex();
    return idx >= 0 ? this.lessons()[idx] : null;
  });

  readonly chapters = computed<VideoChapter[]>(() =>
    parseChaptersFromDescription(this.currentVideoDescription())
  );

  readonly summaryPoints = computed<string[]>(() =>
    extractSummaryPoints(this.currentVideoDescription())
  );

  readonly activeChapterIndex = computed(() => {
    const cur = this.currentTime();
    const list = this.chapters();
    let idx = -1;
    for (let i = 0; i < list.length; i++) {
      if (cur >= list[i].timestamp) idx = i;
    }
    return idx;
  });

  readonly filteredTranscriptLines = computed(() => {
    const q = this.transcriptSearchQuery().toLowerCase().trim();
    const lines = this.transcriptLines();
    if (!q) return lines;
    return lines.filter((l) => l.text.toLowerCase().includes(q));
  });

  readonly auditPreviewThumbnail = computed(() => {
    if (this.courseThumbnailUrl()) return this.courseThumbnailUrl();
    const firstVid = this.lessons()[0]?.videoId || this.currentVideoId();
    return firstVid ? `https://i.ytimg.com/vi/${firstVid}/hqdefault.jpg` : '';
  });

  readonly totalDurationLabel = computed(() => {
    const durations = this.isSingleVideoMode()
      ? [this.singleVideoDuration()]
      : this.lessons().map((l) => l.duration);
    let totalSeconds = 0;
    for (const d of durations) {
      totalSeconds += this.parseDurationToSeconds(d);
    }
    if (totalSeconds < 60) return '';
    const totalMinutes = Math.round(totalSeconds / 60);
    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    if (hrs > 0 && mins > 0) return `About ${hrs} hr${hrs > 1 ? 's' : ''} ${mins} min to complete`;
    if (hrs > 0) return `About ${hrs} hr${hrs > 1 ? 's' : ''} to complete`;
    return `About ${mins} min to complete`;
  });

  // Study tasks per video/session (synced via FirestoreService)
  readonly tasks = this.firestore.tasks;
  newTaskText = '';

  private isPlayerReady = false;
  private isViewReady = false;
  private hasStartedPlayerInit = false;
  private pendingInitialVideoId: string | null = null;
  private lastSavedResumeTime = 0;
  private lastLoadedVideoId = '';
  private lastEndedVideoId = '';

  constructor() {
    effect(() => {
      const time = this.currentTime();
      const dur = this.duration();
      const state = this.player.playerState();
      const vid = this.currentVideoId();
      untracked(() => this.handlePlaybackProgress(vid, time, dur, state));
    });
  }

  // Computed state
  readonly currentTime = this.player.currentTime;
  readonly duration = this.player.duration;
  readonly isPlaying = this.player.isPlaying;
  readonly playbackRate = this.player.playbackRate;

  // Notes signal from firestore
  readonly notes = this.firestore.notes;

  // Progress computation
  readonly completedLessonsCount = computed(() => {
    return this.lessons().filter((l) => l.completed).length;
  });

  readonly progressPercent = computed(() => {
    const list = this.lessons();
    if (!list.length) return 0;
    return Math.round((this.completedLessonsCount() / list.length) * 100);
  });

  readonly scrubberPercent = computed(() => {
    const dur = this.duration();
    if (!dur || dur <= 0) return 0;
    return Math.min(100, Math.max(0, (this.currentTime() / dur) * 100));
  });

  readonly isCourseBookmarked = computed(() => {
    return this.firestore.bookmarks().includes(this.courseId());
  });

  readonly isAudited = computed(() => {
    const id = this.courseId();
    if (!id) return false;
    const progress = this.firestore.progressMap?.() || {};
    return !!progress[id] || this.firestore.communityCourses().some((c) => c.id === id);
  });

  @HostListener('window:beforeunload')
  handleBeforeUnload() {
    if (this.isPlayerReady) {
      this.persistActiveResumeTime();
    }
  }

  @HostListener('window:keydown', ['$event'])
  handleGlobalShortcuts(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    const tagName = target?.tagName?.toLowerCase();
    if (tagName === 'input' || tagName === 'textarea' || target?.isContentEditable) {
      return;
    }

    if (event.key === 'Escape' && !this.isAudited()) {
      event.preventDefault();
      this.cancelAuditGate();
      return;
    }

    if (event.code === 'Space' || event.key.toLowerCase() === 'k') {
      if (!this.isAudited()) return;
      event.preventDefault();
      this.togglePlay();
    } else if (event.key.toLowerCase() === 'j') {
      if (!this.isAudited()) return;
      event.preventDefault();
      this.skip(-10);
    } else if (event.key.toLowerCase() === 'l') {
      if (!this.isAudited()) return;
      event.preventDefault();
      this.skip(10);
    }
  }

  ngOnInit() {
    const prefs = this.firestore.preferences?.();
    if (prefs) {
      this.autoAdvance.set(prefs.defaultAutoAdvance);
    }

    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(async (params) => {
      const v = params['v'];
      const list = params['list'];

      if (list) {
        this.isSingleVideoMode.set(false);
        if (list !== this.currentPlaylistId() || this.lessons().length === 0) {
          this.currentPlaylistId.set(list);
          await this.loadPlaylist(list);
        }
      } else if (v) {
        // Single video mode
        this.isSingleVideoMode.set(true);
        this.currentPlaylistId.set('');
        const existingSingle = this.firestore
          .communityCourses()
          .find((c) => c.id === 'course_' + v || c.id === 'video_' + v);
        this.courseId.set(existingSingle?.id || 'video_' + v);
        this.courseTitle.set(existingSingle?.title || 'Single Video Session');
        this.lessons.set([]);
      } else {
        // Check for previously saved active session for the current user
        const lastSession = localStorage.getItem(this.getLastSessionStorageKey());
        if (lastSession) {
          try {
            const parsed = JSON.parse(lastSession);
            if (parsed.list || parsed.v) {
              this.router.navigate(['/player'], {
                queryParams: { list: parsed.list || undefined, v: parsed.v || undefined },
                replaceUrl: true,
              });
              return;
            }
          } catch {}
        }
        // No query params and no previous session: redirect to dashboard
        this.router.navigate(['/dashboard'], { replaceUrl: true });
        return;
      }

      if (v) {
        await this.loadVideo(v);
      } else if (this.lessons().length > 0) {
        const first = this.lessons()[0];
        await this.loadVideo(first.videoId);
      }
    });
  }

  ngAfterViewInit() {
    this.isViewReady = true;
    if (this.pendingInitialVideoId && !this.hasStartedPlayerInit && this.isAudited()) {
      const vid = this.pendingInitialVideoId;
      this.pendingInitialVideoId = null;
      this.initIframePlayer(vid);
    }
  }

  ngOnDestroy() {
    if (this.isPlayerReady) {
      this.persistActiveResumeTime();
    }
    this.player.destroy();
  }

  private async initIframePlayer(videoId: string) {
    this.hasStartedPlayerInit = true;
    const startSeconds = this.getSavedResumeTime(videoId);
    this.resumedFromSeconds.set(startSeconds);
    this.lastSavedResumeTime = startSeconds;
    this.lastLoadedVideoId = videoId;

    try {
      await this.player.initPlayer('yt-player-target', videoId, true, startSeconds);
      this.isPlayerReady = true;
      const defaultRate = this.firestore.preferences?.()?.defaultPlaybackRate;
      if (defaultRate && defaultRate !== 1) {
        this.player.setSpeed(defaultRate);
      }
    } catch (e) {
      console.warn('Iframe player init error:', e);
    }
  }

  private async loadPlaylist(playlistId: string) {
    const existing = this.firestore
      .communityCourses()
      .find(
        (c) =>
          c.playlistId === playlistId ||
          c.id === 'course_' + playlistId ||
          c.id === 'playlist_' + playlistId
      );
    this.courseId.set(existing?.id || 'playlist_' + playlistId);
    if (existing?.title) {
      this.courseTitle.set(existing.title);
    }

    // Fetch playlist title dynamically from worker
    try {
      const plDetails = await this.ytApi.getPlaylistDetails(playlistId);
      if (plDetails) {
        this.courseTitle.set(plDetails.title);
        if (plDetails.channelTitle) this.courseChannelTitle.set(plDetails.channelTitle);
        if (plDetails.thumbnailUrl) this.courseThumbnailUrl.set(plDetails.thumbnailUrl);
      }
    } catch (e) {
      console.warn('Failed to load playlist details:', e);
    }

    const prog = this.firestore.getProgress(this.courseId());

    try {
      const items = await this.ytApi.getPlaylistItems(playlistId);
      if (items.length > 0) {
        this.lessons.set(
          items.map((l) => ({
            ...l,
            completed: prog.completedLessons.includes(l.id),
          }))
        );
      } else {
        const cached = this.firestore.getCommunityCourses()().find(c => c.playlistId === playlistId);
        if (cached && cached.lessons.length > 0) {
          this.courseTitle.set(cached.title);
          this.lessons.set(
            cached.lessons.map((l) => ({
              ...l,
              completed: prog.completedLessons.includes(l.id),
            }))
          );
        } else {
          this.lessons.set([]);
        }
      }
    } catch (e) {
      console.warn('Failed to load playlist items:', e);
      const cached = this.firestore.getCommunityCourses()().find(c => c.playlistId === playlistId);
      if (cached && cached.lessons.length > 0) {
        this.courseTitle.set(cached.title);
        this.lessons.set(
          cached.lessons.map((l) => ({
            ...l,
            completed: prog.completedLessons.includes(l.id),
          }))
        );
      } else {
        this.lessons.set([]);
      }
    }
  }

  private async loadVideo(videoId: string) {
    if (this.isPlayerReady && this.lastLoadedVideoId && this.lastLoadedVideoId !== videoId) {
      this.persistActiveResumeTime();
    }

    this.lastLoadedVideoId = videoId;
    this.lastEndedVideoId = '';
    this.currentVideoId.set(videoId);
    this.currentVideoDescription.set('');
    this.editingNoteId.set(null);
    this.transcriptLines.set([]);
    this.transcriptSearchQuery.set('');
    this.loadTranscriptForVideo(videoId);
    this.firestore.getNotes(videoId);
    this.firestore.getTasks(videoId);

    const startSeconds = this.getSavedResumeTime(videoId);
    this.resumedFromSeconds.set(startSeconds);
    this.lastSavedResumeTime = startSeconds;

    if (this.isAudited()) {
      if (!this.hasStartedPlayerInit) {
        if (this.isViewReady) {
          this.initIframePlayer(videoId);
        } else {
          this.pendingInitialVideoId = videoId;
        }
      } else if (this.isPlayerReady) {
        this.player.loadVideo(videoId, true, startSeconds);
      }
    } else {
      this.pendingInitialVideoId = videoId;
    }

    // Find in existing lessons or fetch fresh video details
    const match = this.lessons().find((l) => l.videoId === videoId);
    if (match) {
      this.activeLessonId.set(match.id);
      this.currentVideoTitle.set(match.title);
    } else {
      this.currentVideoTitle.set('Loading video...');
    }

    this.isLoadingVideoDetails.set(true);
    try {
      const details = await this.ytApi.getVideoDetails(videoId);
      if (this.currentVideoId() !== videoId) return;

      this.currentVideoDescription.set(details.description || '');
      if (!match) {
        this.currentVideoTitle.set(details.title);
      }
      if (!this.courseChannelTitle() && details.channelTitle) {
        this.courseChannelTitle.set(details.channelTitle);
      }
      if (this.isSingleVideoMode()) {
        this.courseTitle.set(details.title);
        if (details.thumbnailUrl) this.courseThumbnailUrl.set(details.thumbnailUrl);
        if (details.duration) this.singleVideoDuration.set(details.duration);
      }
    } catch (e) {
      console.warn('Could not fetch video details:', e);
    } finally {
      if (this.currentVideoId() === videoId) {
        this.isLoadingVideoDetails.set(false);
      }
    }

    this.saveCurrentSession();
  }

  private async loadTranscriptForVideo(videoId: string) {
    this.isLoadingTranscript.set(true);
    try {
      const lines = await this.ytApi.getTranscript(videoId);
      if (this.currentVideoId() !== videoId) return;
      this.transcriptLines.set(lines);
    } catch (e) {
      console.warn('Could not fetch transcript:', e);
    } finally {
      if (this.currentVideoId() === videoId) {
        this.isLoadingTranscript.set(false);
      }
    }
  }

  restartFromBeginning() {
    this.seekTo(0);
    this.saveResumeTime(this.currentVideoId(), 0);
    this.resumedFromSeconds.set(0);
    this.lastSavedResumeTime = 0;
  }

  private handlePlaybackProgress(videoId: string, time: number, duration: number, state: number) {
    if (!videoId || !this.isPlayerReady) return;

    if (state === 0) {
      if (this.lastSavedResumeTime !== 0) {
        this.saveResumeTime(videoId, 0);
        this.lastSavedResumeTime = 0;
      }
      if (this.lastEndedVideoId !== videoId) {
        this.lastEndedVideoId = videoId;
        if (this.autoAdvance() && !this.isSingleVideoMode()) {
          this.completeAndNextLesson();
        }
      }
      return;
    }

    if (duration > 15 && time >= duration - 10) {
      if (this.lastSavedResumeTime !== 0) {
        this.saveResumeTime(videoId, 0);
        this.lastSavedResumeTime = 0;
      }
      return;
    }

    if (time >= 5 && Math.abs(time - this.lastSavedResumeTime) >= 5) {
      this.saveResumeTime(videoId, time);
      this.lastSavedResumeTime = time;
    }
  }

  private persistActiveResumeTime() {
    const vid = this.currentVideoId();
    const time = Math.floor(this.currentTime());
    const dur = this.duration();
    if (!vid) return;

    if (dur > 15 && time >= dur - 10) {
      this.saveResumeTime(vid, 0);
    } else if (time >= 5) {
      this.saveResumeTime(vid, time);
    }
  }

  private getLastSessionStorageKey(): string {
    return `watchdesk_last_session_${this.auth.currentUser()?.uid || 'guest'}`;
  }

  private getSavedResumeTime(videoId: string): number {
    return this.firestore.getResumeTime(videoId);
  }

  private saveResumeTime(videoId: string, seconds: number) {
    this.firestore.saveResumeTime(videoId, seconds);
  }

  toggleTask(task: Task) {
    const updated = this.tasks().map((t) =>
      t.id === task.id ? { ...t, completed: !t.completed } : t
    );
    this.firestore.saveTasks(this.currentVideoId(), updated);
  }

  addTask() {
    const text = this.newTaskText.trim();
    if (!text) return;
    if (!this.isAudited()) {
      this.auditCourse();
    }
    const newTask: Task = {
      id: 'task_' + Date.now(),
      text,
      completed: false,
    };
    const updated = [...this.tasks(), newTask];
    this.newTaskText = '';
    this.firestore.saveTasks(this.currentVideoId(), updated);
  }

  deleteTask(taskId: string, event: Event) {
    event.stopPropagation();
    const updated = this.tasks().filter((t) => t.id !== taskId);
    this.firestore.saveTasks(this.currentVideoId(), updated);
  }

  private saveCurrentSession() {
    localStorage.setItem(
      this.getLastSessionStorageKey(),
      JSON.stringify({
        list: this.currentPlaylistId() || undefined,
        v: this.currentVideoId(),
        courseId: this.courseId(),
        updatedAt: Date.now(),
      })
    );
  }

  private buildCourseSnapshot(): Course | null {
    const ownerUid = this.auth.currentUser()?.uid || 'guest';
    const id = this.courseId();
    if (!id) return null;

    if (this.lessons().length > 0) {
      return {
        id,
        title: this.courseTitle(),
        description: this.currentVideoDescription() || 'YouTube Playlist Course',
        thumbnailUrl: `https://i.ytimg.com/vi/${this.lessons()[0]?.videoId || this.currentVideoId()}/hqdefault.jpg`,
        playlistId: this.currentPlaylistId() || undefined,
        createdBy: ownerUid,
        isCommunity: false,
        createdAt: Date.now(),
        lessons: this.lessons(),
      };
    }

    if (this.currentVideoId()) {
      return {
        id,
        title: this.courseTitle() || this.currentVideoTitle(),
        description: this.currentVideoDescription() || 'Single Video Study Session',
        thumbnailUrl: `https://i.ytimg.com/vi/${this.currentVideoId()}/hqdefault.jpg`,
        createdBy: ownerUid,
        isCommunity: false,
        createdAt: Date.now(),
        lessons: [
          {
            id: this.currentVideoId(),
            videoId: this.currentVideoId(),
            title: this.currentVideoTitle() || this.courseTitle(),
            duration: 'Lesson',
            order: 0,
            completed: false,
          },
        ],
      };
    }

    return null;
  }

  auditCourse() {
    const snapshot = this.buildCourseSnapshot();
    if (!snapshot) return;
    this.firestore.recordCourseStarted(snapshot);

    const videoId = this.currentVideoId();
    if (videoId) {
      if (!this.hasStartedPlayerInit) {
        if (this.isViewReady) {
          this.initIframePlayer(videoId);
        } else {
          this.pendingInitialVideoId = videoId;
        }
      } else if (this.isPlayerReady) {
        this.player.loadVideo(videoId, true, this.getSavedResumeTime(videoId));
      }
    }
  }

  cancelAuditGate() {
    if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) {
      window.history.back();
    } else {
      this.router.navigate(['/dashboard']);
    }
  }

  async dropCourse() {
    const id = this.courseId();
    if (!id) return;
    await this.firestore.deleteCourse(id);
    this.lessons.update((list) => list.map((l) => ({ ...l, completed: false })));
    this.player.destroy();
    this.isPlayerReady = false;
    this.hasStartedPlayerInit = false;
    this.pendingInitialVideoId = this.currentVideoId() || null;
  }

  // --- Controls ---
  togglePlay() {
    if (!this.isAudited()) return;
    this.player.togglePlay();
  }

  skip(seconds: number) {
    if (!this.isAudited()) return;
    this.player.skip(seconds);
  }

  setSpeed(rate: number) {
    this.player.setSpeed(rate);
    this.showSpeedMenu.set(false);
  }

  seekTo(seconds: number) {
    if (!this.isAudited()) return;
    this.player.seekTo(seconds);
  }

  onScrubberClick(event: MouseEvent) {
    if (!this.scrubberEl) return;
    const rect = this.scrubberEl.nativeElement.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const targetSeconds = ratio * this.duration();
    this.seekTo(targetSeconds);
  }

  // --- Lesson Switch & Completion ---
  selectLesson(lesson: Lesson) {
    this.activeLessonId.set(lesson.id);
    this.currentVideoTitle.set(lesson.title);
    this.loadVideo(lesson.videoId);
    this.mobileTab.set('player');
  }

  goToPreviousLesson() {
    const idx = this.activeLessonIndex();
    if (idx > 0) {
      this.selectLesson(this.lessons()[idx - 1]);
    }
  }

  goToNextLesson() {
    const idx = this.activeLessonIndex();
    if (idx >= 0 && idx < this.lessons().length - 1) {
      this.selectLesson(this.lessons()[idx + 1]);
    }
  }

  completeAndNextLesson() {
    if (!this.isAudited()) {
      this.auditCourse();
    }
    const current = this.activeLesson();
    if (current && !current.completed) {
      this.lessons.update((list) =>
        list.map((l) => (l.id === current.id ? { ...l, completed: true } : l))
      );
      this.firestore.saveProgress(this.courseId(), current.id, true, this.lessons().length);
    }
    this.goToNextLesson();
  }

  toggleAutoAdvance() {
    this.autoAdvance.update((v) => !v);
  }

  logout() {
    this.auth.logout();
  }

  toggleLessonCompletion(lesson: Lesson, event: Event) {
    event.stopPropagation();
    if (!this.isAudited()) {
      this.auditCourse();
    }
    const nextState = !lesson.completed;

    this.lessons.update((list) =>
      list.map((l) => (l.id === lesson.id ? { ...l, completed: nextState } : l))
    );

    this.firestore.saveProgress(this.courseId(), lesson.id, nextState, this.lessons().length);
  }

  // --- Transcript ---
  isLineActive(line: TranscriptLine): boolean {
    const cur = this.currentTime();
    return cur >= line.start && cur < line.start + line.dur;
  }

  // --- Notes ---
  async addNote() {
    const text = this.newNoteText.trim();
    if (!text) return;

    if (!this.isAudited()) {
      this.auditCourse();
    }

    await this.firestore.saveNote({
      videoId: this.currentVideoId(),
      courseId: this.courseId(),
      text,
      timestamp: this.currentTime(),
    });

    this.newNoteText = '';
  }

  async deleteNote(noteId: string, event: Event) {
    event.stopPropagation();
    if (this.editingNoteId() === noteId) {
      this.cancelEditNote();
    }
    await this.firestore.deleteNote(noteId, this.currentVideoId());
  }

  startEditNote(note: Note, event: Event) {
    event.stopPropagation();
    this.editingNoteId.set(note.id);
    this.editingNoteText = note.text;
  }

  cancelEditNote() {
    this.editingNoteId.set(null);
    this.editingNoteText = '';
  }

  async saveEditedNote(note: Note) {
    const text = this.editingNoteText.trim();
    if (!text) return;

    await this.firestore.saveNote({
      ...note,
      text,
    });
    this.cancelEditNote();
  }

  getNotesMarkdown(): string {
    return buildNotesMarkdown({
      videoId: this.currentVideoId(),
      videoTitle: this.currentVideoTitle(),
      courseTitle: this.courseTitle(),
      notes: this.notes(),
    });
  }

  async copyNotesMarkdown() {
    if (!this.notes().length) return;
    await navigator.clipboard.writeText(this.getNotesMarkdown());
    this.copiedMarkdown.set(true);
    setTimeout(() => this.copiedMarkdown.set(false), 2000);
  }

  downloadNotesMarkdown() {
    if (!this.notes().length) return;
    const md = this.getNotesMarkdown();
    const slug = (this.currentVideoTitle() || 'watchdesk-notes')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'watchdesk'}-notes.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  toggleBookmark() {
    this.firestore.bookmarkCourse(this.courseId());
  }

  // --- Time Formatter ---
  formatTime(totalSeconds: number): string {
    if (isNaN(totalSeconds) || totalSeconds < 0) return '0:00';
    const s = Math.floor(totalSeconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;

    if (hrs > 0) {
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  private parseDurationToSeconds(label?: string): number {
    if (!label) return 0;
    const parts = label.trim().split(':').map((p) => Number(p));
    if (parts.some((n) => isNaN(n) || n < 0)) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return 0;
  }

  getUserInitials(): string {
    return this.auth.getUserInitials();
  }

  toggleRightSidebar() {
    this.isRightSidebarCollapsed.update((v) => !v);
  }

  selectRightTool(tab: 'notes' | 'transcript' | 'tasks') {
    this.rightToolTab.set(tab);
    this.isRightSidebarCollapsed.set(false);
  }

  onSearchSubmit() {
    const q = this.searchQuery.trim();
    if (q) {
      this.router.navigate(['/search'], { queryParams: { q } });
    } else {
      this.router.navigate(['/search']);
    }
  }
}
