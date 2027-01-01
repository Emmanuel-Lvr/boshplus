import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SoftFoot } from '@/components/exam-centre/ExamParts';
import { NAV_HEIGHT, navBottomOffset } from '@/components/layout/AnimatedPillNavigation';
import { Btn, Col, LinkBtn, Row, T, kp } from '@/components/kit';
import { Thud, SmallCover } from '@/components/library/Booklet';
import { Moves } from '@/components/onboarding/introMotion';
import { useHndSelection } from '@/hnd/selection';
import { useT } from '@/i18n';
import { OWN_COVER } from '@/library/shelf';

/** The questions chosen so far, as a booklet that swallows each new one, and the button that prints it. */
/** The tray at the foot of a tab screen: it reaches down behind the tab bar, so nothing of it is covered. */
export function PickFoot({ count, onMake }: { count: number; onMake: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <SoftFoot style={{ paddingBottom: NAV_HEIGHT + navBottomOffset(insets.bottom) - insets.bottom + 4 }}>
      <PickTray count={count} onMake={onMake} />
    </SoftFoot>
  );
}

function PickTray({ count, onMake }: { count: number; onMake: () => void }) {
  const t = useT();
  const clear = useHndSelection((s) => s.clear);
  const [fed, setFed] = useState(0);
  const was = useRef(count);
  useEffect(() => {
    if (count > was.current) setFed((n) => n + 1);
    was.current = count;
  }, [count]);
  return (
    <Row gap={16}>
      <View accessible accessibilityLabel={count === 1 ? t('hnd.chosenOne') : t('hnd.chosen', { n: count })} style={{ width: 58, height: 72 }}>
        <Thud at={fed}>
          <SmallCover
            colour={OWN_COVER}
            foot=""
            width={54}
            height={68}
            picture={
              <T size={20} lh={25} w="900" color="#4a2bd1" maxFontSizeMultiplier={1}>
                {count}
              </T>
            }
          />
        </Thud>
        {fed ? (
          <Moves key={fed} pointerEvents="none" frames={{ x: [150, 0], y: [-260, 0], scale: [1, 0.12], rotate: [0, -14], opacity: [1, 0] }} duration={550} ease="in" style={{ position: 'absolute', left: -20, top: 10 }}>
            <View style={{ width: 100, height: 48, borderRadius: 10, backgroundColor: '#ffffff', borderWidth: 2, borderColor: '#7c4dff' }} />
          </Moves>
        ) : null}
      </View>
      <Col f1>
        <Btn tone="gold" label={t('pick.make')} onPress={onMake} />
        <LinkBtn center label={t('hnd.clear')} color={kp().sub} onPress={clear} />
      </Col>
    </Row>
  );
}
