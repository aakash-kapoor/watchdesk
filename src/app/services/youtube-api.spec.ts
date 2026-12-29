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

  it('should fetch transcripts from worker /transcript endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        videoId: 'abc12345678',
        language: 'en',
        lines: [
          { start: 0, dur: 4, text: 'Hello everyone' },
          { start: 4, dur: 5, text: 'Welcome to the lecture' },
        ],
      }),
    });

    vi.stubGlobal('fetch', fetchMock);
    const lines = await service.getTranscript('abc12345678');
    vi.unstubAllGlobals();

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/transcript?v=abc12345678'));
    expect(lines).toEqual([
      { start: 0, dur: 4, text: 'Hello everyone' },
      { start: 4, dur: 5, text: 'Welcome to the lecture' },
    ]);
  });

  it('should fall back to demo transcript for CS50x Memory lecture when proxy fails', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('network error'));
    vi.stubGlobal('fetch', fetchMock);
    const lines = await service.getTranscript('F9-yqoS7b8w');
    vi.unstubAllGlobals();

    expect(lines.length).toBeGreaterThan(5);
  });

  it('should fetch both playlists and videos in searchYouTube so playlists are well represented', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            { id: { kind: 'youtube#playlist', playlistId: 'PL_GENAI_1' }, snippet: { title: 'GenAI Playlist 1', channelTitle: 'Ch1' } },
            { id: { kind: 'youtube#playlist', playlistId: 'PL_GENAI_2' }, snippet: { title: 'GenAI Playlist 2', channelTitle: 'Ch2' } },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            { id: { kind: 'youtube#video', videoId: 'VID_1' }, snippet: { title: 'GenAI Video 1', channelTitle: 'Ch3' } },
          ],
        }),
      });

    vi.stubGlobal('fetch', fetchMock);
    const results = await service.searchYouTube('Generative AI');
    vi.unstubAllGlobals();

    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('type=playlist'));
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('type=video'));
    expect(results.filter((r) => r.type === 'playlist')).toHaveLength(2);
    expect(results.filter((r) => r.type === 'video')).toHaveLength(1);
    expect(results[0].type).toBe('playlist');
  });
});
