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

export type StudyInputClassification =
  | { kind: 'empty' }
  | { kind: 'youtube'; ids: ExtractedYouTubeIds }
  | { kind: 'search'; query: string }
  | { kind: 'invalid-url' };

/**
 * Distinguishes pasted YouTube URLs or bare YouTube IDs from plain topic searches
 * and non-YouTube URLs so unified launcher bars can route cleanly to /player or /search.
 */
export function classifyStudyInput(input: string): StudyInputClassification {
  const clean = input.trim();
  if (!clean) return { kind: 'empty' };

  const explicitIds = extractYouTubeIds(clean, { allowBareId: false });
  if (explicitIds) {
    return { kind: 'youtube', ids: explicitIds };
  }

  if (/^PL[a-zA-Z0-9_-]{10,}$/.test(clean)) {
    return { kind: 'youtube', ids: { playlistId: clean } };
  }

  // Require digits, symbols, or mixed case for bare 11-char IDs so plain words like "programming" search instead.
  if (
    /^[a-zA-Z0-9_-]{11}$/.test(clean) &&
    (/[0-9_-]/.test(clean) || (/[a-z]/.test(clean) && /[A-Z]/.test(clean)))
  ) {
    return { kind: 'youtube', ids: { videoId: clean } };
  }

  if (/^(?:https?:\/\/|www\.)/i.test(clean)) {
    return { kind: 'invalid-url' };
  }

  return { kind: 'search', query: clean };
}
