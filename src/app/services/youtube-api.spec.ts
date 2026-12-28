import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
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

  it('should paginate playlistItems beyond 50 items using nextPageToken', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          nextPageToken: 'PAGE_2',
          items: [
            { id: 'l1', snippet: { resourceId: { videoId: 'v1' }, title: 'Lesson 1' } },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            { id: 'l2', snippet: { resourceId: { videoId: 'v2' }, title: 'Lesson 2' } },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            { id: 'v1', contentDetails: { duration: 'PT10M5S' } },
            { id: 'v2', contentDetails: { duration: 'PT1H2M' } },
          ],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    const lessons = await service.getPlaylistItems('PL_TEST');
    vi.unstubAllGlobals();

    expect(lessons).toHaveLength(2);
    expect(lessons[0]).toMatchObject({ videoId: 'v1', duration: '10:05', order: 0 });
    expect(lessons[1]).toMatchObject({ videoId: 'v2', duration: '1:02:00', order: 1 });
  });
});
