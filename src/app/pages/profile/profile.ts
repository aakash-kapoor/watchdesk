import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { FirestoreService } from '../../services/firestore';

@Component({
  selector: 'app-profile',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile implements OnInit {
  readonly auth = inject(AuthService);
  readonly firestore = inject(FirestoreService);

  displayName = '';
  defaultPlaybackRate = 1;
  defaultAutoAdvance = true;

  readonly savedProfile = signal<boolean>(false);
  readonly savedPrefs = signal<boolean>(false);
  readonly profileError = signal<string>('');

  readonly isGuest = computed(() => !!this.auth.currentUser()?.isAnonymous);

  readonly auditedCoursesCount = computed(() => this.firestore.communityCourses().length);

  readonly completedLessonsCount = computed(() => {
    const map = this.firestore.progressMap();
    let total = 0;
    for (const prog of Object.values(map)) {
      total += prog.completedLessons.length;
    }
    return total;
  });

  readonly bookmarkedCount = computed(() => this.firestore.getBookmarks()().length);

  readonly savedNotesCount = computed(() => {
    this.firestore.notes();
    return this.firestore.getTotalSavedNotesCount?.() ?? this.firestore.notes().length;
  });

  constructor() {
    effect(() => {
      const user = this.auth.currentUser();
      this.displayName = user?.displayName || 'Guest Learner';
    });

    effect(() => {
      const prefs = this.firestore.preferences?.();
      if (prefs) {
        this.defaultPlaybackRate = prefs.defaultPlaybackRate;
        this.defaultAutoAdvance = prefs.defaultAutoAdvance;
      }
    });
  }

  ngOnInit() {
    if (!this.displayName) {
      this.displayName = this.auth.currentUser()?.displayName || 'Guest Learner';
    }
  }

  getUserInitials(): string {
    return this.auth.getUserInitials();
  }

  async saveDisplayName() {
    const clean = this.displayName.trim();
    if (!clean) {
      this.profileError.set('Display name cannot be empty.');
      return;
    }
    this.profileError.set('');
    try {
      await this.auth.updateUserDisplayName(clean);
      this.savedProfile.set(true);
      setTimeout(() => this.savedProfile.set(false), 2000);
    } catch (e) {
      this.profileError.set(this.auth.getAuthErrorMessage?.(e) || 'Could not update profile name.');
    }
  }

  async savePreferences() {
    await this.firestore.savePreferences({
      defaultPlaybackRate: Number(this.defaultPlaybackRate) || 1,
      defaultAutoAdvance: this.defaultAutoAdvance,
    });
    this.savedPrefs.set(true);
    setTimeout(() => this.savedPrefs.set(false), 2000);
  }

  async upgradeWithGoogle() {
    await this.auth.loginWithGoogle({ navigate: false });
  }

  logout() {
    this.auth.logout();
  }
}
