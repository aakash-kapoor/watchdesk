import { buildNotesMarkdown } from './notes-markdown';

describe('buildNotesMarkdown', () => {
  it('builds Markdown with chronological seekable YouTube links', () => {
    const md = buildNotesMarkdown({
      videoId: 'F9-yqoS7b8w',
      videoTitle: 'Lecture 4 — Memory',
      courseTitle: 'CS50x',
      notes: [
        {
          id: 'n2',
          videoId: 'F9-yqoS7b8w',
          courseId: 'cs50x-2024',
          uid: 'u1',
          text: 'Second insight',
          timestamp: 1491,
          createdAt: 200,
        },
        {
          id: 'n1',
          videoId: 'F9-yqoS7b8w',
          courseId: 'cs50x-2024',
          uid: 'u1',
          text: 'First insight',
          timestamp: 724,
          createdAt: 100,
        },
      ],
    });

    expect(md).toContain('# Lecture 4 — Memory');
    expect(md).toContain('- **Course:** CS50x');
    expect(md).toContain('- **[12:04](https://www.youtube.com/watch?v=F9-yqoS7b8w&t=724s)** — First insight');
    expect(md).toContain('- **[24:51](https://www.youtube.com/watch?v=F9-yqoS7b8w&t=1491s)** — Second insight');
    expect(md.indexOf('12:04')).toBeLessThan(md.indexOf('24:51'));
  });
});
