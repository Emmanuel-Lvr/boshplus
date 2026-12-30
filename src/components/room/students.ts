import { isAvatarId, DEFAULT_AVATAR, type AvatarId } from '@/avatars';

/** The avatars cut out of their backgrounds, to sit behind a desk (made from assets/images/avatars). Static requires, so Metro can bundle them. */
const STUDENTS: Record<AvatarId, number> = {
  ollie: require('../../../assets/images/room/student-ollie.webp'),
  scholar: require('../../../assets/images/room/student-scholar.webp'),
  scientist: require('../../../assets/images/room/student-scientist.webp'),
  coder: require('../../../assets/images/room/student-coder.webp'),
  explorer: require('../../../assets/images/room/student-explorer.webp'),
  astronaut: require('../../../assets/images/room/student-astronaut.webp'),
  artist: require('../../../assets/images/room/student-artist.webp'),
  athlete: require('../../../assets/images/room/student-athlete.webp'),
  musician: require('../../../assets/images/room/student-musician.webp'),
  mathematician: require('../../../assets/images/room/student-mathematician.webp'),
  nightowl: require('../../../assets/images/room/student-nightowl.webp'),
  champion: require('../../../assets/images/room/student-champion.webp'),
  writer: require('../../../assets/images/room/student-writer.webp'),
  geographer: require('../../../assets/images/room/student-geographer.webp'),
  historian: require('../../../assets/images/room/student-historian.webp'),
  doctor: require('../../../assets/images/room/student-doctor.webp'),
  engineer: require('../../../assets/images/room/student-engineer.webp'),
  farmer: require('../../../assets/images/room/student-farmer.webp'),
  pilot: require('../../../assets/images/room/student-pilot.webp'),
  detective: require('../../../assets/images/room/student-detective.webp'),
  economist: require('../../../assets/images/room/student-economist.webp'),
  teacher: require('../../../assets/images/room/student-teacher.webp'),
  toghu: require('../../../assets/images/room/student-toghu.webp'),
  flagscarf: require('../../../assets/images/room/student-flagscarf.webp'),
};

/** A student at their desk. An avatar this version of the app does not know yet is drawn as Ollie. */
export const studentPicture = (id: string | null | undefined): number => STUDENTS[isAvatarId(id) ? id : DEFAULT_AVATAR];
