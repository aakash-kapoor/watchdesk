import { extractSummaryPoints, parseChaptersFromDescription } from './video-chapters';

describe('parseChaptersFromDescription', () => {
  it('parses MM:SS and HH:MM:SS chapter lines into sorted VideoChapters', () => {
    const desc = [
      'Lecture Overview',
      '00:00 Introduction',
      '- 12:04 - Stack vs Heap',
      '[1:02:15] Pointers & Free',
    ].join('\n');

    expect(parseChaptersFromDescription(desc)).toEqual([
      { timestamp: 0, label: '0:00', title: 'Introduction' },
      { timestamp: 724, label: '12:04', title: 'Stack vs Heap' },
      { timestamp: 3735, label: '1:02:15', title: 'Pointers & Free' },
    ]);
  });

  it('parses numbered, emoji-prefixed, and trailing-timestamp chapters', () => {
    const desc = [
      '1. 0:00 Getting Started',
      '📌 04:30 Core Concepts',
      'Wrap Up - 15:10',
    ].join('\n');

    expect(parseChaptersFromDescription(desc)).toEqual([
      { timestamp: 0, label: '0:00', title: 'Getting Started' },
      { timestamp: 270, label: '4:30', title: 'Core Concepts' },
      { timestamp: 910, label: '15:10', title: 'Wrap Up' },
    ]);
  });

  it('returns empty array when fewer than 2 valid chapters are present', () => {
    expect(parseChaptersFromDescription('')).toEqual([]);
    expect(parseChaptersFromDescription('00:00 Only one timestamp')).toEqual([]);
    expect(parseChaptersFromDescription('99:99 Invalid time\n01:75 Invalid seconds')).toEqual([]);
  });
});

describe('extractSummaryPoints', () => {
  it('extracts concise description takeaways while skipping links and timestamps', () => {
    const desc = [
      '00:00 Intro',
      'Learn how pointers map directly to memory addresses in C.',
      'Subscribe for more lectures!',
      'https://cs50.harvard.edu',
      '- Understand heap allocation with malloc and free.',
    ].join('\n');

    expect(extractSummaryPoints(desc)).toEqual([
      'Learn how pointers map directly to memory addresses in C.',
      'Understand heap allocation with malloc and free.',
    ]);
  });
});
