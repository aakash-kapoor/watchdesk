import { Component, computed, signal, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';
import { Course } from '../../models/course';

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
    const input = this.urlInput.trim();
    if (!input) return;

    // Check playlist
    const plMatch = input.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
    const vMatch = input.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);

    if (plMatch) {
      this.router.navigate(['/player'], { queryParams: { list: plMatch[1], v: vMatch ? vMatch[1] : undefined } });
    } else if (vMatch) {
      this.router.navigate(['/player'], { queryParams: { v: vMatch[1] } });
    } else if (input.length === 11) {
      this.router.navigate(['/player'], { queryParams: { v: input } });
    }
  }

  toggleBookmark(event: Event, courseId: string) {
    event.stopPropagation();
    this.firestore.bookmarkCourse(courseId);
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

  logout() {
    this.auth.logout();
  }
}
