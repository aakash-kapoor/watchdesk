import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { Lesson } from '../models/lesson';
import { TranscriptLine } from '../models/transcript';

export interface VideoDetails {
  id: string;
  title: string;
  duration: string;
  thumbnailUrl: string;
  channelTitle?: string;
  description?: string;
}

export interface SearchResultItem {
  id: string;
  type: 'video' | 'playlist';
  title: string;
  description: string;
  thumbnailUrl: string;
  channelTitle: string;
}

export interface PlaylistDetails {
  id: string;
  title: string;
  channelTitle: string;
  description: string;
  thumbnailUrl: string;
}

@Injectable({
  providedIn: 'root',
})
export class YoutubeApi {
  private proxyUrl = environment.youtubeProxyUrl ? environment.youtubeProxyUrl.replace(/\/+$/, '') : '';

  async getVideoDetails(videoId: string): Promise<VideoDetails> {
    if (this.proxyUrl) {
      try {
        const res = await fetch(`${this.proxyUrl}/videos?part=snippet,contentDetails&id=${videoId}`);
        if (res.ok) {
          const data = await res.json();
          const item = data.items?.[0];
          if (item) {
            return {
              id: videoId,
              title: item.snippet?.title || 'YouTube Video',
              duration: this.formatIsoDuration(item.contentDetails?.duration || 'PT10M'),
              thumbnailUrl: item.snippet?.thumbnails?.maxres?.url || item.snippet?.thumbnails?.high?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
              channelTitle: item.snippet?.channelTitle,
              description: item.snippet?.description,
            };
          }
        }
      } catch (err) {
        console.warn('Proxy fetch failed, using oEmbed fallback:', err);
      }
    }

    // Fallback: oEmbed public endpoint
    try {
      const res = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
      if (res.ok) {
        const data = await res.json();
        return {
          id: videoId,
          title: data.title || 'YouTube Video',
          duration: '14:20',
          thumbnailUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          channelTitle: data.author_name || 'YouTube Channel',
          description: '',
        };
      }
    } catch (e) {
      console.warn('oEmbed fetch error:', e);
    }

    return {
      id: videoId,
      title: 'YouTube Video',
      duration: '00:00',
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      channelTitle: 'YouTube',
      description: '',
    };
  }

  async getPlaylistDetails(playlistId: string): Promise<PlaylistDetails | null> {
    if (this.proxyUrl) {
      try {
        const res = await fetch(`${this.proxyUrl}/playlists?part=snippet&id=${playlistId}`);
        if (res.ok) {
          const data = await res.json();
          const item = data.items?.[0];
          if (item) {
            return {
              id: playlistId,
              title: item.snippet?.title || 'Course Playlist',
              channelTitle: item.snippet?.channelTitle || 'YouTube Creator',
              description: item.snippet?.description || '',
              thumbnailUrl: item.snippet?.thumbnails?.medium?.url || item.snippet?.thumbnails?.high?.url || '',
            };
          }
        }
      } catch (err) {
        console.warn('Proxy playlist details fetch failed:', err);
      }
    }
    return null;
  }

  async getPlaylistItems(playlistId: string): Promise<Lesson[]> {
    if (this.proxyUrl) {
      try {
        const allItems: any[] = [];
        let pageToken = '';
        const maxPages = 5; // Up to 250 lessons per playlist

        for (let page = 0; page < maxPages; page++) {
          const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
          const res = await fetch(
            `${this.proxyUrl}/playlistItems?part=snippet&playlistId=${playlistId}&maxResults=50${tokenParam}`
          );
          if (!res.ok) break;
          const data = await res.json();
          if (data.items && data.items.length > 0) {
            allItems.push(...data.items);
          }
          pageToken = data.nextPageToken || '';
          if (!pageToken) break;
        }

        if (allItems.length > 0) {
          const videoIds = allItems
            .map((item: any) => item.snippet?.resourceId?.videoId)
            .filter(Boolean);

          const durationMap = new Map<string, string>();
          for (let i = 0; i < videoIds.length; i += 50) {
            const chunk = videoIds.slice(i, i + 50);
            try {
              const durRes = await fetch(
                `${this.proxyUrl}/videos?part=contentDetails&id=${chunk.join(',')}`
              );
              if (durRes.ok) {
                const durData = await durRes.json();
                for (const vItem of durData.items || []) {
                  durationMap.set(vItem.id, this.formatIsoDuration(vItem.contentDetails?.duration || 'PT0S'));
                }
              }
            } catch (e) {
              console.warn('Batch duration fetch failed:', e);
            }
          }

          return allItems.map((item: any, index: number) => {
            const vId = item.snippet?.resourceId?.videoId || '';
            return {
              id: item.id || `lesson-${index}`,
              videoId: vId,
              title: item.snippet?.title || `Lesson ${index + 1}`,
              duration: durationMap.get(vId) || 'Video',
              order: index,
              completed: false,
            };
          });
        }
      } catch (err) {
        console.warn('Proxy playlist fetch failed:', err);
      }
    }

    return [];
  }

