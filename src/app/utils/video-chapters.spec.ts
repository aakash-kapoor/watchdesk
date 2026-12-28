import { parseChaptersFromDescription } from './video-chapters';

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

  it('returns empty array when fewer than 2 valid chapters are present', () => {
    expect(parseChaptersFromDescription('')).toEqual([]);
    expect(parseChaptersFromDescription('00:00 Only one timestamp')).toEqual([]);
    expect(parseChaptersFromDescription('99:99 Invalid time\n01:75 Invalid seconds')).toEqual([]);
  });
});
