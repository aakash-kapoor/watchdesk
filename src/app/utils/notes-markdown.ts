import { Note } from '../models/note';

function formatTimestamp(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;

  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function buildNotesMarkdown(params: {
  videoId: string;
  videoTitle: string;
  courseTitle: string;
  notes: Note[];
}): string {
  const { videoId, videoTitle, courseTitle, notes } = params;
  const sorted = [...notes].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const lines: string[] = [
    `# ${videoTitle || 'Study Notes'}`,
    '',
    `- **Course:** ${courseTitle || 'WatchDesk Session'}`,
    `- **Video:** ${watchUrl}`,
    '',
    `## Notes (${sorted.length})`,
    '',
  ];

  for (const note of sorted) {
    const secs = Math.max(0, Math.floor(note.timestamp || 0));
    const tsLabel = formatTimestamp(secs);
    lines.push(`- **[${tsLabel}](${watchUrl}&t=${secs}s)** — ${note.text}`);
  }

  return lines.join('\n');
}
