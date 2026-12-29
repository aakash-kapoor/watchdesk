import { extractYouTubeIds } from './youtube-url';

describe('extractYouTubeIds', () => {
  it('extracts video and playlist IDs from standard and shortcut URLs', () => {
    expect(extractYouTubeIds('https://www.youtube.com/watch?v=F9-yqoS7b8w')).toEqual({
      videoId: 'F9-yqoS7b8w',
    });

    expect(extractYouTubeIds('https://youtu.be/8hly31xKli0')).toEqual({
      videoId: '8hly31xKli0',
    });

    expect(
      extractYouTubeIds('/https:/www.youtube.com/watch?v=8hly31xKli0&list=PLhQjrBD2T381WAHyx1pq-sBfykqMBI7V4', {
        allowBareId: false,
      })
    ).toEqual({
      playlistId: 'PLhQjrBD2T381WAHyx1pq-sBfykqMBI7V4',
      videoId: '8hly31xKli0',
    });

    expect(extractYouTubeIds('/watch?v=F9-yqoS7b8w', { allowBareId: false })).toEqual({
      videoId: 'F9-yqoS7b8w',
    });

    expect(
      extractYouTubeIds('watchdesk-ng.web.app/https://www.youtube.com/watch?v=F9-yqoS7b8w')
    ).toEqual({
      videoId: 'F9-yqoS7b8w',
    });
  });

  it('ignores non-YouTube paths when allowBareId is false', () => {
    expect(extractYouTubeIds('/unknown-route', { allowBareId: false })).toBeNull();
    expect(extractYouTubeIds('/elevenchars', { allowBareId: false })).toBeNull();
    expect(extractYouTubeIds('elevenchars', { allowBareId: true })).toEqual({ videoId: 'elevenchars' });
  });
});
