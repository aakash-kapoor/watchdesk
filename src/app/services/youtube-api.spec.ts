import { TestBed } from '@angular/core/testing';

import { YoutubeApi } from './youtube-api';

describe('YoutubeApi', () => {
  let service: YoutubeApi;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(YoutubeApi);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
