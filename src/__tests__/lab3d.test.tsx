import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { Bench3D } from '@/components/lab3d/Bench3D';
import { Lab3DView } from '@/components/lab3d/Lab3DView';
import { CATALOGUE } from '@/lab/catalogue';
import { benchHtml, commandScript, parseBenchMessage, splitHud } from '@/lab3d/bench';
import { findInstrument, INSTRUMENTS, searchInstruments } from '@/lab3d/instruments';
import { KIT_IDS, kitFor, mainInstrument, practicalsUsing } from '@/lab3d/practicals';
import { LAB3D_HTML, LAB3D_VERSION } from '@/lab3d/studio.generated';

jest.mock('expo-image', () => ({ Image: () => null }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }) }));

const mounted: ReactTestRenderer[] = [];
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});
const textOf = (n: ReactTestInstance | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
/** The stand-in web view (jest/webview.tsx): the class instance that keeps injected scripts. */
const web = (r: ReactTestRenderer) => r.root.find((n) => !!n.instance && Array.isArray((n.instance as { injected?: unknown }).injected));
const say = (r: ReactTestRenderer, msg: object) => act(() => (web(r).props.onMessage as (e: object) => void)({ nativeEvent: { data: JSON.stringify(msg) } }));
const STATE = { type: 'state', key: 'titration', lab: 'Chemistry', title: 'Burette', desc: 'd', hud: 'VOLUME · cm³', reading: '0.05', status: 'Running', controls: [{ t: 'buttons', index: 1, items: [{ label: '+1 drop', main: true }, { label: 'Swirl', main: false }] }], parts: ['Tap'], selected: -1, partInfo: '', mistakes: ['Reading the top of the meniscus.'], labels: true, spin: false };

describe('3D instruments', () => {
  it('has all 44, each with a unique key and a picture', () => {
    expect(INSTRUMENTS).toHaveLength(44);
    expect(new Set(INSTRUMENTS.map((i) => i.key)).size).toBe(44);
    for (const i of INSTRUMENTS) expect(i.thumb).toBeTruthy();
    expect(INSTRUMENTS.filter((i) => i.lab === 'chemistry')).toHaveLength(13);
    expect(INSTRUMENTS.filter((i) => i.lab === 'physics')).toHaveLength(17);
    expect(INSTRUMENTS.filter((i) => i.lab === 'biology')).toHaveLength(14);
  });

  it('every instrument is in the bundled studio page', () => {
    for (const i of INSTRUMENTS) expect(LAB3D_HTML).toContain(`I.${i.key} = `);
    expect(LAB3D_VERSION).toMatch(/^[0-9a-f]{12}$/);
  });

  it('search matches every word', () => {
    expect(searchInstruments('burette').map((i) => i.key)).toEqual(['titration']);
    expect(searchInstruments('lens').map((i) => i.key)).toEqual(['convexlens', 'concavelens']);
    expect(searchInstruments('  ')).toHaveLength(44);
    expect(searchInstruments('physics stopwatch').map((i) => i.key)).toEqual(['stopwatch']);
  });
});

describe('practicals in 3D', () => {
  it('every practical in the lab has 3D apparatus, all of it real', () => {
    for (const p of CATALOGUE) expect(kitFor(p.id).length).toBeGreaterThan(0);
    for (const id of KIT_IDS) expect(CATALOGUE.some((p) => p.id === id)).toBe(true);
    expect(KIT_IDS).toHaveLength(CATALOGUE.length);
  });

  it('opens on the instrument the practical is about', () => {
    expect(mainInstrument('o-acid-alkali')?.key).toBe('titration');
    expect(mainInstrument('o-pendulum')?.key).toBe('pendulum');
    expect(mainInstrument('o-onion')?.key).toBe('microscope');
    expect(mainInstrument('nope')).toBeUndefined();
    expect(practicalsUsing('microscope')).toEqual(expect.arrayContaining(['o-onion', 'o-cheek', 'a-mitosis', 'a-graticule', 'a-tissue']));
  });
});

describe('the bench page and its messages', () => {
  it('puts only a plain key into the page', () => {
    expect(benchHtml('pendulum')).toContain("window.LAB3D_START = 'pendulum'");
    expect(benchHtml('pendulum')).not.toContain('__LAB3D_START__');
    expect(benchHtml("x';alert(1);'")).toContain("window.LAB3D_START = 'titration'");
  });

  it('sends commands as JSON', () => {
    expect(commandScript({ type: 'press', label: "it's" })).toBe('window.lab3d&&window.lab3d.handle({"type":"press","label":"it\'s"});true;');
  });

  it('reads the page’s messages and ignores anything else', () => {
    expect(parseBenchMessage('{"type":"ready"}')).toEqual({ type: 'ready' });
    expect(parseBenchMessage('{"type":"error"}')).toEqual({ type: 'error', message: 'The 3D bench could not start.' });
    expect(parseBenchMessage('not json')).toBeNull();
    expect(parseBenchMessage('42')).toBeNull();
    expect(parseBenchMessage('{"type":"other"}')).toBeNull();
    const s = parseBenchMessage(JSON.stringify({ ...STATE, controls: [...STATE.controls, { t: 'weird' }, { t: 'range', index: 0, label: 'Length l', min: 20, max: 100, step: 1, value: 60, text: '60 cm' }] }));
    expect(s?.type).toBe('state');
    if (s?.type !== 'state') return;
    expect(s.controls).toHaveLength(2);
    expect(s.controls[1]).toEqual({ t: 'range', index: 0, label: 'Length l', min: 20, max: 100, step: 1, value: 60, text: '60 cm' });
    expect(splitHud(s.hud)).toEqual({ name: 'Volume', unit: 'cm³' });
  });
});

describe('the 3D view', () => {
  it('shows the picture until the bench is ready, then reports its state', () => {
    const onState = jest.fn();
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<Lab3DView instrument="titration" onState={onState} />);
    });
    mounted.push(r);
    expect(textOf(r.root)).toContain('Setting up the bench');
    say(r, { type: 'ready' });
    expect(textOf(r.root)).not.toContain('Setting up the bench');
    say(r, STATE);
    expect(onState).toHaveBeenCalledWith(expect.objectContaining({ key: 'titration', reading: '0.05' }));
  });

  it('falls back to the picture with a note when the phone cannot draw 3D', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<Lab3DView instrument="microscope" />);
    });
    mounted.push(r);
    say(r, { type: 'error', message: 'no WebGL' });
    expect(textOf(r.root)).toContain('cannot show 3D');
    expect(r.root.findAll((n) => !!n.instance && Array.isArray((n.instance as { injected?: unknown }).injected))).toHaveLength(0);
  });

  it('only loads the page itself', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<Lab3DView instrument="titration" />);
    });
    mounted.push(r);
    const allow = web(r).props.onShouldStartLoadWithRequest as (x: { url: string }) => boolean;
    expect(allow({ url: 'https://lab3d.boshplus.app/#pendulum' })).toBe(true);
    expect(allow({ url: 'https://evil.example/' })).toBe(false);
  });
});

