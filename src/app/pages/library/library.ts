import { Component, computed, signal, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FirestoreService } from '../../services/firestore';
import { AuthService } from '../../services/auth';
import { Course } from '../../models/course';

@Component({
  selector: 'app-library',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './library.html',
  styleUrl: './library.scss',
})
export class Library {
  readonly firestore = inject(FirestoreService);
  readonly auth = inject(AuthService);
  private router = inject(Router);

  readonly activeFilter = signal<'all' | 'in-progress' | 'completed'>('all');
  readonly searchQuery = signal<string>('');

  readonly bookmarks = this.firestore.getBookmarks();
  readonly allCourses = this.firestore.getCommunityCourses();

  readonly filteredCourses = computed(() => {
    const filter = this.activeFilter();
    const query = this.searchQuery().toLowerCase().trim();

    return this.allCourses().filter((c) => {
      const prog = this.firestore.getProgress(c.id);
      const currentProg = prog.progressPercent;

      const hasStarted = !!this.firestore.progressMap()[c.id];
      if (filter === 'in-progress' && (!hasStarted || currentProg >= 100)) return false;
      if (filter === 'completed' && currentProg < 100) return false;

      // Search query condition
      if (query && !c.title.toLowerCase().includes(query) && !c.description.toLowerCase().includes(query)) {
        return false;
      }

      return true;
    });
  });

  getCourseProgress(courseId: string): number {
    return this.firestore.getProgress(courseId).progressPercent;
  }

  isBookmarked(courseId: string): boolean {
    return this.bookmarks().includes(courseId);
  }

  toggleBookmark(event: Event, courseId: string) {
    event.stopPropagation();
    this.firestore.bookmarkCourse(courseId);
  }

  canDeleteCourse(course: Course): boolean {
    return this.firestore.canDeleteCourse(course);
  }

  isStarted(courseId: string): boolean {
    return !!this.firestore.progressMap()[courseId];
  }

  removeCourse(event: Event, course: Course) {
    event.stopPropagation();
    this.firestore.deleteCourse(course.id);
  }

  resetCourseProgress(event: Event, courseId: string) {
    event.stopPropagation();
    this.firestore.removeCourseProgress(courseId);
  }

  openCourse(course: Course) {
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

  getUserInitials(): string {
    return this.auth.getUserInitials();
  }

  logout() {
    this.auth.logout();
  }
}

