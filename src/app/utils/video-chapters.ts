export interface VideoChapter {
  timestamp: number;
  label: string;
  title: string;
}

const TIMESTAMP_PATTERN = /(?:^|[\s(\[•\-–—])(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?=[\s)\]:\-–—.,]|$)/;

function cleanChapterTitle(raw: string): string {
  return raw
    .replace(/^[\s\d.)\]>•\-–—:*]+/, (m) => {
      // Preserve numbers only if not a list prefix like "1. " or "2) "
      return /^\s*\d+[.)]\s*$/.test(m) ? '' : m.replace(/^[\s)\]•\-–—:*]+/, '');
    })
    .replace(/^[\s)\]•\-–—:*\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F]+/u, '')
    .replace(/[\s(\[•\-–—:]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Parses timestamped chapter lines from a YouTube video description.
 * Supports timestamps at the start or end of a line, as well as numbered/emoji prefixes.
 */
export function parseChaptersFromDescription(description: string): VideoChapter[] {
  if (!description) return [];

  const seenTimestamps = new Set<number>();
  const chapters: VideoChapter[] = [];

  for (const rawLine of description.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || /https?:\/\/\S+:\d{2}/.test(trimmed)) continue;

    const match = trimmed.match(TIMESTAMP_PATTERN);
    if (!match || match.index === undefined) continue;

    const hours = match[1] ? parseInt(match[1], 10) : 0;
    const minutes = parseInt(match[2], 10);
    const seconds = parseInt(match[3], 10);

    if (minutes >= 60 || seconds >= 60) continue;

    const timestamp = hours * 3600 + minutes * 60 + seconds;
    const before = trimmed.slice(0, match.index);
    const after = trimmed.slice(match.index + match[0].length);
    const combinedTitle = cleanChapterTitle(`${before} ${after}`);

    if (!combinedTitle || seenTimestamps.has(timestamp)) continue;

    seenTimestamps.add(timestamp);
    const label =
      hours > 0
        ? `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
        : `${minutes}:${seconds.toString().padStart(2, '0')}`;

    chapters.push({ timestamp, label, title: combinedTitle });
  }

  if (chapters.length < 2) {
    return [];
  }

  return chapters.sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * Extracts concise non-promotional takeaway lines from a video description
 * for the Summary panel when timestamps are absent or alongside chapters.
 */
export function extractSummaryPoints(description: string, maxPoints = 5): string[] {
  if (!description) return [];

  const points: string[] = [];
  for (const rawLine of description.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.length < 20) continue;
    if (/https?:\/\//i.test(line)) continue;
    if (TIMESTAMP_PATTERN.test(line)) continue;
    if (/^(subscribe|follow|join|connect|support|sponsor|chapters?|timestamps?)\b/i.test(line)) continue;

    const cleaned = line.replace(/^[-•*]\s+/, '').trim();
    if (cleaned && !points.includes(cleaned)) {
      points.push(cleaned);
    }
    if (points.length >= maxPoints) break;
  }

  return points;
}
