import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { images } from '@/assets';
import { Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { useLab } from '@/components/studytools/lab';
import { ToolSearchResults } from '@/components/studytools/ToolSearch';
import { Head, LinkRow, ToolPage, useFirstToday } from '@/components/tools/ToolKit';
import { QuestCard } from '@/components/tools/Quests';
import { ToolWall } from '@/components/tools/ToolWall';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { MAX_TRIAL_XP, questsFinished, rankName, TRIAL_LENGTH } from '@/studytools/game/lab';
import { labRankArt } from '@/studytools/game/rank-art';
import { useLabStore } from '@/studytools/game/store';
import { getTool, type ToolId } from '@/studytools/tools';
import { FONT_SCALE_CAP } from '@/theme';

/**
 * The tool wall (canvas "BoshPlus Study Tools redesign"): nine tools on hooks, the Daily Trial and today's quests under them, and
 * one search box that finds a tool, an element or a formula and also works out a sum.
 */
export default function StudyToolsHome() {
  const router = useRouter();
  const t = useT();
  const p = kp();
  const s = soft();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const opened = useLabStore((x) => x.toolsOpened);
  const { rank, day, quests } = useLab();
  const first = useFirstToday('wall');
  const rankWord = rankName(rank.index, t);
  const open = (id: ToolId) => router.push(getTool(id)!.href);
  const leave = () => {
    setQuery('');
    setSearching(false);
  };

  if (searching) {
    return (
      <ToolPage
        title={t('tl.wall.title')}
        onBack={leave}
        backLabel={t('tl.back')}
        head={
          <Row gap={8} style={{ flex: 1, height: 48, borderRadius: 16, paddingHorizontal: 12, backgroundColor: p.card, borderWidth: 2, borderColor: '#7c4dff', marginBottom: 3 }}>
            <Ms name="search" size={22} color={s.ink} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={setQuery}
              placeholder={t('tl.wall.search')}
              placeholderTextColor={p.sub}
              accessibilityLabel={t('tl.wall.search')}
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="search"
              maxLength={80}
              maxFontSizeMultiplier={FONT_SCALE_CAP.input}
              style={{ flex: 1, minWidth: 0, color: p.text, fontFamily: 'NunitoSans_800ExtraBold', fontSize: 17, paddingVertical: 0 }}
            />
            {query ? (
              <Pressable accessibilityRole="button" accessibilityLabel={t('tl.clearSearch')} hitSlop={10} onPress={() => setQuery('')}>
                <Ms name="cancel" size={22} color={p.sub} />
              </Pressable>
            ) : null}
          </Row>
        }
      >
        {query.trim() ? <ToolSearchResults query={query} /> : null}
      </ToolPage>
    );
  }

  return (
    <ToolPage
      title={t('tl.wall.title')}
      fallback="/(tabs)/profile"
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('tl.wall.rankA11y', { rank: rankWord })}
          hitSlop={4}
          onPress={() => {
            haptic.tap();
            router.push('/study-tools/lab');
          }}
          style={{ marginBottom: 3 }}
        >
          {({ pressed }) => (
            <View style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.card }, pressed ? { transform: [{ translateY: 3 }] } : { boxShadow: `0 3px 0 0 ${s.lip}` }]}>
              <Image source={labRankArt(rank.rank.name) ?? images.mascotAvatar} contentFit="contain" style={{ width: 36, height: 36 }} accessible={false} accessibilityIgnoresInvertColors />
            </View>
          )}
        </Pressable>
      }
    >
      <Col gap={18}>
        <Pressable accessibilityRole="search" accessibilityLabel={t('tl.wall.search')} onPress={() => setSearching(true)} style={{ minHeight: 50, borderRadius: 17, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: p.card, marginBottom: 4, boxShadow: `0 4px 0 0 ${s.lip}` }}>
          <Ms name="search" size={22} color={s.ink} />
          <T size={16} lh={21} w="700" color={p.sub} numberOfLines={1} style={{ flex: 1 }}>
            {t('tl.wall.search')}
          </T>
        </Pressable>
        <ToolWall opened={opened} first={first} onOpen={open} />
        <LinkRow
          art="daily-trial"
          title={t('tl.wall.trial')}
          note={day.trialDone ? t('tl.wall.trialDone', { n: day.trialScore, total: TRIAL_LENGTH }) : t('tl.wall.trialNote', { n: TRIAL_LENGTH, xp: MAX_TRIAL_XP })}
          onPress={() => router.push('/study-tools/trial')}
        />
        <Col gap={8}>
          <Head title={t('tl.wall.quests')} right={t('tl.nOf', { n: questsFinished(day, quests), total: quests.length })} />
          <QuestCard day={day} quests={quests} onOpen={(q) => router.push(q.href)} />
        </Col>
        <LinkRow
          picture={<Image source={images.tutorAvatar} contentFit="contain" style={{ width: 46, height: 46 }} accessible={false} accessibilityIgnoresInvertColors />}
          title={t('tl.wall.unsure')}
          note={t('tl.wall.unsureNote')}
          onPress={() => router.push('/tutor')}
        />
      </Col>
    </ToolPage>
  );
}
