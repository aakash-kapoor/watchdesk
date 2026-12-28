import { Injectable, signal, computed } from '@angular/core';

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

@Injectable({
  providedIn: 'root',
})
export class YoutubePlayer {
  private player: any = null;
  private pollInterval: any = null;
  private isApiLoaded = false;
  private apiReadyPromise: Promise<void>;

  readonly currentTime = signal<number>(0);
  readonly playerState = signal<number>(-1); // -1: unstarted, 0: ended, 1: playing, 2: paused, 3: buffering, 5: cued
  readonly duration = signal<number>(0);
  readonly currentVideoId = signal<string>('');
  readonly playbackRate = signal<number>(1);

  readonly isPlaying = computed(() => this.playerState() === 1);

  constructor() {
    this.apiReadyPromise = new Promise<void>((resolve) => {
      if (typeof window !== 'undefined' && window.YT && window.YT.Player) {
        this.isApiLoaded = true;
        resolve();
      } else if (typeof window !== 'undefined') {
        const prevCallback = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => {
          if (prevCallback) prevCallback();
          this.isApiLoaded = true;
          resolve();
        };
      }
    });
  }

  async initPlayer(
    elementId: string | HTMLElement,
    videoId: string,
    autoPlay = false,
    startSeconds = 0
  ): Promise<void> {
    await this.apiReadyPromise;

    return new Promise((resolve) => {
      this.currentVideoId.set(videoId);

      if (this.player && typeof this.player.destroy === 'function') {
        try {
          this.player.destroy();
        } catch (e) {
          console.warn('Error destroying existing player:', e);
        }
        this.player = null;
      }

      const start = startSeconds > 0 ? Math.floor(startSeconds) : undefined;

      this.player = new window.YT.Player(elementId, {
        videoId,
        playerVars: {
          autoplay: autoPlay ? 1 : 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          fs: 1,
          iv_load_policy: 3,
          ...(start ? { start } : {}),
        },
        events: {
          onReady: (event: any) => {
            this.duration.set(event.target.getDuration() || 0);
            this.currentTime.set(event.target.getCurrentTime() || 0);
            resolve();
          },
          onStateChange: (event: any) => {
            this.playerState.set(event.data);
            if (event.data === window.YT.PlayerState.PLAYING) {
              this.duration.set(this.player.getDuration() || 0);
              this.startPolling();
            } else {
              this.stopPolling();
              if (this.player && typeof this.player.getCurrentTime === 'function') {
                this.currentTime.set(Math.floor(this.player.getCurrentTime()));
              }
            }
          },
        },
      });
    });
  }

  loadVideo(videoId: string, autoPlay = true, startSeconds = 0) {
    this.currentVideoId.set(videoId);
    if (this.player && typeof this.player.loadVideoById === 'function') {
      const start = startSeconds > 0 ? Math.floor(startSeconds) : 0;
      if (autoPlay) {
        if (start > 0) {
          this.player.loadVideoById({ videoId, startSeconds: start });
        } else {
          this.player.loadVideoById(videoId);
        }
      } else {
        if (start > 0 && typeof this.player.cueVideoById === 'function') {
          this.player.cueVideoById({ videoId, startSeconds: start });
        } else {
          this.player.cueVideoById(videoId);
        }
      }
    }
  }

  play() {
    if (this.player && typeof this.player.playVideo === 'function') {
      this.player.playVideo();
    }
  }

  pause() {
    if (this.player && typeof this.player.pauseVideo === 'function') {
      this.player.pauseVideo();
    }
  }

  togglePlay() {
    if (this.isPlaying()) {
      this.pause();
    } else {
      this.play();
    }
  }

  seekTo(seconds: number) {
    if (this.player && typeof this.player.seekTo === 'function') {
      this.player.seekTo(seconds, true);
      this.currentTime.set(Math.floor(seconds));
    }
  }

  skip(seconds: number) {
    const nextTime = Math.max(0, Math.min(this.duration(), this.currentTime() + seconds));
    this.seekTo(nextTime);
  }

  setSpeed(rate: number) {
    this.playbackRate.set(rate);
    if (this.player && typeof this.player.setPlaybackRate === 'function') {
      this.player.setPlaybackRate(rate);
    }
  }

  private startPolling() {
    this.stopPolling();
    this.pollInterval = setInterval(() => {
      if (this.player && typeof this.player.getCurrentTime === 'function') {
        const time = Math.floor(this.player.getCurrentTime());
        this.currentTime.set(time);
      }
    }, 1000);
  }

  private stopPolling() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  destroy() {
    this.stopPolling();
    if (this.player && typeof this.player.destroy === 'function') {
      try {
        this.player.destroy();
      } catch (e) {
        console.warn('Error destroying player:', e);
      }
      this.player = null;
    }
    this.currentTime.set(0);
    this.duration.set(0);
    this.playerState.set(-1);
    this.currentVideoId.set('');
  }
}

export { YoutubePlayer as YoutubePlayerService };
