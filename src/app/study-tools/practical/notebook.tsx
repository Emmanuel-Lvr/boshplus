import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { pathInfo } from '@/academic';
import { Btn, Chip, Col, Hero, K, KCard, Ms, Row, T, kp } from '@/components/kit';
import { subjectPicture } from '@/components/lab/parts';
import { EmptyState, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { playEvent } from '@/lib/sounds';
import { CATALOGUE, LAB_SUBJECTS, LEVELS, type LabLevel } from '@/lab/catalogue';
import { entryDate, notebookHtml } from '@/lab/notebook';
import { usePracticalStore } from '@/lab/store';
import { useAcademicStore } from '@/store/academic';
import { useUserStore } from '@/store/user';

/**
 * My practical notebook (canvas board "Notebook"): a cover with how much of the lab is done, the marks in short, every practical
 * finished with its mark stamped on the page, the next page to fill, and a PDF to share with a teacher.
 */
export default function Notebook() {
  useToolUsed('practical');
  const p = kp();
  const router = useRouter();
  const entries = usePracticalStore((s) => s.entries);
  const xp = usePracticalStore((s) => s.xpTotal);
  const name = useUserStore((s) => s.name);
  const path = useAcademicStore((s) => s.profile?.path);
  const level: LabLevel = path === 'GCE_AL' ? 'a' : 'o';
  const [subject, setSubject] = useState<string>('all');
  const [sharing, setSharing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // A practical counts as done once a notebook page has its title (each lab screen files its page under the practical's title).
  const atLevel = useMemo(() => CATALOGUE.filter((c) => c.level === level), [level]);
  const doneTitles = useMemo(() => new Set(entries.map((e) => e.title)), [entries]);
  const done = atLevel.filter((c) => doneTitles.has(c.title)).length;
  const next = atLevel.find((c) => !doneTitles.has(c.title));
  const average = entries.length ? Math.round((entries.reduce((n, e) => n + (e.max ? e.score / e.max : 0), 0) / entries.length) * 100) : null;
  const full = entries.filter((e) => e.max > 0 && e.score === e.max).length;
  const subjects = LAB_SUBJECTS.filter((s) => entries.some((e) => e.subject === s.id));
  const shown = subject === 'all' ? entries : entries.filter((e) => e.subject === subject);
  const first = (name || '').trim().split(/\s+/)[0];
  const coverTag = [first && first !== 'Student' ? first : null, path ? pathInfo(path).short : null].filter(Boolean).join(' · ').toUpperCase();

  const share = async () => {
    if (sharing || entries.length === 0) return;
    setSharing(true);
    setProblem(null);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        setProblem('Sharing is not available on this phone.');
        return;
      }
      const file = await Print.printToFileAsync({ html: notebookHtml(entries, name || undefined) });
      await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'My practical notebook' });
      playEvent('action.saved');
    } catch {
      setProblem('The PDF could not be made. Try again.');
      playEvent('action.failed');
    } finally {
      setSharing(false);
    }
  };

  return (
    <ToolScreen title="My Practical Notebook" fallback="/study-tools/practical">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 24 }}>
        <Hero style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Col gap={6} f1>
            {coverTag ? (
              <T k="tag" color={K.gold}>
                {coverTag}
              </T>
            ) : null}
            <T k="h2" color="#ffffff" accessibilityRole="header">
              Lab Notebook
            </T>
            <T k="sm" color={p.heroSub}>
              {`${done} of ${atLevel.length} ${LEVELS[level].name} practicals done`}
            </T>
            <View accessible accessibilityRole="progressbar" accessibilityLabel={`${done} of ${atLevel.length} done`} style={{ height: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
              <View style={{ width: `${atLevel.length ? (done / atLevel.length) * 100 : 0}%`, height: '100%', borderRadius: 999, backgroundColor: K.gold }} />
            </View>
          </Col>
          <ArtIcon name="graph" size={84} />
        </Hero>

        {entries.length > 0 ? (
          <Row gap={8}>
            {[
              { v: average === null ? '–' : `${average}%`, l: 'AVERAGE MARK' },
              { v: String(full), l: 'FULL MARKS' },
              { v: String(xp), l: 'LAB XP' },
            ].map((s) => (
              <View key={s.l} accessible accessibilityLabel={`${s.l.toLowerCase()}: ${s.v}`} style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 12, borderRadius: 16, backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}>
                <T k="h3" color={p.primary}>
                  {s.v}
                </T>
                <T k="tag" color={p.sub} style={{ fontSize: 10 }}>
                  {s.l}
                </T>
              </View>
            ))}
          </Row>
        ) : null}

        {subjects.length > 1 ? (
          <Row gap={8} wrap>
            <Chip label="All" on={subject === 'all'} onPress={() => setSubject('all')} />
            {subjects.map((s) => (
              <Chip key={s.id} label={s.name} on={subject === s.id} onPress={() => setSubject(s.id)} />
            ))}
          </Row>
        ) : null}

        {entries.length === 0 ? (
          <EmptyState title="No pages filled yet" body="Finish any practical in the lab and its page appears here, with Ollie’s mark." action={<Btn label="Open the lab" onPress={() => router.replace('/study-tools/practical')} />} />
        ) : (
          <Col gap={10}>
            {shown.map((e) => {
              const fullMarks = e.max > 0 && e.score === e.max;
              return (
                <View
                  key={e.id}
                  accessible
                  accessibilityLabel={`${e.title}, ${entryDate(e.at)}, ${e.summary}. ${e.score} out of ${e.max}.`}
                  style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 12, paddingRight: 12, paddingLeft: 20, borderRadius: 16, overflow: 'hidden', backgroundColor: p.card, boxShadow: `0 3px 0 0 ${p.line}` }}
                >
                  {/* The red margin line of an exercise book. */}
                  <View style={{ position: 'absolute', left: 10, top: 0, bottom: 0, width: 2, backgroundColor: 'rgba(217,37,70,0.35)' }} />
                  <Image source={subjectPicture(e.subject)} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
                  <View style={{ flex: 1, gap: 1 }}>
                    <T k="tag" color={p.sub} style={{ fontSize: 10 }}>
                      {`${LAB_SUBJECTS.find((s) => s.id === e.subject)?.short ?? ''} · ${entryDate(e.at)}`.toUpperCase()}
                    </T>
                    <T k="b" w="900" numberOfLines={2}>
                      {e.title}
                    </T>
                    <T k="sm" color={p.sub} numberOfLines={2}>
                      {e.summary}
                    </T>
                  </View>
                  <View style={{ minWidth: 48, alignItems: 'center', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12, borderWidth: 2, borderColor: fullMarks ? K.mint : K.gold, backgroundColor: fullMarks ? p.mintBg : p.goldBg, transform: [{ rotate: '-6deg' }] }}>
                    <T k="b" w="900" color={fullMarks ? p.mintInk : p.goldInk}>
                      {`${e.score}/${e.max}`}
                    </T>
                  </View>
                </View>
              );
            })}
          </Col>
        )}

        {next ? (
          <KCard tight onPress={() => router.push(next.href)} accessibilityLabel={`Next page to fill: ${next.title}. ${next.desc}`}>
            <Row gap={12}>
              <ArtIcon name="plan-lesson" size={40} />
              <Col f1>
                <T k="tag" color={p.primary}>
                  NEXT PAGE TO FILL
                </T>
                <T w="900">{next.title}</T>
                <T k="sm" color={p.sub}>
                  {next.desc}
                </T>
              </Col>
              <Ms name="chevron_right" color={p.mute} />
            </Row>
          </KCard>
        ) : null}

        {entries.length > 0 ? (
          <KCard tight onPress={share} accessibilityLabel={sharing ? 'Making the PDF' : 'Share with my teacher (PDF)'} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, minHeight: 56, opacity: sharing ? 0.6 : 1 }}>
            <ArtIcon name="help-share" size={32} />
            <T w="900" color={p.primary}>
              {sharing ? 'Making the PDF…' : 'Share with my teacher (PDF)'}
            </T>
          </KCard>
        ) : null}
        {problem ? (
          <T k="sm" w="800" color={p.roseInk} center accessibilityRole="alert">
            {problem}
          </T>
        ) : null}
      </Col>
    </ToolScreen>
  );
}
