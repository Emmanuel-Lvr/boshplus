import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Share, View } from 'react-native';

import { NewBadge } from '@/components/studytools/lab';
import { Card, CopyButton, EmptyState, IconButton, MathView, Note, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { TactileButton } from '@/components/ui/TactileButton';
import { Text } from '@/components/ui/Text';
import { FORMULAS, getFormula } from '@/studytools/formulas/data';
import { toPlainText } from '@/studytools/formulas/markup';
import { SUBJECT_LABEL } from '@/studytools/formulas/types';
import { recordLab, useLabStore } from '@/studytools/game/store';
import { useStudyToolsStore } from '@/studytools/store';
import { colors, game } from '@/theme';

export default function FormulaScreen() {
  useToolUsed('formulas');
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const formula = getFormula(id ?? '');
  const favorite = useStudyToolsStore((s) => (formula ? s.favoriteFormulas.includes(formula.id) : false));
  const toggleFavorite = useStudyToolsStore((s) => s.toggleFavoriteFormula);
  const markViewed = useStudyToolsStore((s) => s.markFormulaViewed);

  // New or not is decided before the visit is recorded, so the "New" pop shows on the first read only.
  const isNew = useMemo(() => formula !== undefined && !useLabStore.getState().seenFormulas.includes(formula.id), [formula]);
  useEffect(() => {
    if (!formula) return;
    markViewed(formula.id);
    recordLab('formula', formula.id, formula.id);
  }, [formula, markViewed]);

  if (!formula) {
    return (
      <ToolScreen tool="formulas" title="Formula" fallback="/study-tools/formulas">
        <View className="px-gutter">
          <EmptyState icon="help" title="Formula not found" body="Open a formula from the library." action={<TactileButton label="Open the library" size="sm" onPress={() => router.replace('/study-tools/formulas')} />} />
        </View>
      </ToolScreen>
    );
  }

  const plain = `${formula.name}: ${toPlainText(formula.equation)}`;
  const share = () => {
    Share.share({ message: `${plain}\n${formula.explanation}\n— BoshPlus Study Tools` }).catch(() => {});
  };
  const index = FORMULAS.findIndex((f) => f.id === formula.id);

  return (
    <ToolScreen tool="formulas"
      title={formula.name}
      subtitle={`${SUBJECT_LABEL[formula.subject]} · ${formula.topic}`}
      fallback="/study-tools/formulas"
      right={
        <IconButton
          icon={'star'}
          label={favorite ? 'Remove from favourites' : 'Add to favourites'}
          active={favorite}
          color={favorite ? game.yellow : undefined}
          onPress={() => toggleFavorite(formula.id)}
        />
      }
    >
      <View className="gap-space-md px-gutter">
        {isNew ? <NewBadge label="New formula read!" /> : null}
        <View className="gap-space-sm rounded-2xl bg-surface-container-lowest p-space-md" style={{ boxShadow: `0 3px 0 0 ${colors['outline-variant']}` }}>
          <Text variant="label-sm" weight="800" className="uppercase tracking-wider text-on-surface-variant">
            Formula
          </Text>
          <MathView markup={formula.equation} size={26} />
          <View className="flex-row flex-wrap gap-2">
            <CopyButton text={plain} label="Copy formula" />
            <TactileButton label="Share" tone="soft" size="sm" leadingIcon="ios_share" onPress={share} />
          </View>
        </View>

        <Text variant="body-md">{formula.explanation}</Text>

        {formula.conditions ? <Note icon="rule">Conditions: {formula.conditions}</Note> : null}

        <Card className="gap-1">
          <Text variant="headline-sm">Where</Text>
          {formula.variables.map((v) => (
            <View key={v.symbol} className="flex-row items-center gap-3 border-b border-outline-variant py-2">
              <View className="w-[30%] min-w-[64px]">
                <MathView markup={v.symbol} size={17} />
              </View>
              <View className="min-w-0 flex-1">
                <Text variant="body-sm" weight="600">
                  {v.meaning}
                </Text>
                {v.unit ? (
                  <View className="mt-0.5 flex-row items-center gap-1">
                    <Text variant="label-sm" weight="800" className="text-on-surface-variant">
                      Unit:
                    </Text>
                    <MathView markup={v.unit} size={13} color={colors.primary} />
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </Card>

        {formula.example ? (
          <Card className="gap-space-xs">
            <Text variant="headline-sm">Worked example</Text>
            <Text variant="body-md" weight="700">
              {formula.example.problem}
            </Text>
            {formula.example.steps.map((step, i) => (
              <View key={i} className="flex-row gap-2">
                <Text variant="body-sm" weight="800" className="text-primary">
                  {i + 1}.
                </Text>
                <Text variant="body-sm" className="min-w-0 flex-1">
                  {step}
                </Text>
              </View>
            ))}
            <View className="mt-1 rounded-xl bg-primary-fixed p-space-sm">
              <Text variant="body-md" weight="800" className="text-primary">
                {formula.example.answer}
              </Text>
            </View>
          </Card>
        ) : null}

        <View className="flex-row gap-space-sm">
          <View className="flex-1">
            <TactileButton
              label="‹ Previous"
              tone="outline"
              size="md"
              disabled={index <= 0}
              onPress={() => index > 0 && router.replace({ pathname: '/study-tools/formula', params: { id: FORMULAS[index - 1].id } })}
            />
          </View>
          <View className="flex-1">
            <TactileButton
              label="Next ›"
              tone="outline"
              size="md"
              disabled={index >= FORMULAS.length - 1}
              onPress={() => index < FORMULAS.length - 1 && router.replace({ pathname: '/study-tools/formula', params: { id: FORMULAS[index + 1].id } })}
            />
          </View>
        </View>
      </View>
    </ToolScreen>
  );
}
