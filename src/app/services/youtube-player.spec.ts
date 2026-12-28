import { TestBed } from '@angular/core/testing';
import { YoutubePlayer } from './youtube-player';

describe('YoutubePlayer', () => {
  let service: YoutubePlayer;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(YoutubePlayer);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should reset playback signals on destroy', () => {
    service.currentTime.set(120);
    service.duration.set(600);
    service.playerState.set(1);
    service.currentVideoId.set('abc12345678');

    service.destroy();

    expect(service.currentTime()).toBe(0);
    expect(service.duration()).toBe(0);
    expect(service.playerState()).toBe(-1);
    expect(service.currentVideoId()).toBe('');
  });
});
