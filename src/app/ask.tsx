import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Modal, Pressable, TextInput, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { images } from '@/assets';
import { freshAt, POST_DONE, PostCheckOverlay } from '@/components/community/CommunityMoments';
import { TopicTag } from '@/components/community/parts';
import { SectionLabel, SquareHeader, TopicArt } from '@/components/community/Square';
import { Btn, K, Ms, Note, Rise, T, kp } from '@/components/kit';
import { Screen } from '@/components/layout/Screen';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { communityApi, messageOf } from '@/community/api';
import { contactExcerpt, findContact, type ContactFinding } from '@/community/contact';
import { useForumSignal } from '@/community/signal';
import { GENERAL, PAPERS, topicChoices } from '@/community/topics';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useSheetSound } from '@/hooks/use-sound';
import { useT, type StringKey } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { offerPushAfterAsking } from '@/push';
import { useAcademicPath, useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { fontFamilyForWeight } from '@/theme';

const TITLE_MIN = 5;
const TITLE_MAX = 140;
const BODY_MAX = 2000;

/** Board 4: the safety check kept the post back. Ollie says why, shows the part it stopped (hidden), and the way back to editing. */
function KeptPrivateSheet({ blocked, onEdit }: { blocked: { message: string; finding: ContactFinding | null } | null; onEdit: () => void }) {
  const t = useT();
  const p = kp();
  const insets = useSafeAreaInsets();
  useSheetSound(blocked !== null);
  const f = blocked?.finding ?? null;
  const piece = f ? contactExcerpt(f) : null;
  return (
    <Modal visible={blocked !== null} transparent animationType="fade" onRequestClose={onEdit} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(25,25,48,0.45)' }}>
        <View accessibilityViewIsModal accessibilityLabel={t('sq.privateTitle')} style={{ alignItems: 'center', gap: 12, paddingTop: 10, paddingHorizontal: 20, paddingBottom: insets.bottom + 20, borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: p.bg }}>
          <View style={{ width: 44, height: 5, borderRadius: 999, backgroundColor: p.field }} />
          <View>
            <Image source={images.thinking} contentFit="contain" style={{ width: 128, height: 128 }} accessibilityLabel="Professor Ollie thinking" />
            <ArtIcon name="icon-safe" size={52} style={{ position: 'absolute', right: -16, bottom: 4 }} />
          </View>
          <T w="900" size={24} lh={30} center accessibilityRole="header">
            {t('sq.privateTitle')}
          </T>
          <T size={15} lh={22} color={p.sub} center>
            {f ? `${t(`sq.has.${f.kind}` as StringKey)} ${t('sq.keepSafe')}` : (blocked?.message ?? '')}
          </T>
          {piece ? (
            <View style={{ alignSelf: 'stretch', paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, backgroundColor: p.card, borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.field }}>
              <T size={14} lh={20} color={p.sub}>
                {piece.before}
                <T w="900" size={14} lh={20} color={p.goldInk} style={{ backgroundColor: p.goldBg }}>
                  {`\u2009${piece.masked}\u2009`}
                </T>
                {piece.after}
              </T>
            </View>
          ) : null}
          <View style={{ alignSelf: 'stretch', marginTop: 4 }}>
            <Btn icon="edit" label={t('sq.editPost')} onPress={onEdit} />
          </View>
          {f ? (
            <T size={13} lh={18} color={p.sub} center>
              {t('sq.answersHere')}
            </T>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

/** A topic as a tile in the "What is it about?" grid: its picture and its name. */
function TopicTile({ id, label, on, onPress }: { id: string; label: string; on: boolean; onPress: () => void }) {
  const p = kp();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={{ width: '31.5%', flexGrow: 1, alignItems: 'center', gap: 2, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 16, borderWidth: on ? 2 : 1.5, borderColor: on ? K.blue : p.line, backgroundColor: on ? p.tint : p.card }}
    >
      <TopicArt topic={id} size={34} />
      <T w={on ? '900' : '800'} size={12} lh={16} color={on ? p.primary : p.text} numberOfLines={1} center>
        {label}
      </T>
    </Pressable>
  );
}

export default function AskScreen() {
  const router = useRouter();
  const t = useT();
  const path = useAcademicPath();
  const mine = useAcademicStore((s) => s.profile?.subjects);
  const name = useUserStore((s) => s.name);
  const keyboard = useKeyboardHeight();
  const bump = useForumSignal((s) => s.bump);
  // Opened from a subject with no questions yet ("Ask the first question"), that subject comes chosen.
  const { topic: preset } = useLocalSearchParams<{ topic?: string }>();

  const topics = useMemo(() => topicChoices(path, mine), [path, mine]);
  // The student's own first subject is the likeliest topic; otherwise "General".
  const [topic, setTopic] = useState(() =>
    preset && topics.some((x) => x.id === preset) ? preset : mine?.length ? (topics.find((x) => mine.includes(x.id))?.id ?? 'general') : 'general',
  );
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [blocked, setBlocked] = useState<{ message: string; finding: ContactFinding | null } | null>(null);
  const [focus, setFocus] = useState<'title' | 'body' | null>(null);
  // The design's six tiles: the student's own subjects, then Past papers and General. The rest wait behind "More topics".
  const [allTopics, setAllTopics] = useState(false);
  const shortList = [...topics.filter((x) => mine?.includes(x.id)).slice(0, 4), ...topics.filter((x) => x.id === PAPERS || x.id === GENERAL)];
  const shownTopics = allTopics ? topics : [...shortList, ...topics.filter((x) => x.id === topic && !shortList.includes(x))];
  const hiddenCount = topics.length - shownTopics.length;
  // Board D: Ollie's check on screen while the server reads the question; `passed` once it said yes.
  const calm = useReducedMotion();
  const [check, setCheck] = useState<{ passed: number | null } | null>(null);

  const canPost = title.trim().length >= TITLE_MIN && !busy;

  async function submit() {
    if (!canPost) return;
    // The safety check reads the post with an AI, so the student has to have agreed to that.
    if (!(await ensureAiConsent())) {
      setProblem(t('ask.consent'));
      return;
    }
    setBusy(true);
    setProblem(null);
    if (!calm) setCheck({ passed: null });
    try {
      const post = await communityApi.ask({ path, topic, title: title.trim(), body: body.trim(), name });
      playEvent('message.send');
      bump();
      // They are waiting for an answer: now is the moment to offer phone alerts (shown once, and never when alerts are off).
      void offerPushAfterAsking();
      const open = () => router.replace({ pathname: '/discussion', params: { id: post.id } });
      if (calm) open();
      else {
        // The rules tick on, the question flies off and "Posted!" shows; then its discussion opens.
        const passed = freshAt(0);
        setCheck({ passed });
        setTimeout(open, passed + POST_DONE);
      }
    } catch (e) {
      setCheck(null);
      playEvent('action.failed');
      if ((e as { blocked?: boolean } | null)?.blocked) {
        // The same fixed rules the server used point at the contact detail, when that is why.
        const reason = (e as { reason?: string }).reason;
        setBlocked({ message: messageOf(e), finding: reason === 'contact' ? (findContact(`${title}\n${body}`) ?? null) : null });
      } else setProblem(messageOf(e));
      setBusy(false);
    }
  }

  const p = kp();
  const field = (on: boolean) => ({ borderRadius: 16, borderWidth: 2, borderColor: on ? K.blue : p.line, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${on ? '#bbc3ff' : p.line}`, paddingHorizontal: 14, fontSize: 15, color: p.text });
  return (
    <View style={{ flex: 1 }}>
      <Screen
        tabBar={false}
        footerOffset={keyboard}
        footerBackground={p.bg}
        footerShadow="none"
        footer={
          <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 }}>
            {problem ? (
              <Note icon="info" iconColor={K.rose}>
                {problem}
              </Note>
            ) : null}
            <Btn tone={canPost ? 'primary' : 'off'} icon="send" label={busy ? t('ask.checking') : t('sq.postBtn')} disabled={!canPost} onPress={() => void submit()} />
          </View>
        }
      >
        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 12 }}>
          <SquareHeader close title={t('sq.askTitle')} onBack={() => (router.canGoBack() ? router.back() : router.replace('/community' as never))} />

          <Rise>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Image source={images.hint} contentFit="contain" style={{ width: 84, height: 84 }} accessibilityLabel="Professor Ollie with a tip" />
              <View style={{ flex: 1, paddingVertical: 10, paddingHorizontal: 14, borderTopLeftRadius: 18, borderTopRightRadius: 18, borderBottomRightRadius: 18, borderBottomLeftRadius: 4, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}>
                <T w="700" size={14} lh={20}>
                  {t('sq.askTip')}
                </T>
              </View>
            </View>
          </Rise>

          <SectionLabel>{t('sq.about')}</SectionLabel>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('sq.about')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {shownTopics.map((tp) => (
              <TopicTile key={tp.id} id={tp.id} label={tp.label} on={topic === tp.id} onPress={() => setTopic(tp.id)} />
            ))}
            {hiddenCount > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('sq.moreTopics')}
                onPress={() => {
                  haptic.select();
                  setAllTopics(true);
                }}
                style={{ width: '31.5%', alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 16, borderWidth: 1.5, borderStyle: 'dashed', borderColor: p.field, backgroundColor: p.card }}
              >
                <Ms name="add_circle" size={34} color={p.primary} />
                <T w="800" size={12} lh={16} color={p.primary} numberOfLines={1} center>
                  {t('sq.moreTopics')}
                </T>
              </Pressable>
            ) : null}
          </View>

          <View style={{ gap: 6 }}>
            <T w="800" size={13} lh={17} color={p.sub}>
              {t('sq.oneLine')}
            </T>
            <TextInput
              value={title}
              onChangeText={(text) => {
                setTitle(text);
                setProblem(null);
              }}
              onFocus={() => setFocus('title')}
              onBlur={() => setFocus(null)}
              maxLength={TITLE_MAX}
              multiline
              editable={!busy}
              accessibilityLabel={t('sq.oneLine')}
              placeholder={t('ask.questionPlaceholder')}
              placeholderTextColor={p.mute}
              style={[field(focus === 'title'), { minHeight: 50, paddingTop: 13, paddingBottom: 13, fontFamily: fontFamilyForWeight('700'), lineHeight: 20 }]}
            />
          </View>
          <View style={{ gap: 6 }}>
            <T w="800" size={13} lh={17} color={p.sub}>
              {t('sq.tried')}
            </T>
            <TextInput
              value={body}
              onChangeText={(text) => {
                setBody(text);
                setProblem(null);
              }}
              onFocus={() => setFocus('body')}
              onBlur={() => setFocus(null)}
              maxLength={BODY_MAX}
              multiline
              editable={!busy}
              accessibilityLabel={t('sq.tried')}
              placeholder={t('ask.detailsPlaceholder')}
              placeholderTextColor={p.mute}
              style={[field(focus === 'body'), { minHeight: 90, paddingTop: 12, paddingBottom: 12, fontFamily: fontFamilyForWeight('600'), lineHeight: 21, textAlignVertical: 'top' }]}
            />
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: p.halo }}>
            <ArtIcon name="icon-safe" size={30} />
            <T size={12} lh={17} color={p.sub} style={{ flex: 1 }}>
              {t('sq.safety')}
            </T>
          </View>
        </View>
      </Screen>
      {check ? <PostCheckOverlay tag={<TopicTag topic={topic} />} title={title.trim()} body={body.trim()} passed={check.passed} /> : null}
      <KeptPrivateSheet blocked={blocked} onEdit={() => setBlocked(null)} />
    </View>
  );
}
