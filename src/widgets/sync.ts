import { requireOptionalNativeModule } from 'expo';
import { AppState, Platform } from 'react-native';

import { dailyGoalFor, pathInfo } from '@/academic';
import { currentLesson, findLesson, getActiveCourse } from '@/content';
import { resumeFor, resumeFromPapers } from '@/data/home';
import { useAcademicStore } from '@/store/academic';
import { usePapersStore } from '@/store/papers';
import { useSessionStore } from '@/store/session';
import { useUserStore } from '@/store/user';

import { widgetTimeline, type OllieWidgetProps, type TimelineEntry, type WidgetInput, type WidgetScene } from './snapshot';

/**
 * Keeps the home-screen widget in step with the app. The widget is drawn by iOS from a schedule of snapshots that the app hands
 * over (see `snapshot.ts`); nothing here asks a server anything, so the widget works offline and shows exactly what Home shows.
 *
 * iOS decides when a widget is really redrawn and may delay it, so the widget can trail the app by a moment. The app re-sends
 * the schedule whenever the streak, the day's progress, the sign-in or the path changes, and whenever it comes to the front.
 */

/** What the native side offers, so tests can stand in for it. */
export interface WidgetDeps {
  /** Replaces the widget's schedule. */
  update: (entries: { date: Date; props: OllieWidgetProps }[]) => void;
  /** Where Ollie's pictures can be put for the widget to read; empty when the phone cannot share files with a widget. */
  directory: string;
  /** Puts a scene picture (a card size and a scene) where the widget can read it and gives its file URL; undefined when it could not. */
  prepareScene: (size: 'small' | 'medium', scene: WidgetScene, directory: string) => Promise<string | undefined>;
  now: () => Date;
}

/** Read straight from the stores: the same fields, and the same helpers, that the Home screen uses. */
export function readWidgetInput(): WidgetInput {
  const user = useUserStore.getState();
  const profile = useAcademicStore.getState().profile;
  const signedIn = useSessionStore.getState().signedIn;
  const base = { signedIn, name: user.name, totalXp: user.totalXp, streak: user.streak, longestStreak: user.longestStreak, lastActive: user.lastActive, frozenDays: user.frozenDays, daily: user.daily };
  if (!profile) return { ...base, path: null, track: '', goal: 0, hasLessons: false, resume: null };

  const course = getActiveCourse(profile.path, profile.subjects, profile.specialization);
  let resume: WidgetInput['resume'] = null;
  if (course) {
    const r = resumeFor(course, user.lessonsDone);
    // The unit and the lesson's own number and XP, for "Unit 2 • Lesson 7" and the "+50 XP" on the button.
    const ref = findLesson(course.academicPath, currentLesson(course, user.lessonsDone)?.id);
    const unit = ref ? `Unit ${course.units.findIndex((u) => u.id === ref.unit.id) + 1} • Lesson ${ref.numberInUnit}` : undefined;
    resume = { title: r.title, href: r.href, progress: r.progress, minutes: r.minutesLeft, tip: r.tip, unit, xp: ref?.lesson.xp, number: ref?.numberInUnit, complete: !ref };
  } else {
    const { sessions, best } = usePapersStore.getState();
    const r = resumeFromPapers(profile.path, profile.subjects, sessions, best);
    if (r) resume = { title: r.title, href: r.href, progress: r.progress, minutes: r.minutesLeft };
  }
  return { ...base, path: profile.path, track: pathInfo(profile.path).short, goal: dailyGoalFor(profile), hasLessons: !!course, resume };
}

/** One pass runs at a time, in order, so two quick changes cannot leave the widget half-updated. */
let queue: Promise<void> = Promise.resolve();

/**
 * The last schedule each widget was sent. Sending makes iOS redraw the widget, and iOS only allows a widget so many redraws a day,
 * so a schedule that would show exactly the same thing (the app coming back to the front with nothing new) is not sent again.
 */
const lastSent = new WeakMap<WidgetDeps, string>();

