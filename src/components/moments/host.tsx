import type { ComponentProps } from 'react';
import { create } from 'zustand';

import { AvatarPickedMoment, CardMasteredMoment, InboxClearedMoment, PracticalMoment, SavedOfflineMoment } from './MoreMoments';
import { CountdownMoment, EndPointMoment, FreezeSavedMoment, LeagueResultMoment, WeekRecapMoment, WelcomeBackMoment } from './NewMoments';
import { CodePassedMoment, MistakeFixedMoment } from './PracticeMoments';

/**
 * A place at the top of the app where a moment started from deep inside a screen (a card, a sheet, a button in a list) can
 * play over everything. `then` runs when it is over (straight away under Reduce Motion).
 */
type Without<P> = Omit<P, 'onDone'>;
export type MomentSpec =
  | { kind: 'offline'; props: Without<ComponentProps<typeof SavedOfflineMoment>> }
  | { kind: 'lab'; props: Without<ComponentProps<typeof PracticalMoment>> }
  | { kind: 'avatar'; props: Without<ComponentProps<typeof AvatarPickedMoment>> }
  | { kind: 'inbox'; props: Without<ComponentProps<typeof InboxClearedMoment>> }
  | { kind: 'card'; props: Without<ComponentProps<typeof CardMasteredMoment>> }
  | { kind: 'code'; props: Without<ComponentProps<typeof CodePassedMoment>> }
  | { kind: 'mistake'; props: Without<ComponentProps<typeof MistakeFixedMoment>> }
  | { kind: 'freeze'; props: Without<ComponentProps<typeof FreezeSavedMoment>> }
  | { kind: 'back'; props: Without<ComponentProps<typeof WelcomeBackMoment>> }
  | { kind: 'countdown'; props: Without<ComponentProps<typeof CountdownMoment>> }
  | { kind: 'recap'; props: Without<ComponentProps<typeof WeekRecapMoment>> }
  | { kind: 'league'; props: Without<ComponentProps<typeof LeagueResultMoment>> }
  | { kind: 'endpoint'; props: Without<ComponentProps<typeof EndPointMoment>> };

interface Queued {
  id: number;
  spec: MomentSpec;
  then?: () => void;
}

interface MomentHostState {
  queue: Queued[];
  next: number;
}

const useMomentHost = create<MomentHostState>(() => ({ queue: [], next: 1 }));

/** Plays a moment over the whole app, after any already playing. */
export function showMoment(spec: MomentSpec, then?: () => void) {
  useMomentHost.setState((s) => ({ queue: [...s.queue, { id: s.next, spec, then }].slice(-4), next: s.next + 1 }));
}

function finish(id: number) {
  const item = useMomentHost.getState().queue.find((q) => q.id === id);
  useMomentHost.setState((s) => ({ queue: s.queue.filter((q) => q.id !== id) }));
  item?.then?.();
}

/** Mounted once in the root layout. */
export function AppMomentHost() {
  const current = useMomentHost((s) => s.queue[0]);
  if (!current) return null;
  const done = () => finish(current.id);
  const { spec } = current;
  switch (spec.kind) {
    case 'offline':
      return <SavedOfflineMoment key={current.id} {...spec.props} onDone={done} />;
    case 'lab':
      return <PracticalMoment key={current.id} {...spec.props} onDone={done} />;
    case 'avatar':
      return <AvatarPickedMoment key={current.id} {...spec.props} onDone={done} />;
    case 'inbox':
      return <InboxClearedMoment key={current.id} {...spec.props} onDone={done} />;
    case 'card':
      return <CardMasteredMoment key={current.id} {...spec.props} onDone={done} />;
    case 'code':
      return <CodePassedMoment key={current.id} {...spec.props} onDone={done} />;
    case 'mistake':
      return <MistakeFixedMoment key={current.id} {...spec.props} onDone={done} />;
    case 'freeze':
      return <FreezeSavedMoment key={current.id} {...spec.props} onDone={done} />;
    case 'back':
      return <WelcomeBackMoment key={current.id} {...spec.props} onDone={done} />;
    case 'countdown':
      return <CountdownMoment key={current.id} {...spec.props} onDone={done} />;
    case 'recap':
      return <WeekRecapMoment key={current.id} {...spec.props} onDone={done} />;
    case 'league':
      return <LeagueResultMoment key={current.id} {...spec.props} onDone={done} />;
    case 'endpoint':
      return <EndPointMoment key={current.id} {...spec.props} onDone={done} />;
  }
}
