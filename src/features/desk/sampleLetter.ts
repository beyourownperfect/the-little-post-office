import type { LetterSource } from './letterSource';

/** The made-up letter on the front desk. Nothing about it is saved. */
export const sampleLetter: LetterSource = {
  to: 'Amma',
  paper: 0,
  stamp: { n: 0 },
  items: [
    { id: 'photo', x: -0.5, y: 0.02, r: 0.14 },
    { id: 'monkey', x: 0.74, y: 0.14, r: -0.1 },
    { id: 'flower', x: 0.2, y: -0.16, r: 0.35 },
  ],
  psNote: null,
  pageCount: 1,
  loadPage: async () => {
    const { inkSample } = await import('../../scenes/objects.js');
    await document.fonts?.load("40px 'Nothing You Could Do'").catch(() => undefined);
    const ink = inkSample('Amma');
    return { picture: ink, ink };
  },
  photos: [
    {
      caption: 'The two of us, that long summer',
      load: async () => (await import('../../scenes/objects.js')).samplePhoto(),
    },
  ],
};
