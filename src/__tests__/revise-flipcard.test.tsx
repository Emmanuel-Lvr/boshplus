import { describe, expect, it } from '@jest/globals';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { DeckCleared, ShimmerSegs } from '@/components/revise/DeckParts';
import { Confetti, FlipCard, OlliePop, Verdict, XpFloat } from '@/components/revise/FlipCard';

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

  it('shows the XP a card earns and Ollie cheering or wincing', async () => {
    const xp = await render(<XpFloat xp={3} calm={false} />);
    expect(JSON.stringify(xp.toJSON())).toContain('+3 XP');
    const cheer = await render(<OlliePop right calm={false} />);
    expect(cheer.root.findAll((n) => n.props.accessibilityLabel === 'Ollie cheering').length).toBeGreaterThan(0);
    const wince = await render(<OlliePop right={false} calm />);
    expect(wince.root.findAll((n) => n.props.accessibilityLabel === 'Ollie wincing kindly').length).toBeGreaterThan(0);
  });

  it('says whether the answer was right', async () => {
    const yes = await render(<Verdict right title="Correct!" />);
    expect(JSON.stringify(yes.toJSON())).toContain('Correct!');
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
  it('says the deck is cleared, what was remembered and the XP, and goes on to the summary', async () => {
    let went = 0;
    const root = await render(<DeckCleared calm title="Deck cleared!" line="3 of 4 remembered." xp={9} continueLabel="Continue" onContinue={() => went++} />);
    const json = JSON.stringify(root.toJSON());
    expect(json).toContain('Deck cleared!');
    expect(json).toContain('3 of 4 remembered.');
    expect(json).toContain('+9 XP');
    const button = root.root.findAll((n) => n.props.accessibilityLabel === 'Continue' && typeof n.props.onPress === 'function')[0];
    await act(async () => button.props.onPress());
    expect(went).toBe(1);
  });

  it('draws one progress segment per card, labelled for the screen reader', async () => {
    const root = await render(<ShimmerSegs calm={false} items={['ok', 'no', 'now', 'off']} accessibilityLabel="Card 3 of 4" />);
    const bar = root.root.findAll((n) => n.props.accessibilityLabel === 'Card 3 of 4')[0];
    expect(bar.findAll((n) => typeof n.type === 'string' && n.props.style?.height === 10).length).toBe(4);
  });
});