/** Sends the widget its schedule for right now. Never throws. */
export function syncWidget(deps: WidgetDeps): Promise<void> {
  const pass = async () => {
    try {
      const now = deps.now();
      const entries: TimelineEntry[] = widgetTimeline(readWidgetInput(), now);
      // Each scene's two pictures are copied once, however many entries of the schedule show it.
      const scenes = new Map<WidgetScene, { small?: string; medium?: string }>();
      for (const { props } of entries) {
        if (!deps.directory || scenes.has(props.scene)) continue;
        const [small, medium] = await Promise.all([deps.prepareScene('small', props.scene, deps.directory), deps.prepareScene('medium', props.scene, deps.directory)]);
        scenes.set(props.scene, { small, medium });
      }
      const schedule = entries.map(({ date, props }) => ({ date, props: { ...props, sceneSmall: scenes.get(props.scene)?.small, sceneMedium: scenes.get(props.scene)?.medium } }));
      // The first entry is "now", so its time moves on every pass even when what it shows does not.
      const key = JSON.stringify(schedule.map(({ date, props }, i) => [i === 0 ? 0 : date.getTime(), props]));
      if (lastSent.get(deps) === key) return;
      deps.update(schedule);
      lastSent.set(deps, key);
    } catch (error) {
      if (__DEV__ && process.env.NODE_ENV !== 'test') console.warn('[widgets] could not update the widget:', error);
    }
  };
  queue = queue.then(pass, pass);
  return queue;
}

/** How long to wait after a change before updating, so a burst of changes is sent once. */
const SETTLE_MS = 800;

/**
 * The real native side. Loaded only when the app is running on iOS with the widget built in: Expo Go, Android and the web have no
 * widget, so there this gives nothing back and the app carries on as before.
 */
export function nativeWidgetDeps(): WidgetDeps | null {
  if (Platform.OS !== 'ios') return null;
  // Ask first: loading the widget file without the native module (Expo Go, or a build made before the widget existed) throws while the
  // module is being evaluated, and React Native shows that as a red error screen before any try/catch below could stop it.
  if (!requireOptionalNativeModule('ExpoWidgets')) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const widget = require('./OllieWidget').default as { updateTimeline: WidgetDeps['update'] };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { widgetsDirectory } = require('expo-widgets') as { widgetsDirectory?: string | null };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { prepareSceneImage } = require('./images') as typeof import('./images');
    return { update: (entries) => widget.updateTimeline(entries), directory: widgetsDirectory ?? '', prepareScene: prepareSceneImage, now: () => new Date() };
  } catch (error) {
    if (__DEV__ && process.env.NODE_ENV !== 'test') console.log('[widgets] no widget in this build (a development build is needed):', error instanceof Error ? error.message : error);
    return null;
  }
}

/** Keeps the widget matching the student's progress for as long as the app is running. Returns a function that stops it. */
export function startWidgets(deps: WidgetDeps | null = nativeWidgetDeps()): () => void {
  if (!deps) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncWidget(deps), SETTLE_MS);
  };
  // Signing out must not leave a student's streak on the home screen, so that goes out at once.
  const now = () => {
    clearTimeout(timer);
    void syncWidget(deps);
  };

  const unsubscribe = [
    useUserStore.subscribe((s, p) => {
      if (s.streak !== p.streak || s.lastActive !== p.lastActive || s.frozenDays !== p.frozenDays || s.daily !== p.daily || s.lessonsDone !== p.lessonsDone || s.name !== p.name) soon();
    }),
    useAcademicStore.subscribe((s, p) => {
      if (s.profile !== p.profile) soon();
    }),
    usePapersStore.subscribe((s, p) => {
      if (s.sessions !== p.sessions || s.best !== p.best) soon();
    }),
    useSessionStore.subscribe((s, p) => {
      if (s.signedIn !== p.signedIn) now();
    }),
  ];
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') soon();
  });

  void syncWidget(deps);
  return () => {
    clearTimeout(timer);
    unsubscribe.forEach((u) => u());
    app.remove();
  };
}
