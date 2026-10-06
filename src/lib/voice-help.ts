import { Platform } from 'react-native';

import type { StringKey } from '@/i18n';

/** How to get a more natural voice on this kind of phone (the steps are different on iPhone and Android). */
export const voiceHowKey: StringKey = Platform.OS === 'ios' ? 'voice.howIos' : 'voice.howAndroid';
