import { beforeEach, describe, expect, it } from '@jest/globals';
import { existsSync } from 'fs';

import { AVATARS, avatarImage, DEFAULT_AVATAR, isAvatarId } from '@/avatars';
import { STRINGS } from '@/i18n/strings';
import { useUserStore } from '@/store/user';
import { storeAdapters, wipeLocalAccountData } from '@/sync/documents';

const profile = () => storeAdapters().find((a) => a.key === 'profile')!;

beforeEach(() => wipeLocalAccountData());

describe('the avatars', () => {
  it('are twenty-four, each with a picture on disk and a name in English and French', () => {
    expect(AVATARS).toHaveLength(24);
    expect(new Set(AVATARS.map((a) => a.id)).size).toBe(24);
    for (const a of AVATARS) {
      expect(existsSync(`assets/images/avatars/avatar-${a.id}.jpg`)).toBe(true);
      expect(STRINGS.en[`avatar.${a.id}` as keyof typeof STRINGS.en]).toBeTruthy();
      expect(STRINGS.fr[`avatar.${a.id}` as keyof typeof STRINGS.fr]).toBeTruthy();
    }
  });

  it('start as Professor Ollie, and an unknown or missing id falls back to him', () => {
    expect(useUserStore.getState().avatar).toBeNull();
    expect(DEFAULT_AVATAR).toBe('ollie');
    expect(avatarImage(null)).toBe(AVATARS[0].image);
    expect(avatarImage('not-an-avatar')).toBe(AVATARS[0].image);
    expect(avatarImage('coder')).toBe(AVATARS.find((a) => a.id === 'coder')!.image);
    expect(isAvatarId('coder')).toBe(true);
    expect(isAvatarId('scientist!')).toBe(false);
    expect(isAvatarId(7)).toBe(false);
  });

  it('are kept in the account with the name, and a picture this build does not know is ignored', () => {
    useUserStore.getState().setAvatar('astronaut');
    expect(profile().read()).toMatchObject({ avatar: 'astronaut' });

    wipeLocalAccountData();
    profile().apply({ name: 'Amina', avatar: 'champion' });
    expect(useUserStore.getState().avatar).toBe('champion');

    profile().apply({ name: 'Amina', avatar: 'from-a-newer-app' });
    expect(useUserStore.getState().avatar).toBe('champion');
  });

  it('go when the account is wiped from the phone, so the next student starts with Ollie', () => {
    useUserStore.getState().setAvatar('artist');
    wipeLocalAccountData();
    expect(useUserStore.getState().avatar).toBeNull();
  });

  it('merge like the name: this phone\'s change wins over an older copy in the account', () => {
    const a = profile();
    const base = { name: 'Amina', avatar: 'ollie', academic: null };
    const merged = a.merge(base, { ...base, avatar: 'scientist' }, { ...base });
    expect(merged.avatar).toBe('scientist');
  });
});
