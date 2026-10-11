/** The profile pictures a student can choose from: Professor Ollie and his friends in twenty-four outfits. Every `require` is static so Metro can bundle it. */
export const AVATARS = [
  { id: 'ollie', image: require('../assets/images/avatars/avatar-ollie.jpg') },
  { id: 'scholar', image: require('../assets/images/avatars/avatar-scholar.jpg') },
  { id: 'scientist', image: require('../assets/images/avatars/avatar-scientist.jpg') },
  { id: 'coder', image: require('../assets/images/avatars/avatar-coder.jpg') },
  { id: 'explorer', image: require('../assets/images/avatars/avatar-explorer.jpg') },
  { id: 'astronaut', image: require('../assets/images/avatars/avatar-astronaut.jpg') },
  { id: 'artist', image: require('../assets/images/avatars/avatar-artist.jpg') },
  { id: 'athlete', image: require('../assets/images/avatars/avatar-athlete.jpg') },
  { id: 'musician', image: require('../assets/images/avatars/avatar-musician.jpg') },
  { id: 'mathematician', image: require('../assets/images/avatars/avatar-mathematician.jpg') },
  { id: 'nightowl', image: require('../assets/images/avatars/avatar-nightowl.jpg') },
  { id: 'champion', image: require('../assets/images/avatars/avatar-champion.jpg') },
  { id: 'writer', image: require('../assets/images/avatars/avatar-writer.jpg') },
  { id: 'geographer', image: require('../assets/images/avatars/avatar-geographer.jpg') },
  { id: 'historian', image: require('../assets/images/avatars/avatar-historian.jpg') },
  { id: 'doctor', image: require('../assets/images/avatars/avatar-doctor.jpg') },
  { id: 'engineer', image: require('../assets/images/avatars/avatar-engineer.jpg') },
  { id: 'farmer', image: require('../assets/images/avatars/avatar-farmer.jpg') },
  { id: 'pilot', image: require('../assets/images/avatars/avatar-pilot.jpg') },
  { id: 'detective', image: require('../assets/images/avatars/avatar-detective.jpg') },
  { id: 'economist', image: require('../assets/images/avatars/avatar-economist.jpg') },
  { id: 'teacher', image: require('../assets/images/avatars/avatar-teacher.jpg') },
  { id: 'toghu', image: require('../assets/images/avatars/avatar-toghu.jpg') },
  { id: 'flagscarf', image: require('../assets/images/avatars/avatar-flagscarf.jpg') },
] as const;

export type AvatarId = (typeof AVATARS)[number]['id'];

/** Whoever has not chosen one yet gets Professor Ollie himself. */
export const DEFAULT_AVATAR: AvatarId = 'ollie';

export const isAvatarId = (value: unknown): value is AvatarId => typeof value === 'string' && AVATARS.some((a) => a.id === value);

/** The picture for a stored choice: an unknown or missing id (an older phone, a newer account) falls back to the default. */
export const avatarImage = (id: string | null | undefined) => (AVATARS.find((a) => a.id === id) ?? AVATARS[0]).image;
