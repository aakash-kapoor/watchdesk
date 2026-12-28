import {
  Component,
  OnInit,
  OnDestroy,
  AfterViewInit,
  signal,
  computed,
  inject,
  ElementRef,
  ViewChild,
  HostListener
} from '@angular/core';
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

  // Signals
  readonly isSingleVideoMode = signal<boolean>(false);
  readonly currentVideoId = signal<string>('F9-yqoS7b8w');
  readonly currentPlaylistId = signal<string>('');
  readonly courseId = signal<string>('cs50x-2024');
  readonly courseTitle = signal<string>('CS50x — Introduction to Computer Science');
  readonly currentVideoTitle = signal<string>('Lecture 4 — Memory');
  readonly currentVideoDescription = signal<string>('');
  
  readonly lessons = signal<Lesson[]>([]);
  readonly activeLessonId = signal<string>('5');
  readonly centerTab = signal<'overview' | 'summary'>('overview');
  readonly rightToolTab = signal<'notes' | 'transcript' | 'tasks'>('notes');
  readonly isRightSidebarCollapsed = signal<boolean>(false);
  searchQuery = '';
  readonly transcriptLines = signal<TranscriptLine[]>([]);
  readonly transcriptSearchQuery = signal<string>('');
  newNoteText = '';
  readonly showSpeedMenu = signal<boolean>(false);
  readonly mobileTab = signal<'lessons' | 'player' | 'notes'>('player');

  readonly filteredTranscriptLines = computed(() => {
    const q = this.transcriptSearchQuery().toLowerCase().trim();
    const lines = this.transcriptLines();
    if (!q) return lines;
    return lines.filter((l) => l.text.toLowerCase().includes(q));
  });

  // Study tasks per video/session
  readonly tasks = signal<Task[]>([]);
  newTaskText = '';

  private isPlayerReady = false;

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

  @HostListener('window:keydown', ['$event'])
  handleGlobalShortcuts(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    const tagName = target?.tagName?.toLowerCase();
    if (tagName === 'input' || tagName === 'textarea' || target?.isContentEditable) {
      return;
    }

    if (event.code === 'Space' || event.key.toLowerCase() === 'k') {
      event.preventDefault();
      this.togglePlay();
    } else if (event.key.toLowerCase() === 'j') {
      event.preventDefault();
      this.skip(-10);
    } else if (event.key.toLowerCase() === 'l') {
      event.preventDefault();
      this.skip(10);
    }
  }

  ngOnInit() {
    this.route.queryParams.subscribe(async (params) => {
      const v = params['v'];
      const list = params['list'];

      if (list) {
        this.isSingleVideoMode.set(false);
        this.currentPlaylistId.set(list);
        await this.loadPlaylist(list);
      } else if (v) {
        // Single video mode
        this.isSingleVideoMode.set(true);
        this.currentPlaylistId.set('');
        this.courseId.set('video_' + v);
        this.courseTitle.set('Single Video Session');
        this.lessons.set([]);
      } else {
        // Check for previously saved active session
        const lastSession = localStorage.getItem('watchdesk_last_session');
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
    this.initIframePlayer();
  }

  ngOnDestroy() {
    this.player.destroy();
  }

  private async initIframePlayer() {
    const videoId = this.currentVideoId();
    try {
      await this.player.initPlayer('yt-player-target', videoId, true);
      this.isPlayerReady = true;
      this.transcriptLines.set(this.ytApi.getTranscript(videoId));
      this.firestore.getNotes(videoId);
      this.loadTasks(videoId);
    } catch (e) {
      console.warn('Iframe player init error:', e);
    }
  }

  private async loadPlaylist(playlistId: string) {
    this.courseId.set('playlist_' + playlistId);

    // Fetch playlist title dynamically from worker
    try {
      const plDetails = await this.ytApi.getPlaylistDetails(playlistId);
      if (plDetails) {
        this.courseTitle.set(plDetails.title);
      }
    } catch (e) {
      console.warn('Failed to load playlist details:', e);
    }

    try {
      const items = await this.ytApi.getPlaylistItems(playlistId);
      if (items.length > 0) {
        // Restore progress
        const prog = this.firestore.getProgress(this.courseId());
        const mapped = items.map((l) => ({
          ...l,
          completed: prog.completedLessons.includes(l.id),
        }));
        this.lessons.set(mapped);
      } else {
        const cached = this.firestore.getCommunityCourses()().find(c => c.playlistId === playlistId);
        if (cached && cached.lessons.length > 0) {
          this.courseTitle.set(cached.title);
          this.lessons.set(cached.lessons);
        } else {
          this.lessons.set([]);
        }
      }
    } catch (e) {
      console.warn('Failed to load playlist items:', e);
      const cached = this.firestore.getCommunityCourses()().find(c => c.playlistId === playlistId);
      if (cached && cached.lessons.length > 0) {
        this.courseTitle.set(cached.title);
        this.lessons.set(cached.lessons);
      } else {
        this.lessons.set([]);
      }
    }
    this.saveCurrentSession();
  }

  private async loadVideo(videoId: string) {
    this.currentVideoId.set(videoId);
    this.transcriptLines.set(this.ytApi.getTranscript(videoId));
    this.firestore.getNotes(videoId);
    this.loadTasks(videoId);

    // Find in existing lessons or fetch fresh video details
    const match = this.lessons().find((l) => l.videoId === videoId);
    if (match) {
      this.activeLessonId.set(match.id);
      this.currentVideoTitle.set(match.title);
    }

    try {
      const details = await this.ytApi.getVideoDetails(videoId);
      this.currentVideoDescription.set(details.description || '');
      if (!match) {
        this.currentVideoTitle.set(details.title);
      }
      if (this.isSingleVideoMode()) {
        this.courseTitle.set(details.title);
      }
    } catch (e) {
      console.warn('Could not fetch video details:', e);
    }

    // Cue or load in player if already initialized
    if (this.isPlayerReady) {
      this.player.loadVideo(videoId, true);
    }

    this.saveCurrentSession();
  }

  private loadTasks(videoId: string) {
    const stored = localStorage.getItem(`watchdesk_tasks_${videoId}`);
    if (stored) {
      try {
        this.tasks.set(JSON.parse(stored));
        return;
      } catch {}
    }

    // Seed tasks for the featured demo CS50x Memory lecture
    if (videoId === '2w-bZacYy1k') {
      this.tasks.set([
        { id: '1', text: 'Watch Lecture 4 on Pointers & Memory', completed: true },
        { id: '2', text: 'Implement swap function using pointer references', completed: false },
        { id: '3', text: 'Complete Problem Set 4: Filter and Recover', completed: false },
      ]);
    } else {
      this.tasks.set([]);
    }
  }

  toggleTask(task: Task) {
    const next = !task.completed;
    this.tasks.update((list) =>
      list.map((t) => (t.id === task.id ? { ...t, completed: next } : t))
    );
    this.saveTasksToStorage();
  }

  addTask() {
    const text = this.newTaskText.trim();
    if (!text) return;
    const newTask: Task = {
      id: 'task_' + Date.now(),
      text,
      completed: false,
    };
    this.tasks.update((list) => [...list, newTask]);
    this.newTaskText = '';
    this.saveTasksToStorage();
  }

  deleteTask(taskId: string, event: Event) {
    event.stopPropagation();
    this.tasks.update((list) => list.filter((t) => t.id !== taskId));
    this.saveTasksToStorage();
  }

  private saveTasksToStorage() {
    localStorage.setItem(
      `watchdesk_tasks_${this.currentVideoId()}`,
      JSON.stringify(this.tasks())
    );
  }

  private saveCurrentSession() {
    localStorage.setItem(
      'watchdesk_last_session',
      JSON.stringify({
        list: this.currentPlaylistId() || undefined,
        v: this.currentVideoId(),
        courseId: this.courseId(),
        updatedAt: Date.now(),
      })
    );

    // Register active course in user's library and progress map
    if (this.lessons().length > 0) {
      const course: Course = {
        id: this.courseId(),
        title: this.courseTitle(),
        description: this.currentVideoDescription() || 'Imported Course',
        thumbnailUrl: `https://i.ytimg.com/vi/${this.lessons()[0]?.videoId || this.currentVideoId()}/hqdefault.jpg`,
        playlistId: this.currentPlaylistId() || undefined,
        createdBy: 'user',
        isCommunity: false,
        createdAt: Date.now(),
        lessons: this.lessons(),
      };
      this.firestore.recordCourseStarted(course);
    } else if (this.isSingleVideoMode()) {
      const singleCourse: Course = {
        id: this.courseId(),
        title: this.courseTitle(),
        description: this.currentVideoDescription() || 'Single Video Study Session',
        thumbnailUrl: `https://i.ytimg.com/vi/${this.currentVideoId()}/hqdefault.jpg`,
        createdBy: 'user',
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
      this.firestore.recordCourseStarted(singleCourse);
    }
  }

  // --- Controls ---
  togglePlay() {
    this.player.togglePlay();
  }

  skip(seconds: number) {
    this.player.skip(seconds);
  }

  setSpeed(rate: number) {
    this.player.setSpeed(rate);
    this.showSpeedMenu.set(false);
  }

  seekTo(seconds: number) {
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

  toggleLessonCompletion(lesson: Lesson, event: Event) {
    event.stopPropagation();
    const nextState = !lesson.completed;
    lesson.completed = nextState;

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
    await this.firestore.deleteNote(noteId, this.currentVideoId());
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

  getUserInitials(): string {
    return this.auth.getUserInitials();
  }

  toggleRightSidebar() {
    this.isRightSidebarCollapsed.update((v) => !v);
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
