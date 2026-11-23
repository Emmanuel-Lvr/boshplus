import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { Btn, Col, T, kp } from '@/components/kit';
import { subjectPicture } from '@/components/lab/parts';
import { EmptyState, ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { ArtIcon } from '@/components/ui/ArtIcon';
import { playEvent } from '@/lib/sounds';
import { entryDate, notebookHtml } from '@/lab/notebook';
import { usePracticalStore } from '@/lab/store';
import { useUserStore } from '@/store/user';

/** My practical notebook (canvas board "Notebook"): every practical done in the lab, with its mark, shareable as a PDF. */
export default function Notebook() {
  useToolUsed('practical');
  const p = kp();
  const router = useRouter();
  const entries = usePracticalStore((s) => s.entries);
  const name = useUserStore((s) => s.name);
  const [sharing, setSharing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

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
    <ToolScreen
      title="My practical notebook"
      subtitle={`${entries.length} practical${entries.length === 1 ? '' : 's'}`}
      fallback="/study-tools/practical"
      footer={
        entries.length > 0 ? (
          <View style={{ paddingHorizontal: 16 }}>
            <Btn label={sharing ? 'Making the PDF…' : 'Share with my teacher (PDF)'} onPress={share} disabled={sharing} />
          </View>
        ) : undefined
      }
    >
      <Col gap={12} style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
        <View style={{ borderRadius: 20, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line, boxShadow: `0 5px 0 0 ${p.line}`, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <ArtIcon name="graph" size={48} />
          <T k="sm" color={p.sub} style={{ flex: 1 }}>
            Every practical you finish in the lab is kept here with Ollie&apos;s mark. Share it as a PDF to show your teacher how you are practising.
          </T>
        </View>

        {entries.length === 0 ? (
          <EmptyState title="No practicals yet" body="Finish a titration, an ion test or the circuit builder and it will appear here." action={<Btn label="Start a titration" onPress={() => router.replace('/study-tools/practical/titration')} />} />
        ) : (
          <Col gap={8}>
            {entries.map((e) => {
              const pct = e.max ? e.score / e.max : 0;
              const good = pct >= 0.8;
              return (
                <View key={e.id} accessible accessibilityLabel={`${e.title}, ${entryDate(e.at)}, ${e.summary}. ${e.score} out of ${e.max}.`} style={{ flexDirection: 'row', gap: 10, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 18, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line }}>
                  <Image source={subjectPicture(e.subject)} contentFit="contain" style={{ width: 40, height: 40 }} accessibilityIgnoresInvertColors />
                  <View style={{ flex: 1 }}>
                    <T k="b" w="900">
                      {e.title}
                    </T>
                    <T k="sm" color={p.sub}>
                      {entryDate(e.at)} · {e.summary}
                    </T>
                  </View>
                  <View style={{ height: 28, paddingHorizontal: 10, borderRadius: 999, backgroundColor: good ? p.mintBg : p.goldBg, justifyContent: 'center' }}>
                    <T k="lbl" w="900" color={good ? p.mintInk : p.goldInk}>
                      {e.score}/{e.max}
                    </T>
                  </View>
                </View>
              );
            })}
          </Col>
        )}
        {problem ? (
          <T k="sm" w="800" color={p.roseInk} center accessibilityRole="alert">
            {problem}
          </T>
        ) : null}
      </Col>
    </ToolScreen>
  );
}
