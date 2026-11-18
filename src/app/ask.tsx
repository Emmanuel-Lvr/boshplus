import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { View } from 'react-native';
import { subjectArt } from '@/academic/subject-art';
import { images } from '@/assets';
import { getSubject } from '@/academic';

import { Screen } from '@/components/layout/Screen';
import { BackBar } from '@/components/community/parts';
import { Btn, Chip, Col, Field, K, KCard, Ms, Note, Rise, Row, T, kp } from '@/components/kit';
import { communityApi, messageOf } from '@/community/api';
import { useForumSignal } from '@/community/signal';
import { GENERAL, PAPERS, topicChoices } from '@/community/topics';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useT, type StringKey } from '@/i18n';
import { ensureAiConsent } from '@/lib/consent';
import { playEvent } from '@/lib/sounds';
import { offerPushAfterAsking } from '@/push';
import { useAcademicPath, useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';
import { glass } from '@/theme';

const TITLE_MIN = 5;
const TITLE_MAX = 140;
const BODY_MAX = 2000;

const RULES: StringKey[] = ['ask.rule1', 'ask.rule2', 'ask.rule3'];


export default function AskScreen() {
  const router = useRouter();
  const t = useT();
  const path = useAcademicPath();
  const mine = useAcademicStore((s) => s.profile?.subjects);
  const name = useUserStore((s) => s.name);
  const keyboard = useKeyboardHeight();
  const bump = useForumSignal((s) => s.bump);

  const topics = useMemo(() => topicChoices(path, mine), [path, mine]);
  // The student's own first subject is the likeliest topic; otherwise "General".
  const [topic, setTopic] = useState(() => (mine?.length ? (topics.find((t) => mine.includes(t.id))?.id ?? 'general') : 'general'));
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; blocked: boolean } | null>(null);

  const canPost = title.trim().length >= TITLE_MIN && !busy;

  async function submit() {
    if (!canPost) return;
    // The safety check reads the post with an AI, so the student has to have agreed to that.
    if (!(await ensureAiConsent())) {
      setProblem({ message: t('ask.consent'), blocked: false });
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const post = await communityApi.ask({ path, topic, title: title.trim(), body: body.trim(), name });
      playEvent('message.send');
      bump();
      // They are waiting for an answer: now is the moment to offer phone alerts (shown once, and never when alerts are off).
      void offerPushAfterAsking();
      router.replace({ pathname: '/discussion', params: { id: post.id } });
    } catch (e) {
      playEvent('action.failed');
      setProblem({ message: messageOf(e), blocked: !!(e as { blocked?: boolean } | null)?.blocked });
      setBusy(false);
    }
  }

  const p = kp();
  const iconOf = (id: string) => (id === GENERAL ? 'forum' : id === PAPERS ? 'description' : getSubject(id)?.icon);
  return (
    <Screen
      tabBar={false}
      headerPadding={8}
      header={<BackBar close title={t('ask.title')} />}
      footerOffset={keyboard}
      footerBlur
      footerBackground={glass(0.85)}
      footer={
        <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
          <Btn tone={canPost ? 'primary' : 'off'} label={busy ? t('ask.checking') : t('ask.post')} disabled={!canPost} onPress={() => void submit()} />
        </View>
      }
    >
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, gap: 16 }}>
        <Rise>
          <Row gap={12}>
            <Image source={images.thinking} contentFit="contain" style={{ width: 112, height: 70 }} accessibilityIgnoresInvertColors />
            <Col gap={2} f1>
              <T w="800">{t('ask.introTitle')}</T>
              <T k="sm" color={p.sub}>
                {t('ask.introBody')}
              </T>
            </Col>
          </Row>
        </Rise>

        <Col gap={8}>
          <T k="lbl">{t('ask.topic')}</T>
          <Row gap={8} wrap accessibilityRole="radiogroup" accessibilityLabel={t('ask.topic')}>
            {topics.map((tp) => (
              <Chip key={tp.id} label={tp.label} icon={iconOf(tp.id)} art={subjectArt(tp.id)} on={topic === tp.id} onPress={() => setTopic(tp.id)} />
            ))}
          </Row>
        </Col>

        <Col gap={8}>
          <Row between>
            <T k="lbl">{t('ask.question')}</T>
            <T k="tag" color={p.sub}>
              {title.length} / {TITLE_MAX}
            </T>
          </Row>
          <Field
            value={title}
            onChangeText={(text) => {
              setTitle(text);
              setProblem(null);
            }}
            maxLength={TITLE_MAX}
            multiline
            editable={!busy}
            accessibilityLabel={t('ask.question')}
            placeholder={t('ask.questionPlaceholder')}
          />
        </Col>

        <Col gap={8}>
          <Row between>
            <T k="lbl">{t('ask.details')}</T>
            <T k="tag" color={p.sub}>
              {body.length} / {BODY_MAX}
            </T>
          </Row>
          <Field
            value={body}
            onChangeText={(text) => {
              setBody(text);
              setProblem(null);
            }}
            maxLength={BODY_MAX}
            multiline
            editable={!busy}
            accessibilityLabel={t('ask.details')}
            placeholder={t('ask.detailsPlaceholder')}
            style={{ minHeight: 120 }}
          />
        </Col>

        {problem ? (
          <Note icon={problem.blocked ? 'report' : 'info'} iconColor={K.rose}>
            {problem.message}
          </Note>
        ) : null}

        <KCard tight bg={p.violetBg} borderColor={K.violet} lipColor={K.violet} onPress={() => router.push('/tutor')} accessibilityRole="button" accessibilityLabel={t('ask.tutorTitle')}>
          <Row gap={12}>
            <Image source={images.mascotAvatar} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
            <Col f1>
              <T w="800" color={p.violetInk}>
                {t('ask.tutorTitle')}
              </T>
              <T k="sm" color={p.sub}>
                {t('ask.tutorBody')}
              </T>
            </Col>
            <Ms name="arrow_forward" color={p.violetInk} />
          </Row>
        </KCard>

        <Note icon="shield" iconColor={p.primary}>
          <T k="sm" color={p.sub} style={{ flex: 1 }}>
            <T k="sm" w="800">
              {t('ask.safeTitle')}.
            </T>{' '}
            {RULES.map((r) => t(r)).join(' ')} {t('ask.safeNote')}
          </T>
        </Note>
      </View>
    </Screen>
  );
}