  async searchYouTube(
    query: string,
    type: 'all' | 'playlist' | 'video' = 'all'
  ): Promise<SearchResultItem[]> {
    const q = query.trim();
    if (!q || !this.proxyUrl) return [];

    if (type === 'playlist') {
      return this.fetchSearchByType(q, 'playlist', 24);
    }
    if (type === 'video') {
      return this.fetchSearchByType(q, 'video', 24);
    }

    const [playlists, videos] = await Promise.all([
      this.fetchSearchByType(q, 'playlist', 15),
      this.fetchSearchByType(q, 'video', 15),
    ]);

    const seen = new Set<string>();
    const combined: SearchResultItem[] = [];
    for (const item of [...playlists, ...videos]) {
      const key = `${item.type}:${item.id}`;
      if (!item.id || seen.has(key)) continue;
      seen.add(key);
      combined.push(item);
    }
    return combined;
  }

  private async fetchSearchByType(
    query: string,
    itemType: 'playlist' | 'video',
    maxResults: number
  ): Promise<SearchResultItem[]> {
    try {
      const res = await fetch(
        `${this.proxyUrl}/search?part=snippet&type=${itemType}&q=${encodeURIComponent(query)}&maxResults=${maxResults}`
      );
      if (!res.ok) return [];
      const data = await res.json();
      if (!Array.isArray(data.items)) return [];

      return data.items
        .map((item: any): SearchResultItem | null => {
          const isPlaylist =
            itemType === 'playlist' || item.id?.kind === 'youtube#playlist' || !!item.id?.playlistId;
          const id = isPlaylist ? item.id?.playlistId : item.id?.videoId || item.id;
          if (!id) return null;
          return {
            id,
            type: isPlaylist ? 'playlist' : 'video',
            title: item.snippet?.title || (isPlaylist ? 'Course Playlist' : 'Video Title'),
            description: item.snippet?.description || '',
            thumbnailUrl:
              item.snippet?.thumbnails?.medium?.url ||
              item.snippet?.thumbnails?.high?.url ||
              `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            channelTitle: item.snippet?.channelTitle || 'YouTube Creator',
          };
        })
        .filter((x: SearchResultItem | null): x is SearchResultItem => x !== null);
    } catch (err) {
      console.warn(`Proxy ${itemType} search failed:`, err);
      return [];
    }
  }

  async getTranscript(videoId: string): Promise<TranscriptLine[]> {
    if (this.proxyUrl) {
      try {
        const res = await fetch(`${this.proxyUrl}/transcript?v=${encodeURIComponent(videoId)}`);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.lines) && data.lines.length > 0) {
            return data.lines
              .filter(
                (l: any) =>
                  typeof l?.start === 'number' &&
                  typeof l?.dur === 'number' &&
                  typeof l?.text === 'string' &&
                  l.text.trim().length > 0
              )
              .map((l: any) => ({
                start: Math.max(0, Math.floor(l.start)),
                dur: Math.max(1, Math.round(l.dur)),
                text: l.text.trim(),
              }));
          }
        }
      } catch (err) {
        console.warn('Proxy transcript fetch failed:', err);
      }
    }

    // Offline/demo fallback for the featured CS50x Memory lecture
    if (videoId === 'F9-yqoS7b8w') {
      return [
        { start: 0, dur: 18, text: 'Welcome back everyone. Today we are exploring memory, pointers, and how computers store data.' },
        { start: 18, dur: 24, text: 'Up until now, variables like int x = 5 felt like magical boxes that hold values.' },
        { start: 42, dur: 32, text: 'In reality, physical memory or RAM is organized as a giant contiguous sequence of bytes.' },
        { start: 74, dur: 40, text: 'Every byte in memory has a unique numeric address, usually represented in hexadecimal, starting from 0x0.' },
        { start: 114, dur: 35, text: 'When you declare a 4-byte integer in C or C++, the compiler reserves 4 consecutive memory addresses.' },
        { start: 149, dur: 38, text: 'The ampersand operator (&x) gives you the exact memory address where x begins.' },
        { start: 187, dur: 45, text: 'A pointer is simply a special variable whose value is the memory address of another variable.' },
        { start: 232, dur: 42, text: 'Notice the syntax: int *p = &x; Here p stores the address, while *p dereferences the address to get the value.' },
        { start: 274, dur: 38, text: 'Dereferencing means: go to that specific address in RAM, and read or write whatever is stored there.' },
        { start: 312, dur: 52, text: 'Now let us distinguish between the Stack and the Heap. Local function variables live on the Stack.' },
        { start: 364, dur: 48, text: 'When a function returns, its stack frame is automatically popped and its local memory is reclaimed.' },
        { start: 412, dur: 55, text: 'If you need memory to persist beyond a function call, you use dynamic allocation on the Heap via malloc().' },
        { start: 467, dur: 60, text: 'Crucial rule of memory management: for every malloc(), you must eventually call free() to avoid memory leaks.' },
        { start: 527, dur: 45, text: 'A segmentation fault happens when your program tries to read or write an address it does not have permission to access.' },
        { start: 572, dur: 50, text: 'The most common segmentation fault is dereferencing a NULL pointer or accessing array indices out of bounds.' },
        { start: 622, dur: 45, text: 'Next, let us see how strings in C are actually just pointers to character arrays terminated by a null byte.' },
        { start: 667, dur: 50, text: 'Understanding memory at this low level gives you deep intuition for how high-level languages manage memory.' },
      ];
    }

    return [];
  }

  private formatIsoDuration(isoDuration: string): string {
    const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
    if (!match) return '00:00';
    const hours = parseInt(match[1] || '0', 10);
    const minutes = parseInt(match[2] || '0', 10);
    const seconds = parseInt(match[3] || '0', 10);

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  }
}

export { YoutubeApi as YoutubeApiService };
