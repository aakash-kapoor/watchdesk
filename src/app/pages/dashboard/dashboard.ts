import { Component, computed, signal, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { Course } from '../../models/course';
import { classifyStudyInput } from '../../utils/youtube-url';

@Component({
  selector: 'app-dashboard',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  readonly firestore = inject(FirestoreService);
  readonly auth = inject(AuthService);
  private router = inject(Router);

  urlInput = '';
  readonly suggestedTopics = [
    'Computer Science',
    'Linear Algebra',
    'System Design',
    'Angular & TypeScript',
    'Machine Learning',
  ];

  readonly bookmarks = this.firestore.getBookmarks();
  readonly communityCourses = this.firestore.getCommunityCourses();

  // In-progress courses: courses the user has opened/started studying
  readonly inProgressCourses = computed(() => {
    const map = this.firestore.progressMap();
    return this.communityCourses().filter((c) => !!map[c.id]);
  });

  // Bookmarked courses
  readonly bookmarkedList = computed(() => {
    const bookmarkIds = this.bookmarks();
    return this.communityCourses().filter((c) => bookmarkIds.includes(c.id));
  });

  constructor() {}

  getUserInitials(): string {
    return this.auth.getUserInitials();
  }

  getCourseProgress(courseId: string): number {
    return this.firestore.getProgress(courseId).progressPercent;
  }

  quickStart() {
    const classified = classifyStudyInput(this.urlInput);
    if (classified.kind === 'youtube') {
      if (classified.ids.playlistId) {
        this.router.navigate(['/player'], {
          queryParams: { list: classified.ids.playlistId, v: classified.ids.videoId || undefined },
        });
      } else if (classified.ids.videoId) {
        this.router.navigate(['/player'], { queryParams: { v: classified.ids.videoId } });
      }
    } else if (classified.kind === 'search') {
      this.router.navigate(['/search'], { queryParams: { q: classified.query } });
    }
  }

  toggleBookmark(event: Event, courseId: string) {
    event.stopPropagation();
    this.firestore.bookmarkCourse(courseId);
  }

  removeFromContinueLearning(event: Event, courseId: string) {
    event.stopPropagation();
    this.firestore.removeCourseProgress(courseId);
  }

  isBookmarked(courseId: string): boolean {
    return this.bookmarks().includes(courseId);
  }

  resumeCourse(course: Course) {
    const prog = this.firestore.getProgress(course.id);
    const firstUnfinished = course.lessons.find(
      (l) => !prog.completedLessons.includes(l.id)
    ) || course.lessons[0];
    const videoId = firstUnfinished?.videoId;
    this.router.navigate(['/player'], {
      queryParams: {
        list: course.playlistId || undefined,
        v: videoId || undefined,
      },
    });
  }

  exploreTopic(topic: string) {
    this.router.navigate(['/search'], { queryParams: { q: topic } });
  }

  logout() {
    this.auth.logout();
  }
}
