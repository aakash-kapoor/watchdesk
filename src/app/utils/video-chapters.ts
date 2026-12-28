export interface VideoChapter {
  timestamp: number;
  label: string;
  title: string;
}

const CHAPTER_LINE_REGEX =
  /^\s*(?:[-•*\[\(\s]*)?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[\]\)\s:-]+)(.+?)\s*$/;

/**
 * Parses timestamped chapter lines (e.g., `00:00 Intro` or `1:04:20 - Summary`)
 * from a YouTube video description.
 */
export function parseChaptersFromDescription(description: string): VideoChapter[] {
  if (!description) return [];

  const seenTimestamps = new Set<number>();
  const chapters: VideoChapter[] = [];

  for (const rawLine of description.split(/\r?\n/)) {
    const match = rawLine.match(CHAPTER_LINE_REGEX);
    if (!match) continue;

    const hours = match[1] ? parseInt(match[1], 10) : 0;
    const minutes = parseInt(match[2], 10);
    const seconds = parseInt(match[3], 10);

    if (minutes >= 60 || seconds >= 60) continue;

    const timestamp = hours * 3600 + minutes * 60 + seconds;
    const title = match[4].replace(/^[-–—:\s]+/, '').trim();
    if (!title || seenTimestamps.has(timestamp)) continue;

    seenTimestamps.add(timestamp);
    const label =
      hours > 0
        ? `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
        : `${minutes}:${seconds.toString().padStart(2, '0')}`;

    chapters.push({ timestamp, label, title });
  }

  if (chapters.length < 2) {
    return [];
  }

  return chapters.sort((a, b) => a.timestamp - b.timestamp);
}
