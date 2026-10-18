/**
 * Videos that go with lessons: lesson id -> YouTube videos. Add one line per video, with the 11-character id from the link
 * (youtube.com/watch?v=THIS_PART). A lesson with no entry simply has no video card. Only use videos you are allowed to link to.
 */
export interface LessonVideo {
  /** The 11-character YouTube id. */
  id: string;
  title: string;
}

export const LESSON_VIDEOS: Record<string, LessonVideo[]> = {
  'maths-al-1-1': [{ id: '4eml8adM-1w', title: 'Surds and indices for A level maths' }],
  'maths-al-1-2': [{ id: 'ZR3V-L1b1pU', title: 'Completing the square' }],
  'maths-al-1-3': [{ id: '9-6wFXQr5d8', title: 'Factor and remainder theorem' }],
  'maths-al-2-1': [{ id: 'QxiiHcfGX4Q', title: 'Finding arc length and sector area' }],
  'maths-al-2-2': [{ id: 'NiRxGpOdCno', title: 'Trigonometric identities and equations' }],
  'maths-al-2-3': [{ id: 'IjMX8iFYJ3A', title: 'Simple trigonometric equations' }],
  'maths-al-3-1': [{ id: 'cWAkNh7qDnk', title: 'Differentiation from first principles' }],
  'maths-al-3-2': [{ id: 'psWWC7S0IHc', title: 'Tangents and normals using differentiation' }],
  'maths-al-3-3': [{ id: '5Gzv6-9W_Vc', title: 'Stationary points made easy' }],
  'maths-al-4-1': [{ id: 'u7RSYzZEn5w', title: 'Integration of powers of x' }],
  'maths-al-4-2': [{ id: 'cmMQ8bHb65U', title: 'Finding the area under a curve with integration' }],
};

/** A YouTube id is exactly 11 letters, digits, dashes or underscores: anything else is never put in an address. */
export const isYouTubeId = (id: string): boolean => /^[A-Za-z0-9_-]{11}$/.test(id);

export const videosFor = (lessonId: string): LessonVideo[] => (LESSON_VIDEOS[lessonId] ?? []).filter((v) => isYouTubeId(v.id));

/** The address the player page claims to be served from: YouTube checks it and refuses players that have none (or that say they are youtube.com). */
export const APP_ORIGIN = 'https://boshplus.app';

export const embedUrl = (id: string): string => `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0&modestbranding=1&origin=${encodeURIComponent(APP_ORIGIN)}`;
export const watchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`;
export const thumbnailUrl = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** A tiny page holding only the player, so YouTube sees an address it accepts. */
export const playerPage = (id: string): string =>
  `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head><body><iframe src="${embedUrl(id)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></body></html>`;

/** Only the page that holds the player and the player itself may load in the card: a link inside it never takes the student elsewhere. */
export const allowsLoad = (request: { url: string }): boolean =>
  request.url === 'about:blank' || request.url === `${APP_ORIGIN}/` || request.url === APP_ORIGIN || request.url.startsWith('https://www.youtube-nocookie.com/embed/') || request.url.startsWith('https://www.youtube.com/embed/');
