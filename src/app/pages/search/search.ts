import { Component, DestroyRef, OnInit, signal, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { YoutubeApi, SearchResultItem } from '../../services/youtube-api';
import { FirestoreService } from '../../services/firestore';
import { AuthService } from '../../services/auth';
import { Course } from '../../models/course';
import { Lesson } from '../../models/lesson';

@Component({
  selector: 'app-search',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './search.html',
  styleUrl: './search.scss',
})
export class Search implements OnInit {
  readonly ytApi = inject(YoutubeApi);
  readonly firestore = inject(FirestoreService);
  readonly auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  query = '';
  results = signal<SearchResultItem[]>([]);
  isLoading = signal<boolean>(false);
  hasSearched = signal<boolean>(false);
  filterType = signal<'all' | 'video' | 'playlist'>('all');
  savedCourseIds = signal<string[]>([]);
  readonly suggestedTopics = [
    'Computer Science',
    'System Design',
    'Angular & TypeScript',
    'Machine Learning',
    'Data Structures',
    'Web Development',
  ];
  private searchDebounce: any;
  private lastSearchedQuery = '';

  readonly playlistCount = computed(() => this.results().filter((r) => r.type === 'playlist').length);
  readonly videoCount = computed(() => this.results().filter((r) => r.type === 'video').length);

  readonly filteredResults = computed(() => {
    const f = this.filterType();
    if (f === 'all') return this.results();
    return this.results().filter((r) => r.type === f);
  });

  ngOnInit() {
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const q = (params['q'] || '').trim();
      this.query = q;

      if (!q) {
        this.lastSearchedQuery = '';
        this.results.set([]);
        this.hasSearched.set(false);
        return;
      }

      if (q !== this.lastSearchedQuery) {
        this.runSearch(q);
      }
    });
  }

  onQueryInput() {
    clearTimeout(this.searchDebounce);
    this.searchDebounce = setTimeout(() => this.executeSearch(false), 400);
  }

  selectTopic(topic: string) {
    this.query = topic;
    this.executeSearch(true);
  }

  clearQuery() {
    clearTimeout(this.searchDebounce);
    this.query = '';
    this.lastSearchedQuery = '';
    this.results.set([]);
    this.hasSearched.set(false);
    this.syncQueryParam('');
  }

  async executeSearch(force = true) {
    const q = this.query.trim();
    if (!q) {
      this.lastSearchedQuery = '';
      this.results.set([]);
      this.hasSearched.set(false);
      this.syncQueryParam('');
      return;
    }

    if (!force && q === this.lastSearchedQuery) {
      return;
    }

    this.syncQueryParam(q);
    await this.runSearch(q);
  }

  private syncQueryParam(q: string) {
    const currentQ = (this.route.snapshot.queryParams['q'] || '').trim();
    if (currentQ === q) return;

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { q: q || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private async runSearch(q: string) {
    this.lastSearchedQuery = q;
    this.isLoading.set(true);
    this.hasSearched.set(true);
    try {
      const items = await this.ytApi.searchYouTube(q);
      this.results.set(items);
    } catch (e) {
      console.warn('Search failed:', e);
    } finally {
      this.isLoading.set(false);
    }
  }

  openResult(item: SearchResultItem) {
    if (item.type === 'playlist') {
      this.router.navigate(['/player'], { queryParams: { list: item.id } });
    } else {
      this.router.navigate(['/player'], { queryParams: { v: item.id } });
    }
  }

  async saveAsCourse(item: SearchResultItem, event: Event) {
    event.stopPropagation();
    const courseId = 'course_' + item.id;

    let lessons: Lesson[] = [];
    if (item.type === 'playlist') {
      try {
        lessons = await this.ytApi.getPlaylistItems(item.id);
      } catch (e) {
        console.warn('Failed to load playlist items when saving course:', e);
      }
    }

    if (!lessons.length) {
      lessons = [
        {
          id: '1',
          videoId: item.type === 'video' ? item.id : '',
          title: item.title,
          duration: 'Video',
          order: 0,
          completed: false,
        },
      ];
    }

    const newCourse: Course = {
      id: courseId,
      title: item.title,
      description: item.description || 'Saved from YouTube Search.',
      thumbnailUrl: item.thumbnailUrl,
      playlistId: item.type === 'playlist' ? item.id : '',
      lessons,
      createdBy: this.auth.currentUser()?.uid || 'guest',
      isCommunity: false,
      createdAt: Date.now(),
    };

    await this.firestore.saveCommunityCourse(newCourse);
    this.firestore.recordCourseStarted?.(newCourse);
    await this.firestore.bookmarkCourse(courseId);

    this.savedCourseIds.update((ids) => [...ids, item.id]);
  }

  isSaved(item: SearchResultItem): boolean {
    const courseId = 'course_' + item.id;
    const altPlaylistId = 'playlist_' + item.id;
    const altVideoId = 'video_' + item.id;
    return (
      this.savedCourseIds().includes(item.id) ||
      this.firestore
        .communityCourses()
        .some(
          (c) =>
            c.id === courseId ||
            c.id === altPlaylistId ||
            c.id === altVideoId ||
            (item.type === 'playlist' && c.playlistId === item.id)
        )
    );
  }

  getUserInitials(): string {
    return this.auth.getUserInitials();
  }

  logout() {
    this.auth.logout();
  }
}
