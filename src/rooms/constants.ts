/**
 * What a study room may be made of. This file has no imports on purpose: the app and the server both read it, and the app
 * must never import the server's own modules (they pull in the AI SDKs and the database client).
 */

/** The lengths a room can have, in minutes. The app offers exactly these. */
export const FOCUS_MINUTES = [15, 25, 45, 60] as const;
export const BREAK_MINUTES = [5, 10, 15] as const;
export const MAX_ROUNDS = 6;
export const ROOM_CAPACITY = 8;

/** The only things students can send each other. */
export const CHEERS = ['clap', 'fire', 'strong', 'coffee', 'star'] as const;
export type Cheer = (typeof CHEERS)[number];
