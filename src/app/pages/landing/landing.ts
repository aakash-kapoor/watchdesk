import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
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
export class Landing implements OnInit, AfterViewInit, OnDestroy {
  private elRef = inject(ElementRef<HTMLElement>);

  urlInput = '';
  errorMessage = signal<string>('');
  isSubmitting = signal<boolean>(false);
  copiedShortcut = signal<boolean>(false);
  faqOpenIndex = signal<number | null>(null);
  previewTab = signal<'transcript' | 'summary' | 'tasks'>('transcript');
  mobileMenuOpen = signal<boolean>(false);

  private readonly placeholderHints = [
    'Search a topic (e.g. linear algebra) or paste a YouTube URL...',
    'Paste a YouTube playlist URL to audit a full course...',
    'Try searching: Generative AI, System Design, CS50x...',
    'Prepend watchdesk-ng.web.app/ to any YouTube link...',
  ];
  readonly heroPlaceholder = signal<string>(this.placeholderHints[0]);
  private placeholderIndex = 0;
  private placeholderTimer: ReturnType<typeof setInterval> | null = null;
  private revealObserver: IntersectionObserver | null = null;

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

  ngOnInit() {
    if (typeof window !== 'undefined' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      this.placeholderTimer = setInterval(() => {
        if (!this.urlInput.trim()) {
          this.placeholderIndex = (this.placeholderIndex + 1) % this.placeholderHints.length;
          this.heroPlaceholder.set(this.placeholderHints[this.placeholderIndex]);
        }
      }, 3400);
    }
  }

  ngAfterViewInit() {
    if (
      typeof window === 'undefined' ||
      typeof IntersectionObserver === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const targets = Array.from(
      this.elRef.nativeElement.querySelectorAll('.reveal-on-scroll')
    ) as HTMLElement[];

    this.revealObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.remove('reveal-pending');
            entry.target.classList.add('revealed');
            this.revealObserver?.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -30px 0px', threshold: 0.05 }
    );

    for (const el of targets) {
      const rect = el.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.92) {
        el.classList.add('reveal-pending');
        this.revealObserver.observe(el);
      }
    }
  }

  ngOnDestroy() {
    if (this.placeholderTimer) {
      clearInterval(this.placeholderTimer);
      this.placeholderTimer = null;
    }
    this.revealObserver?.disconnect();
    this.revealObserver = null;
  }

  onCardMouseMove(event: MouseEvent) {
    const card = event.currentTarget as HTMLElement | null;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    card.style.setProperty('--my', `${event.clientY - rect.top}px`);
  }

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
