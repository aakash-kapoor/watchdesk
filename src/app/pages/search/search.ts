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

  query = 'computer science';
  results = signal<SearchResultItem[]>([]);
  isLoading = signal<boolean>(false);
  filterType = signal<'all' | 'video' | 'playlist'>('all');
  savedCourseIds = signal<string[]>([]);
  private searchDebounce: any;

  readonly filteredResults = computed(() => {
    const f = this.filterType();
    if (f === 'all') return this.results();
    return this.results().filter((r) => r.type === f);
  });

  ngOnInit() {
    this.route.queryParams.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const q = (params['q'] || '').trim();
      this.query = q || 'computer science';
      this.executeSearch();
    });
  }

  onQueryInput() {
    clearTimeout(this.searchDebounce);
    this.searchDebounce = setTimeout(() => this.executeSearch(), 400);
  }

  async executeSearch() {
    const q = this.query.trim();
    if (!q) return;

    this.isLoading.set(true);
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
      isCommunity: true,
      createdAt: Date.now(),
    };

    await this.firestore.saveCommunityCourse(newCourse);
    await this.firestore.bookmarkCourse(courseId);

    this.savedCourseIds.update((ids) => [...ids, item.id]);
  }

  isSaved(item: SearchResultItem): boolean {
    return this.savedCourseIds().includes(item.id);
  }

  getUserInitials(): string {
    return this.auth.getUserInitials();
  }
}
