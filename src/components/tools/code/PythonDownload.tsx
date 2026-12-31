import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { languageLogos } from '@/assets';
import { Btn, T, kp } from '@/components/kit';
import { soft } from '@/components/kit/soft';
import { LinkRow, ToolPage } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { playEvent } from '@/lib/sounds';
import { PYTHON_DOWNLOAD_MB } from '@/studytools/code/runner';
import { cancelPack, ensurePack, packReady } from '@/studytools/code/runtimeCache';
import { useCodeStore } from '@/studytools/code/store';

import { Cartridge } from './Cartridge';

const W = 220;
const H = 184;

/** Whether Python can run without asking first: the student agreed to the download before, or Python is already on the phone. */
export function usePythonAgreed(): boolean {
  const agreed = useCodeStore((s) => s.pythonNoticeSeen);
  const [here] = useState(() => packReady('python'));
  return agreed || here;
}

type Stage = 'needs' | 'filling' | 'ready' | 'failed';

/**
 * Python's one download, asked for before it is made: a grey cartridge that fills with colour as Python arrives. It covers the
 * screen that needed Python, which carries on when it is done.
 */
export function PythonDownload({ onReady, onClose, onJavascript }: { onReady: () => void; onClose: () => void; onJavascript?: () => void }) {
  const t = useT();
  const [stage, setStage] = useState<Stage>(() => (packReady('python') ? 'ready' : 'needs'));
  const [part, setPart] = useState(() => (packReady('python') ? 1 : 0));
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const get = () => {
    setStage('filling');
    setPart(0);
    void ensurePack('python', (p) => {
      if (here.current) setPart(p.done / p.total);
    }).then((ok) => {
      if (!here.current) return;
      if (ok) {
        setPart(1);
        setStage('ready');
        haptic.success();
        playEvent('chest.open');
      } else setStage((s) => (s === 'filling' ? 'failed' : s));
    });
  };
  const cancel = () => {
    cancelPack('python');
    setStage('needs');
    setPart(0);
  };
  const close = () => {
    if (stage === 'filling') cancelPack('python');
    onClose();
  };

  const mb = Math.round(PYTHON_DOWNLOAD_MB * part);
  const title = t(stage === 'needs' ? 'tl.code.dl.needs' : stage === 'filling' ? 'tl.code.dl.filling' : stage === 'ready' ? 'tl.code.dl.ready' : 'tl.code.dl.failed');
  const note = stage === 'ready' ? t('tl.code.dl.noteReady') : stage === 'failed' ? t('tl.code.dl.noteFailed') : t('tl.code.dl.note', { n: PYTHON_DOWNLOAD_MB });
  return (
    <View accessibilityViewIsModal style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 5 }}>
      <ToolPage
        title="Python"
        onBack={close}
        footer={<Btn tone={stage === 'filling' ? 'lilac' : 'gold'} label={t(stage === 'needs' ? 'tl.code.dl.get' : stage === 'filling' ? 'tl.code.cancel' : stage === 'ready' ? 'tl.code.dl.start' : 'tl.code.dl.again')} onPress={stage === 'ready' ? onReady : stage === 'filling' ? cancel : get} />}
      >
        <View style={{ width: W, height: H, alignSelf: 'center', marginTop: 26 }}>
          <Cartridge language="python" w={W} h={H} grey />
          {/* The full one, seen only as far up as Python has arrived. */}
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: H * part, overflow: 'hidden' }}>
            <View style={{ position: 'absolute', left: 0, bottom: 0 }}>
              <Cartridge language="python" w={W} h={H} />
            </View>
          </View>
        </View>
        <T size={27} lh={33} w="900" center accessibilityRole="header" accessibilityLiveRegion="polite" style={{ marginTop: 34 }}>
          {title}
        </T>
        <T size={17} lh={25} w="700" center color={kp().sub} style={{ marginTop: 6, marginBottom: 22, alignSelf: 'center', maxWidth: 330 }}>
          {note}
        </T>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={title} accessibilityValue={{ min: 0, max: PYTHON_DOWNLOAD_MB, now: mb }} style={{ height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: soft().track }}>
          <View style={{ height: 14, borderRadius: 7, width: `${Math.round(part * 100)}%`, backgroundColor: '#7c4dff' }} />
        </View>
        <T size={16} lh={22} w="900" center style={{ marginTop: 8 }}>
          {t('tl.code.dl.of', { n: mb, total: PYTHON_DOWNLOAD_MB })}
        </T>
        {onJavascript && stage !== 'ready' ? (
          <View style={{ marginTop: 28 }}>
            <LinkRow
              picture={<Image source={languageLogos.javascript} contentFit="contain" style={{ width: 40, height: 40 }} accessible={false} />}
              title={t('tl.code.dl.js')}
              note={t('tl.code.dl.jsNote')}
              onPress={() => {
                if (stage === 'filling') cancelPack('python');
                onJavascript();
              }}
            />
          </View>
        ) : null}
      </ToolPage>
    </View>
  );
}
