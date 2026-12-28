import { describe, expect, it } from '@jest/globals';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { DeckCleared, ShimmerSegs } from '@/components/revise/DeckParts';
import { Confetti, FlipCard, Verdict } from '@/components/revise/FlipCard';

const render = async (el: React.ReactElement) => {
  let root: ReactTestRenderer | undefined;
  await act(async () => {
    root = create(el);
  });
  return root!;
};

const card = (props: Partial<React.ComponentProps<typeof FlipCard>> = {}) => (
  <FlipCard accessibilityLabel="Flashcard" front={<Text>Front side</Text>} back={<Text>Back side</Text>} flipped={false} calm={false} shake={false} glow={false} leaving={null} behind={2} {...props} />
);

/** The face (front or back) holding this text, as the screen reader sees it. */
const faceOf = (root: ReactTestRenderer, text: string) => {
  let node = root.root.findAll((n) => n.props.children === text)[0]?.parent ?? null;
  while (node && node.props.importantForAccessibility === undefined) node = node.parent;
  return node;
};

describe('the revision flip card', () => {
  it('shows the front to a screen reader and hides the back until the card turns over', async () => {
    const root = await render(card());
    expect(faceOf(root, 'Front side')?.props.importantForAccessibility).toBe('auto');
    expect(faceOf(root, 'Back side')?.props.importantForAccessibility).toBe('no-hide-descendants');
    await act(async () => root.update(card({ flipped: true })));
    expect(faceOf(root, 'Front side')?.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(faceOf(root, 'Back side')?.props.importantForAccessibility).toBe('auto');
  });

  it('lets only the face that shows be pressed', async () => {
    const root = await render(card({ flipped: true }));
    expect(faceOf(root, 'Front side')?.props.pointerEvents).toBe('none');
    expect(faceOf(root, 'Back side')?.props.pointerEvents).toBe('auto');
  });

  it('draws the cards waiting underneath, at most two', async () => {
    const two = await render(card({ behind: 2 }));
    const none = await render(card({ behind: 0 }));
    const waiting = (r: ReactTestRenderer) => r.root.findAll((n) => n.props.pointerEvents === 'none' && typeof n.type !== 'string' && n.props.style && Array.isArray(n.props.style) && n.props.children === undefined).length;
    expect(waiting(two) - waiting(none)).toBe(2);
  });

  it('flies off when graded and shakes after a wrong pick, without throwing, with or without Reduce Motion', async () => {
    for (const calm of [false, true]) {
      const root = await render(card({ calm }));
      await act(async () => root.update(card({ calm, shake: true })));
      await act(async () => root.update(card({ calm, shake: true, flipped: true, glow: true })));
      await act(async () => root.update(card({ calm, flipped: true, leaving: 'easy' })));
      expect(root.root.findAll((n) => n.props.children === 'Back side').length).toBeGreaterThan(0);
    }
  });
});

describe('the reward after a right answer', () => {
  it('bursts 18 pieces of confetti, hidden from the screen reader', async () => {
    const root = await render(<Confetti />);
    const layer = root.root.findAll((n) => n.props.importantForAccessibility === 'no-hide-descendants')[0];
    expect(layer).toBeDefined();
    expect(layer.findAll((n) => typeof n.type !== 'string' && n.props.dx !== undefined).length).toBe(18);
  });

  it('says whether the answer was right, and shows the XP only when there is some', async () => {
    const yes = JSON.stringify((await render(<Verdict right title="Correct!" sub="You remembered it." xp={3} shown calm={false} />)).toJSON());
    expect(yes).toContain('Correct!');
    expect(yes).toContain('+3 XP');
    const no = JSON.stringify((await render(<Verdict right={false} title="Not quite" sub="This card comes back soon." xp={0} shown calm />)).toJSON());
    expect(no).toContain('This card comes back soon.');
    expect(no).not.toContain('XP');
  });
});

describe('swipe to grade', () => {
  const stamps = { good: { label: 'Good', art: 1, color: '#2741D9' }, easy: { label: 'Easy', art: 1, color: '#04694B' } };

  it('shows the grade stamps only once the card is turned over', async () => {
    const front = await render(card({ swipe: { stamps, onSwipe: () => undefined } }));
    expect(JSON.stringify(front.toJSON())).not.toContain('Good');
    const back = await render(card({ flipped: true, swipe: { stamps, onSwipe: () => undefined } }));
    const json = JSON.stringify(back.toJSON());
    expect(json).toContain('Good');
    expect(json).toContain('Easy');
    expect(json).not.toContain('Again');
  });
});

describe('the end of the deck', () => {
  it('says the deck is cleared, what was remembered, the XP and when the cards come back', async () => {
    const root = await render(<DeckCleared calm title="Deck cleared!" line="You remembered 3 of 4." xp={9} forecastTitle="When they come back" forecastNote="Just in time." forecast={[{ day: 'Tomorrow', cards: '3 cards', n: 3 }, { day: 'In 3 days', cards: '1 card', n: 1 }]} />);
    const json = JSON.stringify(root.toJSON());
    for (const text of ['Deck cleared!', 'You remembered 3 of 4.', '+9 XP', 'When they come back']) expect(json).toContain(text);
    expect(root.root.findAll((n) => n.props.accessibilityLabel === 'Tomorrow: 3 cards').length).toBeGreaterThan(0);
    // The busiest day fills its bar; the others are a share of it.
    expect(json).toContain('"width":"100%"');
    expect(json).toContain('"width":"33%"');
  });

  it('draws one progress segment per card, labelled for the screen reader', async () => {
    const root = await render(<ShimmerSegs calm={false} items={['ok', 'no', 'now', 'off']} accessibilityLabel="Card 3 of 4" />);
    const bar = root.root.findAll((n) => n.props.accessibilityLabel === 'Card 3 of 4')[0];
    expect(bar.findAll((n) => typeof n.type === 'string' && n.props.style?.height === 10).length).toBe(4);
  });
});
