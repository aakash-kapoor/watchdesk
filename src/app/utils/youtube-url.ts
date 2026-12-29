export interface ExtractedYouTubeIds {
  videoId?: string;
  playlistId?: string;
}

/**
 * Extracts YouTube video and/or playlist IDs from full URLs, watchdesk-ng.web.app/
 * shortcut URLs, or bare IDs.
 */
export function extractYouTubeIds(
  input: string,
  options: { allowBareId?: boolean } = {}
): ExtractedYouTubeIds | null {
  const { allowBareId = true } = options;
  let clean = input.trim();
  if (!clean) return null;

  // Strip leading slash and "watchdesk-ng.web.app/" prefix (including collapsed "https:/" from browser paths)
  clean = clean.replace(/^\/+/, '');
  clean = clean.replace(/^(?:https?:\/+)?(?:www\.)?watchdesk-ng\.web\.app\//i, '');
  clean = clean.replace(/^(https?:)\/+([^/])/i, '$1//$2');
  if (/^(watch|playlist)\?/i.test(clean)) {
    clean = `https://www.youtube.com/${clean}`;
  }

  const playlistMatch = clean.match(/[?&]list=([a-zA-Z0-9_-]+)/i);
  const playlistId = playlistMatch
    ? playlistMatch[1]
    : allowBareId && clean.startsWith('PL') && !clean.includes(' ')
      ? clean
      : undefined;

  const videoRegExp =
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
  const videoMatch = clean.match(videoRegExp);
  const videoId = videoMatch
    ? videoMatch[1]
    : allowBareId && /^[a-zA-Z0-9_-]{11}$/.test(clean)
      ? clean
      : undefined;

  if (playlistId) return { playlistId, videoId };
  if (videoId) return { videoId };

  return null;
}