describe('the 3D bench on a practical', () => {
  it('draws the instrument’s controls and works the model with them', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<Bench3D practicalId="o-acid-alkali" />);
    });
    mounted.push(r);
    say(r, { type: 'ready' });
    say(r, STATE);
    expect(textOf(r.root)).toContain('0.05 cm³');
    const drop = r.root.find((n) => n.props.accessibilityLabel === '+1 drop' && typeof n.props.onPress === 'function');
    act(() => drop.props.onPress());
    const injected = (web(r).instance as { injected: string[] }).injected;
    expect(injected.some((s) => s.includes('"type":"press","label":"+1 drop"'))).toBe(true);
    // Its other instruments are there to switch to.
    expect(r.root.findAll((n) => n.props.accessibilityRole === 'tab' && typeof n.props.onPress === 'function')).toHaveLength(3);
    expect(findInstrument('pipette')).toBeTruthy();
  });

  it('beside a practical, hides the model’s reading and follows the practical’s drops', () => {
    const tree = (drops: number) => <Bench3D practicalId="o-acid-alkali" companion drive={[{ key: 'titration', id: drops, cmd: { type: 'press', label: '+1 drop' } }]} />;
    let r!: ReactTestRenderer;
    act(() => {
      r = create(tree(0));
    });
    mounted.push(r);
    say(r, { type: 'ready' });
    say(r, STATE);
    expect(textOf(r.root)).not.toContain('0.05 cm³');
    const injected = () => (web(r).instance as { injected: string[] }).injected.filter((s) => s.includes('+1 drop'));
    expect(injected()).toHaveLength(0);
    act(() => r.update(tree(1)));
    expect(injected()).toHaveLength(1);
    act(() => r.update(tree(1)));
    expect(injected()).toHaveLength(1);
  });
});
