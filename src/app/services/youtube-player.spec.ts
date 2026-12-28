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
});
