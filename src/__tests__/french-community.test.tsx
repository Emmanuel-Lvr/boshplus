import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Linking } from 'react-native';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import PremiumScreen from '@/app/premium';
import { CommunityError, messageOf } from '@/community/api';
import { timeAgo } from '@/community/format';
import { feedFilters, topicLook } from '@/community/topics';
import { nudgeFor, timeLeft } from '@/league/format';
import { usePremiumStore } from '@/premium/store';
import { useSettingsStore } from '@/store/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/components/layout/Screen', () => ({ Screen: ({ header, children }: { header?: unknown; children?: unknown }) => <>{header as never}{children as never}</> }));
jest.mock('@/components/ui/motion', () => ({ Glow: () => null, Bounce: ({ children }: { children?: unknown }) => <>{children as never}</>, Pulse: ({ children }: { children?: unknown }) => <>{children as never}</> }));
jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() } }));
jest.mock('@/premium/refresh', () => ({ refreshPremium: async () => 'kept', usePremiumRefresh: () => undefined }));
jest.mock('@/sync/auth', () => ({ getAuthProvider: () => ({ userId: () => 'user_abc123', getToken: async () => 'tok' }), currentToken: async () => 'tok', onAuthChange: () => () => undefined }));

beforeEach(() => {
  useSettingsStore.setState({ language: 'fr' });
});
afterEach(() => {
  useSettingsStore.setState({ language: 'en' });
  usePremiumStore.getState().reset();
  jest.restoreAllMocks();
});

describe('French in the forum helpers', () => {
  const now = Date.parse('2026-10-09T12:00:00Z');
  const ago = (ms: number) => new Date(now - ms).toISOString();

  it('says how long ago in French', () => {
    expect(timeAgo(ago(5_000), now)).toBe("à l'instant");
    expect(timeAgo(ago(3 * 60_000), now)).toBe('il y a 3 min');
    expect(timeAgo(ago(5 * 3600_000), now)).toBe('il y a 5 h');
    expect(timeAgo(ago(2 * 86400_000), now)).toBe('il y a 2 j');
    expect(timeAgo(ago(10 * 86400_000), now)).toMatch(/^29 sept/);
  });

  it('names the topics in French', () => {
    expect(feedFilters('GCE_AL')[0].label).toBe('Tous les sujets');
    expect(topicLook('general').label).toBe('Général');
    expect(topicLook('papers').label).toBe("Sujets d'examen");
  });

  it('words the safety refusals in French from the reason code, and falls back to the server for an unknown one', () => {
    expect(messageOf(new CommunityError(422, 'blocked', 'English from the server', 'contact'))).toMatch(/numéros de téléphone/);
    expect(messageOf(new CommunityError(422, 'blocked', 'English from the server', 'self_harm'))).toMatch(/adulte en qui tu as confiance/);
    expect(messageOf(new CommunityError(422, 'blocked', 'English from the server', 'something_new'))).toBe('English from the server');
    expect(messageOf(new CommunityError(429, 'rate_limited', 'Slow down'))).toBe('Slow down');
    expect(messageOf(new Error('x'))).toBe('Une erreur est survenue. Réessaie.');
  });
});

describe('French in the league helpers', () => {
  const now = Date.parse('2026-10-09T12:00:00Z');
  const in_ = (ms: number) => new Date(now + ms).toISOString();

  it('counts down in French', () => {
    expect(timeLeft(in_(2 * 86400_000 + 5 * 3600_000 + 59 * 60_000), now)).toBe('Encore 2j 5h');
    expect(timeLeft(in_(34 * 60_000), now)).toBe('Encore 34m');
    expect(timeLeft(in_(20_000), now)).toBe('Se termine');
  });

  it('nudges in French', () => {
    const you = { name: 'Ada', level: 3, xp: 150, rank: 3, above: { rank: 2, name: 'Ben', xp: 200 } };
    expect(nudgeFor(you)).toBe('Plus que 51 XP pour dépasser Ben (#2) !');
    expect(nudgeFor({ ...you, rank: 1, above: null })).toBe('Tu es en première place. Continue !');
  });
});

describe('French on the Premium screen', () => {
  const mounted: ReactTestRenderer[] = [];
  const textOf = (node: ReactTestInstance | string): string => (typeof node === 'string' ? node : node.children.map(textOf).join(''));
  const render = () => {
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<PremiumScreen />);
    });
    mounted.push(r);
    return r;
  };
  afterEach(() => mounted.splice(0).forEach((r) => act(() => r.unmount())));

  it('speaks French, and only French, for a free student', () => {
    const text = textOf(render().root);
    expect(text).toContain("Premium n'est pas encore en vente");
    expect(text).toContain("Plus de sujets d'entraînement IA");
    expect(text).toContain('Téléchargements PDF');
    expect(text).toContain('Gratuit pour tous');
    for (const english of ['not on sale yet', 'What Premium includes', 'Free for everyone', 'Ask for early access']) expect(text).not.toContain(english);
  });

  it('shows the end date in French for a student who has Premium', () => {
    usePremiumStore.getState().setFromServer({ premium: true, source: 'manual', expiresAt: '2099-03-04T00:00:00Z' });
    const text = textOf(render().root);
    expect(text).toContain('Tu as Premium');
    expect(text).toMatch(/Actif jusqu'au 4 mars 2099\./);
  });

  it('writes the early-access e-mail in French, with the account id', () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    const r = render();
    const button = r.root.findAll((n) => typeof n.props.onPress === 'function' && textOf(n).includes('Demander un accès anticipé'), { deep: true })[0];
    act(() => button.props.onPress());
    const url = decodeURIComponent(String(open.mock.calls[0][0]));
    expect(url).toContain('Accès anticipé BoshPlus Premium');
    expect(url).toContain('Bonjour BoshPlus');
    expect(url).toContain('Mon identifiant de compte : user_abc123');
  });
});
