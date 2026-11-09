import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';

import { looksLikeCameroonMobile, MomoPay } from '@/components/premium/MomoPay';
import { CommunityError } from '@/community/api';
import type { PayApi, PayStatus } from '@/premium/pay';
import { usePremiumStore } from '@/premium/store';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock('@/lib/haptics', () => ({ haptic: { tap: jest.fn(), select: jest.fn(), warning: jest.fn(), success: jest.fn() } }));
jest.mock('@/premium/refresh', () => ({ refreshPremium: jest.fn(async () => 'updated') }));

const texts = (n: ReactTestInstance): string =>
  n.children.map((c) => (typeof c === 'string' ? c : texts(c))).join('');
const allText = (r: ReactTestRenderer) => texts(r.root);
const press = (r: ReactTestRenderer, label: string) => {
  const hit = r.root.findAll((n) => typeof n.props.onPress === 'function' && texts(n).includes(label)).at(-1);
  if (!hit) throw new Error(`no button "${label}"`);
  return act(async () => hit.props.onPress());
};
const type = (r: ReactTestRenderer, value: string) => {
  const field = r.root.findAll((n) => n.props.accessibilityLabel === 'Mobile money number' && typeof n.props.onChangeText === 'function')[0];
  act(() => field.props.onChangeText(value));
};

function fakeApi(results: PayStatus[]) {
  const api = {
    offer: jest.fn(async () => ({ available: true as const, amount: 2000, currency: 'XAF', days: 30 })),
    start: jest.fn(async (_phone: string, _provider: 'mtn' | 'orange') => ({ depositId: 'dep-1' })),
    check: jest.fn(async (_id: string) => results.shift() ?? ({ status: 'pending' } as PayStatus)),
  };
  return api satisfies PayApi;
}

beforeEach(() => {
  jest.useFakeTimers();
  usePremiumStore.getState().reset();
});
afterEach(() => {
  jest.useRealTimers();
});

describe('looksLikeCameroonMobile', () => {
  it('takes the ways people write a Cameroon mobile number, and nothing else', () => {
    for (const v of ['677123456', '6 77 12 34 56', '+237 677 12 34 56', '00237677123456', '6.77.12.34.56']) expect(looksLikeCameroonMobile(v)).toBe(true);
    for (const v of ['77123456', '577123456', '+33612345678', '']) expect(looksLikeCameroonMobile(v)).toBe(false);
  });
});

describe('MomoPay', () => {
  it('shows the server\'s price and asks for a valid number before anything is sent', async () => {
    const api = fakeApi([]);
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<MomoPay amount={2000} days={30} api={api} />);
    });
    expect(allText(r)).toContain('2 000 FCFA for 30 days');
    type(r, '12345');
    await press(r, 'Pay 2 000 FCFA');
    expect(allText(r)).toContain('Enter a Cameroon mobile number');
    expect(api.start).not.toHaveBeenCalled();
  });

  it('starts the payment, waits for the approval, then switches Premium on', async () => {
    const api = fakeApi([{ status: 'pending' }, { status: 'completed', premium: { premium: true, source: 'payment', expiresAt: '2027-01-01T00:00:00.000Z' } }]);
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<MomoPay amount={2000} days={30} api={api} />);
    });
    await press(r, 'Orange Money');
    type(r, '6 99 00 00 00');
    await press(r, 'Pay 2 000 FCFA');
    expect(api.start).toHaveBeenCalledWith('6 99 00 00 00', 'orange');
    expect(allText(r)).toContain('Approve on your phone');
    expect(allText(r)).toContain('Orange Money');

    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(allText(r)).toContain('Approve on your phone');
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(allText(r)).toContain('Payment received');
    expect(usePremiumStore.getState().premium).toBe(true);
    expect(api.check).toHaveBeenCalledWith('dep-1');
  });

  it('explains a failed payment and lets the student try again', async () => {
    const api = fakeApi([{ status: 'failed', reason: 'INSUFFICIENT_BALANCE' }]);
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<MomoPay amount={2000} days={30} api={api} />);
    });
    type(r, '677123456');
    await press(r, 'Pay 2 000 FCFA');
    await act(async () => {
      jest.advanceTimersByTime(4000);
    });
    expect(allText(r)).toContain('not enough money');
    await press(r, 'Try again');
    expect(allText(r)).toContain('Pay 2 000 FCFA');
    expect(usePremiumStore.getState().premium).toBe(false);
  });

  it('says so when the phone is offline', async () => {
    const api = fakeApi([]);
    api.start.mockImplementation(async () => {
      throw new CommunityError(0, 'offline', 'Could not reach the server.');
    });
    let r!: ReactTestRenderer;
    act(() => {
      r = create(<MomoPay amount={2000} days={30} api={api} />);
    });
    type(r, '677123456');
    await press(r, 'Pay 2 000 FCFA');
    expect(allText(r)).toContain('You are offline');
  });
});
