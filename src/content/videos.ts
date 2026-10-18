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
  // 'lesson-id': [{ id: 'dQw4w9WgXcQ', title: 'What the video is about' }],
};

/** A YouTube id is exactly 11 letters, digits, dashes or underscores: anything else is never put in an address. */
export const isYouTubeId = (id: string): boolean => /^[A-Za-z0-9_-]{11}$/.test(id);

export const videosFor = (lessonId: string): LessonVideo[] => (LESSON_VIDEOS[lessonId] ?? []).filter((v) => isYouTubeId(v.id));

export const embedUrl = (id: string): string => `https://www.youtube-nocookie.com/embed/${id}?playsinline=1&rel=0&modestbranding=1`;
export const watchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`;
export const thumbnailUrl = (id: string): string => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
