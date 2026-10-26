import { afterEach, describe, expect, it } from '@jest/globals';
import { Text as RNText } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { Pill } from '@/components/ui/Pill';
import { Text } from '@/components/ui/Text';
import { FONT_SCALE_CAP, typography, type TypographyVariant } from '@/theme';

const mounted: ReactTestRenderer[] = [];
const render = (element: React.ReactElement) => {
  let r!: ReactTestRenderer;
  act(() => {
    r = create(element);
  });
  mounted.push(r);
  return r;
};
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});
const nativeText = (r: ReactTestRenderer) => r.root.findByType(RNText);

describe('font scaling', () => {
  it('gives every text style a limit, and never turns scaling off', () => {
    for (const variant of Object.keys(typography) as TypographyVariant[]) {
      const cap = FONT_SCALE_CAP[variant];
      expect(cap).toBeGreaterThanOrEqual(1.1);
      const r = render(<Text variant={variant}>Hello</Text>);
      expect(nativeText(r).props.maxFontSizeMultiplier).toBe(cap);
      expect(nativeText(r).props.allowFontScaling).not.toBe(false);
    }
  });

  it('lets reading text grow the most and big headings the least', () => {
    expect(FONT_SCALE_CAP['body-md']).toBeGreaterThan(FONT_SCALE_CAP['headline-md']);
    expect(FONT_SCALE_CAP['headline-md']).toBeGreaterThan(FONT_SCALE_CAP['display-hero']);
    // A 40 px number stays under 45 px at any phone setting; body text still reaches 1.4x.
    expect(typography['display-hero'].size * FONT_SCALE_CAP['display-hero']).toBeLessThan(45);
    expect(FONT_SCALE_CAP['body-sm']).toBeGreaterThanOrEqual(1.4);
  });

  it('lets a screen set its own limit for a compact spot', () => {
    const r = render(
      <Text variant="label-sm" maxFontSizeMultiplier={1}>
        Fixed
      </Text>,
    );
    expect(nativeText(r).props.maxFontSizeMultiplier).toBe(1);
  });

  it('keeps a pill on one line, so a long tag ends in an ellipsis instead of spilling out of its card', () => {
    const r = render(<Pill label="Study plan · Mathematics" uppercase />);
    expect(nativeText(r).props.numberOfLines).toBe(1);
  });
});
