import { Image } from 'expo-image';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputInstance } from 'react-native';

import { images } from '@/assets';
import { Btn, Col, Ms, Row, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { SoftCard } from '@/components/kit/SoftParts';
import { useCopy } from '@/components/studytools/parts';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { useSettingsStore } from '@/store/settings';
import { balanceEquation, countAtoms, readEquation, type AtomCheck } from '@/studytools/chemistry/balance';
import { getElementBySymbol } from '@/studytools/chemistry/elements';
import { prettyFormula } from '@/studytools/chemistry/pretty';
import { cannotBalance, chemProblem } from '@/studytools/chemistry/problem';
import { recordLab } from '@/studytools/game/store';
import { elementName } from '@/studytools/words';
import { FONT_SCALE_CAP } from '@/theme';

import { massOf, Scales } from './Scales';
import { Drop, OllieSays, Quiet, SlideIn, toolInk } from './ToolKit';

export const EQUATIONS = ['N2 + H2 -> NH3', 'H2 + O2 -> H2O', 'C3H8 + O2 -> CO2 + H2O', 'Fe + O2 -> Fe2O3', 'Al + HCl -> AlCl3 + H2'];
const STEP_MS = 1500;
const MOST = 20;

/** Numbers under and around an equation: "2 = 2" with a green sign, "2 ≠ 1" with a red one. */
function AtomRows({ checks }: { checks: readonly AtomCheck[] }) {
  const t = useT();
  const lang = useSettingsStore((x) => x.language);
  const c = toolInk();
  return (
    <SoftCard style={{ paddingVertical: 2, gap: 0 }}>
      {checks.map((x, i) => {
        const el = getElementBySymbol(x.element)!;
        const name = elementName(el, lang);
        const even = x.left === x.right;
        return (
          <Row key={x.element} gap={12} accessible accessibilityLabel={t('tl.chem.atoms', { name, a: x.left, b: x.right })} style={{ minHeight: 50, borderBottomWidth: i === checks.length - 1 ? 0 : 1.5, borderBottomColor: soft().track }}>
            <T size={16} lh={22} w="800" style={{ flex: 1 }}>
              {name}
            </T>
            <T size={20} lh={26} w="900" style={{ minWidth: 34, textAlign: 'right' }}>
              {x.left}
            </T>
            <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: even ? c.okBg : c.noBg }}>
              <T size={18} lh={24} w="900" color={even ? c.ok : c.no} maxFontSizeMultiplier={1}>
                {even ? '=' : '≠'}
              </T>
            </View>
            <T size={20} lh={26} w="900" style={{ minWidth: 34 }}>
              {x.right}
            </T>
          </Row>
        );
      })}
    </SoftCard>
  );
}

