import { Component, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';
import { classifyStudyInput, extractYouTubeIds } from '../../utils/youtube-url';

@Component({
  selector: 'app-landing',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './landing.html',
  styleUrl: './landing.scss',
})
export class Landing {
  urlInput = '';
  errorMessage = signal<string>('');
  isSubmitting = signal<boolean>(false);
  copiedShortcut = signal<boolean>(false);
  faqOpenIndex = signal<number | null>(null);
  previewTab = signal<'transcript' | 'summary' | 'tasks'>('transcript');
  mobileMenuOpen = signal<boolean>(false);

  readonly searchTopics = [
    'Computer Science',
    'System Design',
    'Angular & TypeScript',
    'Machine Learning',
    'Data Structures & Algorithms',
    'Web Development',
  ];

  readonly faqs = [
    {
      q: 'Can I use full YouTube playlists as structured courses?',
      a: 'Yes! Simply paste any YouTube playlist link. WatchDesk parses all the videos in the playlist, organizes them into a Coursera-style lesson curriculum with completion checkboxes, and automatically saves your progress as you work through the modules.',
    },
    {
      q: 'How does the watchdesk-ng.web.app/ URL shortcut work?',
      a: 'Whenever you find an educational lecture on YouTube, simply click your browser address bar and type watchdesk-ng.web.app/ right in front of youtube.com (for example, watchdesk-ng.web.app/https://youtube.com/watch?v=...). It immediately opens the video inside your clean workspace with zero extensions required.',
    },
    {
      q: 'Do I need an account to use WatchDesk?',
      a: 'No! WatchDesk has a frictionless Guest Mode that saves your notes, tasks, and progress directly in your browser storage. If you choose to sign in with Google, your notes and course library automatically sync to the cloud across all your devices.',
    },
    {
      q: 'Is WatchDesk free to use?',
      a: 'Yes, WatchDesk is 100% free to use. There are no paywalls, tracking ads, or subscription tiers.',
    },
  ];

  constructor(
    public auth: AuthService,
    private router: Router
  ) {}

  copyShortcutUrl() {
    navigator.clipboard.writeText('watchdesk-ng.web.app/');
    this.copiedShortcut.set(true);
    setTimeout(() => this.copiedShortcut.set(false), 2000);
  }

  async searchTopic(topic: string) {
    if (!this.auth.isLoggedIn()) {
      await this.auth.loginAnonymously({ navigate: false });
    }
    this.router.navigate(['/search'], { queryParams: { q: topic } });
  }

  async openProtectedRoute(path: string, event?: Event) {
    if (!this.auth.isLoggedIn()) {
      event?.preventDefault();
      await this.auth.loginAnonymously({ navigate: false });
      this.router.navigate([path]);
    }
  }

  toggleFaq(index: number) {
    this.faqOpenIndex.update((cur) => (cur === index ? null : index));
  }

  toggleMobileMenu() {
    this.mobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu() {
    this.mobileMenuOpen.set(false);
  }

  extractYouTubeIds(input: string): { videoId?: string; playlistId?: string } | null {
    return extractYouTubeIds(input);
  }

  async handleStartLearning() {
    const classified = classifyStudyInput(this.urlInput);

    if (classified.kind === 'empty') {
      this.errorMessage.set('Enter a topic to search or paste a YouTube video or playlist URL.');
      return;
    }

    if (classified.kind === 'invalid-url') {
      this.errorMessage.set('That link does not look like a YouTube URL. Paste a YouTube link or type a topic to search.');
      return;
    }

    this.errorMessage.set('');
    this.isSubmitting.set(true);

    try {
      // Ensure user session exists (guest if not logged in)
      if (!this.auth.isLoggedIn()) {
        await this.auth.loginAnonymously({ navigate: false });
      }

      if (classified.kind === 'search') {
        this.router.navigate(['/search'], { queryParams: { q: classified.query } });
        return;
      }

      if (classified.ids.playlistId) {
        this.router.navigate(['/player'], {
          queryParams: { list: classified.ids.playlistId, v: classified.ids.videoId },
        });
      } else if (classified.ids.videoId) {
        this.router.navigate(['/player'], { queryParams: { v: classified.ids.videoId } });
      }
    } catch (e) {
      console.error('Navigation error:', e);
      this.errorMessage.set('An error occurred. Please try again.');
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async handleTryWithoutAccount() {
    this.isSubmitting.set(true);
    try {
      await this.auth.loginAnonymously();
    } catch (e) {
      console.error('Guest login failed:', e);
    } finally {
      this.isSubmitting.set(false);
    }
  }

  async handleSignInWithGoogle() {
    try {
      await this.auth.loginWithGoogle();
    } catch (e) {
      console.error('Google sign in failed:', e);
    }
  }

  async loadSampleCourse(videoId: string, playlistId?: string) {
    if (!this.auth.isLoggedIn()) {
      await this.auth.loginAnonymously({ navigate: false });
    }
    if (playlistId) {
      this.router.navigate(['/player'], { queryParams: { list: playlistId, v: videoId } });
    } else {
      this.router.navigate(['/player'], { queryParams: { v: videoId } });
    }
  }
}
