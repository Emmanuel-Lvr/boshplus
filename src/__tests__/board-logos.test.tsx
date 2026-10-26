import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Image } from 'expo-image';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ACADEMIC_PATHS } from '@/academic';
import LearningPathScreen from '@/app/(auth)/path';
import { boardLogos } from '@/assets';
import { FAMILY_LOGO, PATH_LOGO } from '@/components/onboarding/boardLogos';

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn(), error: jest.fn() } }));

const mounted: ReactTestRenderer[] = [];
afterEach(() => {
  mounted.splice(0).forEach((r) => act(() => r.unmount()));
});

describe('exam board logos', () => {
  it('puts the GCE Board logo on the GCE card and the MINESUP logo on HND and BTS', () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<LearningPathScreen />);
    });
    mounted.push(r);
    const labelled = (label: string) => r.root.findAllByType(Image).filter((n) => n.props.accessibilityLabel === label);
    expect(labelled('Cameroon GCE Board logo')).toHaveLength(1);
    expect(labelled('Ministry of Higher Education (MINESUP) logo')).toHaveLength(2);
  });

  it('has a board for every exam family and academic path', () => {
    expect(FAMILY_LOGO.gce.source).toBe(boardLogos.cgceb);
    expect([FAMILY_LOGO.hnd.source, FAMILY_LOGO.bts.source]).toEqual([boardLogos.minesup, boardLogos.minesup]);
    for (const p of ACADEMIC_PATHS) expect(PATH_LOGO[p].source).toBe(p.startsWith('GCE') ? boardLogos.cgceb : boardLogos.minesup);
  });
});