/** Balancing an equation on a scale: the app does it one number at a time, or the student does. */
export function ChemBalance({ trying, onTry, footer }: { trying: boolean; onTry: (on: boolean) => void; /** Draws the page with its bar of buttons. */ footer: (body: React.ReactNode, bar: React.ReactNode) => React.ReactNode }) {
  const t = useT();
  const p = kp();
  const s = soft();
  const c = toolInk();
  const lang = useSettingsStore((x) => x.language);
  const input = useRef<TextInputInstance>(null);
  const [text, setText] = useState(EQUATIONS[0]);
  const [editing, setEditing] = useState(false);
  /** How many of the numbers have been put in, or null before the student asks. */
  const [shown, setShown] = useState<number | null>(null);
  const [steps, setSteps] = useState(false);
  const [mine, setMine] = useState<number[] | null>(null);
  const { copied, copy } = useCopy();

  const read = useMemo(() => readEquation(text), [text]);
  const result = useMemo(() => balanceEquation(text), [text]);
  const all = useMemo(() => (read ? [...read.reactants, ...read.products] : []), [read]);
  /** The substances that need a number, in the order they get it. */
  const need = useMemo(() => (result.ok ? result.coefficients.flatMap((n, i) => (n > 1 ? [i] : [])) : []), [result]);
  const auto = all.map((_, i) => (result.ok && shown !== null && need.indexOf(i) >= 0 && need.indexOf(i) < shown ? result.coefficients[i] : 1));
  const numbers = trying && mine?.length === all.length ? mine : auto;
  const checks = read ? countAtoms(read.reactants, read.products, numbers) : [];
  const level = checks.length > 0 && checks.every((x) => x.left === x.right);
  const complete = result.ok && !trying && (need.length === 0 || (shown !== null && shown >= need.length));

  const use = (next: string) => {
    setText(next);
    setShown(null);
    setSteps(false);
    setMine(null);
  };
  useEffect(() => {
    if (shown === null || shown >= need.length || trying) return;
    const id = setTimeout(
      () => {
        setShown(shown + 1);
        haptic.select();
      },
      shown === 0 ? 350 : STEP_MS,
    );
    return () => clearTimeout(id);
  }, [need.length, shown, trying]);
  const balanced = result.ok ? result.balanced : null;
  const won = balanced !== null && level && (trying ? mine !== null : shown !== null && shown >= need.length);
  useEffect(() => {
    if (!won || !balanced) return;
    recordLab('balance', balanced);
    haptic.success();
    playEvent('task.check');
  }, [balanced, won]);

  const change = (i: number, by: number) => {
    haptic.select();
    setMine((m) => (m ?? all.map(() => 1)).map((n, k) => (k === i ? Math.max(1, Math.min(MOST, n + by)) : n)));
  };
  const edit = () => {
    setEditing(true);
    requestAnimationFrame(() => input.current?.focus());
  };
  const name = (symbol: string) => elementName(getElementBySymbol(symbol)!, lang);
  const side = (from: number, to: number) => all.slice(from, to).map((x, i) => `${numbers[from + i]} ${prettyFormula(x.formula)}`).join(', ');
  const cut = read?.reactants.length ?? 0;
  const piles = all.map((x, i) => ({ ...x, n: numbers[i] }));
  const heavy = piles.slice(0, cut).reduce((a, x) => a + massOf(x.atoms) * x.n, 0) - piles.slice(cut).reduce((a, x) => a + massOf(x.atoms) * x.n, 0);
  const scales = read ? <Scales left={piles.slice(0, cut)} right={piles.slice(cut)} balanced={level} label={t('tl.chem.scale', { a: side(0, cut), b: side(cut, all.length), how: t(level ? 'tl.chem.level' : heavy > 0 ? 'tl.chem.leftDown' : 'tl.chem.rightDown') })} /> : null;

  if (trying && read && result.ok) {
    const uneven = checks.find((x) => x.left !== x.right);
    const smallest = result.coefficients.every((n, i) => n === numbers[i]);
    const say = uneven ? t('tl.chem.count', { name: name(uneven.element).toLowerCase() }) : t(smallest ? 'tl.chem.done' : 'tl.chem.doneBig');
    const button = (icon: string, label: string, onPress: () => void, solid: boolean) => (
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? '#7c4dff' : s.track }}>
        <Ms name={icon} size={24} color={solid ? '#ffffff' : s.ink} />
      </Pressable>
    );
    return footer(
      <Col gap={16}>
        {scales}
        <Row gap={8} wrap style={{ justifyContent: 'center' }}>
          {all.map((x, i) => {
            const f = prettyFormula(x.formula);
            return (
              <Row key={i} gap={8}>
                {i > 0 ? (
                  <T size={24} lh={30} w="900">
                    {i === cut ? '→' : '+'}
                  </T>
                ) : null}
                <View style={{ minWidth: 82, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 10, borderRadius: 18, alignItems: 'center', backgroundColor: p.card, boxShadow: `0 4px 0 0 ${s.lip}`, marginBottom: 4 }}>
                  <T size={20} lh={27} w="900">
                    {f}
                  </T>
                  {button('add', t('tl.chem.moreOf', { x: f }), () => change(i, 1), true)}
                  <T size={30} lh={40} w="900" color={s.ink} accessibilityLiveRegion="polite">
                    {numbers[i]}
                  </T>
                  {button('remove', t('tl.chem.less', { x: f }), () => change(i, -1), false)}
                </View>
              </Row>
            );
          })}
        </Row>
        <AtomRows checks={checks} />
      </Col>,
      <OllieSays picture={uneven ? images.thinking : images.celebrate} size={46} text={say} tone={uneven ? 'plain' : 'ok'} />,
    );
  }

  const field = (
    <TextInput
      ref={input}
      value={text}
      onChangeText={use}
      onBlur={() => setEditing(false)}
      onSubmitEditing={() => setEditing(false)}
      placeholder="H2 + O2 -> H2O"
      placeholderTextColor={p.sub}
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      returnKeyType="done"
      maxLength={160}
      accessibilityLabel={t('tl.chem.equation')}
      maxFontSizeMultiplier={FONT_SCALE_CAP.input}
      style={{ minHeight: 50, paddingHorizontal: 12, borderRadius: 14, backgroundColor: s.track, color: p.text, fontFamily: 'NunitoSans_900Black', fontSize: 19 }}
    />
  );
  const problem = !result.ok && !cannotBalance(result.error) ? chemProblem(result.error, t) : null;
  const cannot = !result.ok && cannotBalance(result.error) && read;
  const badElements = cannot ? new Set(checks.filter((x) => (x.left === 0) !== (x.right === 0)).map((x) => x.element)) : new Set<string>();

  const card = (
    <SoftCard style={{ gap: 10, paddingVertical: 12, paddingHorizontal: 12 }}>
      {read && !editing ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${all.map((x, i) => `${i === 0 ? '' : i === cut ? ' → ' : ' + '}${numbers[i] > 1 ? numbers[i] : ''}${x.formula}`).join('')}. ${t('tl.chem.change')}`} onPress={edit} style={{ minHeight: 50, justifyContent: 'center' }}>
          <Row gap={all.length > 3 ? 6 : 9} wrap style={{ justifyContent: 'center' }}>
            {all.map((x, i) => {
              const size = all.length > 3 ? 23 : 30;
              const bad = Object.keys(x.atoms).some((e) => badElements.has(e));
              return (
                <Row key={i} gap={all.length > 3 ? 6 : 9}>
                  {i > 0 ? (
                    <T size={size} lh={size * 1.35} w="900">
                      {i === cut ? '→' : '+'}
                    </T>
                  ) : null}
                  <Row>
                    {numbers[i] > 1 ? (
                      <Drop at={numbers[i]}>
                        <T size={size} lh={size * 1.35} w="900" color={s.ink}>
                          {numbers[i]}
                        </T>
                      </Drop>
                    ) : null}
                    <T size={size} lh={size * 1.35} w="900" color={bad ? c.no : undefined}>
                      {prettyFormula(x.formula)}
                    </T>
                  </Row>
                </Row>
              );
            })}
            <Ms name="edit" size={20} color={p.sub} />
          </Row>
        </Pressable>
      ) : (
        <>
          {field}
          <T size={15} lh={21} w="700" color={problem && text.trim() !== '' ? c.no : p.sub} accessibilityLiveRegion="polite">
            {problem && text.trim() !== '' ? problem : t('tl.chem.typeEq')}
          </T>
        </>
      )}
    </SoftCard>
  );
  const examples = (
    <Row gap={8} wrap accessibilityLabel={t('tl.chem.examples')}>
      {EQUATIONS.filter((x) => x !== text).map((x) => (
        <Pressable key={x} accessibilityRole="button" accessibilityLabel={t('tl.chem.use', { x })} onPress={() => use(x)} style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', backgroundColor: p.card }}>
          <T size={15} lh={21} w="900" color={s.ink}>
            {x.split(' ').map((w) => (w === '->' ? '→' : prettyFormula(w))).join(' ')}
          </T>
        </Pressable>
      ))}
    </Row>
  );

  if (cannot && !editing) {
    return footer(
      <Col gap={16}>
        {card}
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Image source={images.thinking} contentFit="contain" style={{ width: 122, height: 170 }} accessible={false} accessibilityIgnoresInvertColors />
          <T size={24} lh={30} w="900" center accessibilityRole="header">
            {t('tl.chem.cant')}
          </T>
          <T size={16} lh={23} w="700" center color={p.sub}>
            {t(badElements.size > 0 ? 'tl.chem.cantWhy' : 'tl.chem.cantWhy2')}
          </T>
        </View>
        <SoftCard style={{ paddingVertical: 2, gap: 0 }}>
          {checks.map((x, i) => {
            const both = x.left > 0 && x.right > 0;
            return (
              <Row key={x.element} gap={10} style={{ minHeight: 52, borderBottomWidth: i === checks.length - 1 ? 0 : 1.5, borderBottomColor: s.track }}>
                <T size={16} lh={22} w="800" style={{ flex: 1 }}>
                  {name(x.element)}
                </T>
                <T size={15} lh={20} w="800" color={both ? p.sub : c.no}>
                  {t(both ? 'tl.chem.both' : x.left > 0 ? 'tl.chem.onlyLeft' : 'tl.chem.onlyRight')}
                </T>
              </Row>
            );
          })}
        </SoftCard>
      </Col>,
      <Btn label={t('tl.chem.fix')} tone="violet" onPress={edit} />,
    );
  }

  /** What was done, in the order it was done. */
  const working = () => {
    if (!result.ok || !read) return [];
    const list = (x: readonly AtomCheck[], sign: string) => x.map((a) => `${name(a.element).toLowerCase()} ${a.left} ${sign} ${a.right}`).join(', ');
    const start = countAtoms(read.reactants, read.products, all.map(() => 1)).filter((x) => x.left !== x.right);
    return [
      start.length ? t('tl.chem.s.count', { list: list(start, '≠') }) : t('tl.chem.s.already'),
      ...need.map((i) =>
        t('tl.chem.s.put', {
          n: result.coefficients[i],
          f: prettyFormula(all[i].formula),
          atoms: Object.entries(all[i].atoms)
            .map(([e, n]) => `${n * result.coefficients[i]} ${e}`)
            .join(', '),
        }),
      ),
      t('tl.chem.s.check', { list: list(result.checks, '=') }),
    ];
  };

  return footer(
    <Col gap={16}>
      {card}
      {scales}
      {result.ok ? <AtomRows checks={checks} /> : null}
      {steps && complete ? (
        <SoftCard style={{ gap: 12 }}>
          {working().map((x, i) => (
            <SlideIn key={i} index={i}>
              <Row gap={10} style={{ alignItems: 'flex-start' }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: '#7c4dff' }}>
                  <T size={15} lh={20} w="900" color="#ffffff" maxFontSizeMultiplier={1}>
                    {i + 1}
                  </T>
                </View>
                <T size={16} lh={23} w="700" style={{ flex: 1, paddingTop: 2 }}>
                  {x}
                </T>
              </Row>
            </SlideIn>
          ))}
          <Quiet label={copied ? t('tl.copied') : t('tl.chem.copyEq')} onPress={() => copy(result.ok ? result.balanced : '')} />
        </SoftCard>
      ) : null}
      {examples}
    </Col>,
    result.ok && !editing ? (
      <>
        {complete ? (
          <Btn label={t(steps ? 'tl.chem.hideSteps' : 'tl.chem.steps')} tone="gold" onPress={() => setSteps((v) => !v)} />
        ) : (
          <Btn
            label={t('tl.chem.forMe')}
            tone={shown === null ? 'gold' : 'off'}
            disabled={shown !== null}
            onPress={() => {
              haptic.tap();
              setShown(0);
            }}
          />
        )}
        <Quiet
          label={t('tl.chem.tryIt')}
          onPress={() => {
            setMine(null);
            setShown(null);
            setSteps(false);
            onTry(true);
          }}
        />
      </>
    ) : null,
  );
}
