import { Component, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth';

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
      q: 'How does the watchdesk.app/ URL shortcut work?',
      a: 'Whenever you find an educational lecture on YouTube, simply click your browser address bar and type watchdesk.app/ right in front of youtube.com (for example, watchdesk.app/https://youtube.com/watch?v=...). It immediately opens the video inside your clean workspace with zero extensions required.',
    },
    {
      q: 'Do I need an account to use WatchDesk?',
      a: 'No! WatchDesk has a frictionless Guest Mode that saves your notes, tasks, and progress directly in your browser storage. If you choose to sign in with Google, your notes and course library automatically sync to the cloud across all your devices.',
    },
    {
      q: 'Is WatchDesk free to use?',
      a: 'Yes, WatchDesk is 100% free and open-source. There are no paywalls, tracking ads, or subscription tiers.',
    },
  ];

  constructor(
    public auth: AuthService,
    private router: Router
  ) {}

  copyShortcutUrl() {
    navigator.clipboard.writeText('watchdesk.app/');
    this.copiedShortcut.set(true);
    setTimeout(() => this.copiedShortcut.set(false), 2000);
  }

  searchTopic(topic: string) {
    this.router.navigate(['/search'], { queryParams: { q: topic } });
  }

  toggleFaq(index: number) {
    this.faqOpenIndex.update((cur) => (cur === index ? null : index));
  }

  extractYouTubeIds(input: string): { videoId?: string; playlistId?: string } | null {
    let clean = input.trim();
    if (!clean) return null;

    // Handle "watchdesk.app/" prefix trick
    clean = clean.replace(/^https?:\/\/(www\.)?watchdesk\.app\//i, '');

    // Check for playlist ID
    const playlistMatch = clean.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
    const playlistId = playlistMatch ? playlistMatch[1] : (clean.startsWith('PL') ? clean : undefined);

    // Check for video ID
    const regExp = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
    const videoMatch = clean.match(regExp);
    const videoId = videoMatch ? videoMatch[1] : (clean.length === 11 && !clean.includes(' ') ? clean : undefined);

    if (playlistId) return { playlistId, videoId };
    if (videoId) return { videoId };

    return null;
  }

  async handleStartLearning() {
    const input = this.urlInput.trim();
    if (!input) {
      this.errorMessage.set('Please paste a valid YouTube video or playlist URL.');
      return;
    }

    const ids = this.extractYouTubeIds(input);
    if (!ids) {
      this.errorMessage.set('Could not find a valid YouTube video or playlist ID. Try pasting a full YouTube link.');
      return;
    }

    this.errorMessage.set('');
    this.isSubmitting.set(true);

    try {
      // Ensure user session exists (guest if not logged in)
      if (!this.auth.isLoggedIn()) {
        await this.auth.loginAnonymously();
      }

      if (ids.playlistId) {
        this.router.navigate(['/player'], { queryParams: { list: ids.playlistId, v: ids.videoId } });
      } else if (ids.videoId) {
        this.router.navigate(['/player'], { queryParams: { v: ids.videoId } });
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
      this.router.navigate(['/dashboard']);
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

  loadSampleCourse(videoId: string, playlistId?: string) {
    if (!this.auth.isLoggedIn()) {
      this.auth.loginAnonymously().then(() => {
        if (playlistId) {
          this.router.navigate(['/player'], { queryParams: { list: playlistId, v: videoId } });
        } else {
          this.router.navigate(['/player'], { queryParams: { v: videoId } });
        }
      });
    } else {
      if (playlistId) {
        this.router.navigate(['/player'], { queryParams: { list: playlistId, v: videoId } });
      } else {
        this.router.navigate(['/player'], { queryParams: { v: videoId } });
      }
    }
  }
}
