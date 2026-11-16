import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Image } from 'expo-image';
import { Pressable, Share, View } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Grid, Hero, IconBtn, Ico, K, KCard, KPill, LinkBtn, Ms, Pop, Row, Sect, T, kp, tint } from '@/components/kit';
import { EmptyState, MathView, ToolScreen, useCopy, useToolUsed } from '@/components/studytools/parts';
import { openTutorWith } from '@/lib/tutor-handoff';
import { FORMULAS, getFormula } from '@/studytools/formulas/data';
import { toPlainText } from '@/studytools/formulas/markup';
import { SUBJECT_LABEL } from '@/studytools/formulas/types';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';

export default function FormulaScreen() {
  useToolUsed('formulas');
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const formula = getFormula(id ?? '');
  const favorite = useStudyToolsStore((s) => (formula ? s.favoriteFormulas.includes(formula.id) : false));
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteFormula);
  const markViewed = useStudyToolsStore((s) => s.markFormulaViewed);
  const { copied, copy } = useCopy();

  // New or not is decided before the visit is recorded, so the "New" pop shows on the first read only.
  const isNew = useMemo(() => formula !== undefined && !useLabStore.getState().seenFormulas.includes(formula.id), [formula]);
  useEffect(() => {
    if (!formula) return;
    markViewed(formula.id);
    recordLab('formula', formula.id, formula.id);
  }, [formula, markViewed]);

  const p = kp();
  if (!formula) {
    return (
      <ToolScreen tool="formulas" title="Formula" fallback="/study-tools/formulas">
        <View style={{ paddingHorizontal: 16 }}>
          <EmptyState icon="help" title="Formula not found" body="Open a formula from the library." action={<Btn sm label="Open the library" onPress={() => router.replace('/study-tools/formulas')} />} />
        </View>
      </ToolScreen>
    );
  }
  const plain = `${formula.name}: ${toPlainText(formula.equation)}`;
  const share = () => {
    Share.share({ message: `${plain}\n${formula.explanation}\n— BoshPlus Study Tools` }).catch(() => {});
  };
  const index = FORMULAS.findIndex((f) => f.id === formula.id);
  const seen = useLabStore.getState().seenFormulas.length;
  const glass = (icon: string, label: string, onPress: () => void, a11y: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ms name={icon} size={18} color="#fff" />
      <T k="lbl" size={14} color="#fff">
        {label}
      </T>
    </Pressable>
  );
  const go = (to: number) => router.replace({ pathname: '/study-tools/formula', params: { id: FORMULAS[to].id } });
  return (
    <ToolScreen
      tool="formulas"
      title={formula.name}
      fallback="/study-tools/formulas"
      right={<IconBtn icon="bookmark" fill={favorite} color={favorite ? p.goldInk : undefined} label={favorite ? `Remove ${formula.name} from favourites` : `Add ${formula.name} to favourites`} onPress={() => toggleFavorite(formula.id)} />}
    >
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        {isNew ? (
          <Pop>
            <KCard tight bg={p.goldBg} borderColor={K.gold} lipColor="#E0A800">
              <Row gap={12} accessibilityRole="alert">
                <Image source={images.celebrate} contentFit="contain" style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
                <Col f1>
                  <T k="b" w="800">
                    New formula read!
                  </T>
                  <T k="sm" color={p.sub}>
                    Formulas {seen} of {FORMULAS.length}
                  </T>
                </Col>
                <KPill xp label="Discovery" />
              </Row>
            </KCard>
          </Pop>
        ) : null}

        <Hero style={{ gap: 8 }}>
          <T k="tag" color={K.gold}>
            {SUBJECT_LABEL[formula.subject]} · {formula.topic}
          </T>
          <View style={{ alignItems: 'center', paddingVertical: 10 }} accessible accessibilityLabel={`Formula: ${toPlainText(formula.equation)}`}>
            <MathView markup={formula.equation} size={30} color="#ffffff" />
          </View>
          <Row gap={8} center>
            {glass(copied ? 'check' : 'content_copy', copied ? 'Copied' : 'Copy', () => copy(plain), 'Copy formula')}
            {glass('ios_share', 'Share', share, 'Share the formula')}
          </Row>
        </Hero>

        <T k="b">{formula.explanation}</T>

        <Col gap={8}>
          <Sect title="Where" />
          <Grid cols={2}>
            {formula.variables.map((v) => (
              <KCard key={v.symbol} tight>
                <Row gap={10}>
                  <View style={{ minWidth: 40, height: 40, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: tint('violet').bg }}>
                    <MathView markup={v.symbol} size={16} color={tint('violet').fg} />
                  </View>
                  <Col f1>
                    <T k="lbl" numberOfLines={3}>
                      {v.meaning}
                    </T>
                    {v.unit ? <MathView markup={v.unit} size={11} color={p.sub} /> : null}
                  </Col>
                </Row>
              </KCard>
            ))}
          </Grid>
        </Col>

        {formula.conditions ? (
          <KCard style={{ gap: 8 }}>
            <T k="h3">Conditions</T>
            {formula.conditions
              .split(/(?<=\.)\s+/)
              .filter(Boolean)
              .map((c) => (
                <Row key={c} gap={10} top>
                  <Ms name="check_circle" fill size={20} color={p.mintInk} />
                  <T k="b" style={{ flex: 1 }}>
                    {c}
                  </T>
                </Row>
              ))}
          </KCard>
        ) : null}

        {formula.example ? (
          <KCard borderColor={K.violet} lipColor={K.violet} style={{ gap: 10 }}>
            <Row between>
              <T k="h3">Worked Example</T>
              <KPill upper tone="violet" label="Ollie" />
            </Row>
            <T k="b">{formula.example.problem}</T>
            {formula.example.steps.map((step, i) => (
              <Row key={i} gap={10} top>
                <Ico size="sm" round fill="violet">
                  <T k="lbl" color="#fff">
                    {i + 1}
                  </T>
                </Ico>
                <T k="b" style={{ flex: 1 }}>
                  {step}
                </T>
              </Row>
            ))}
            <Row gap={10} top>
              <Ico size="sm" round fill="mint" icon="check" />
              <T k="b" w="900" style={{ flex: 1 }}>
                {formula.example.answer}
              </T>
            </Row>
            <LinkBtn label="Ask Ollie about this step by step" trailingIcon="arrow_forward" onPress={() => openTutorWith(`Explain this worked example step by step, using ${formula.name} (${toPlainText(formula.equation)}): ${formula.example!.problem}`)} />
          </KCard>
        ) : null}

        <Grid cols={2}>
          <Btn sm tone={index <= 0 ? 'off' : 'ghost'} icon="arrow_back" label="Previous" disabled={index <= 0} onPress={() => index > 0 && go(index - 1)} />
          <Btn sm tone={index >= FORMULAS.length - 1 ? 'off' : 'primary'} trailingIcon="arrow_forward" label="Next" disabled={index >= FORMULAS.length - 1} onPress={() => index < FORMULAS.length - 1 && go(index + 1)} />
        </Grid>
      </Col>
    </ToolScreen>
  );
}
