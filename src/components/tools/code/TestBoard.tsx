import { useWindowDimensions, View } from 'react-native';

import { Row } from '@/components/kit';
import { toolInk } from '@/components/tools/ToolKit';
import { useT } from '@/i18n';

import { Bulb, type BulbState } from './Bulb';
import { Mono } from './parts';

export interface BoardTest {
  name: string;
  expected: string;
  state: BulbState;
}

const LETTER = 8.6;

/** One bulb for each test. Side by side when their names are short, one under another when they are not. */
export function TestBoard({ tests }: { tests: BoardTest[] }) {
  const t = useT();
  const c = toolInk();
  const width = useWindowDimensions().width - 44;
  const short = (x: BoardTest) => (x.expected.includes('\n') ? '' : x.expected);
  const wide = Math.max(...tests.map((x) => Math.max(x.name.length, short(x).length))) * LETTER;
  const beside = tests.length <= 4 && wide <= width / tests.length - 6;
  const label = (x: BoardTest) => (x.state === 'off' ? (short(x) ? t('tl.code.tk.waitA11y', { name: x.name, value: x.expected }) : x.name) : t(x.state === 'on' ? 'tl.code.tk.passA11y' : 'tl.code.tk.failA11y', { name: x.name }));
  if (beside) {
    return (
      <Row top style={{ borderRadius: 20, paddingVertical: 14, paddingHorizontal: 6, backgroundColor: c.stage }}>
        {tests.map((x, i) => (
          <View key={i} accessible accessibilityLabel={label(x)} style={{ flex: 1, alignItems: 'center' }}>
            <Bulb state={x.state} size={tests.length > 3 ? 62 : 72} />
            <View style={{ height: 6 }} />
            <Mono size={14} center lines={1}>
              {x.name}
            </Mono>
            <Mono size={14} center lines={1} color={c.ok}>
              {short(x) || ' '}
            </Mono>
          </View>
        ))}
      </Row>
    );
  }
  return (
    <View style={{ borderRadius: 20, paddingVertical: 6, paddingLeft: 8, paddingRight: 14, backgroundColor: c.stage }}>
      {tests.map((x, i) => (
        <Row key={i} gap={8} accessible accessibilityLabel={label(x)} style={{ minHeight: 56 }}>
          <Bulb state={x.state} size={52} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Mono size={15} lines={2}>
              {x.name}
            </Mono>
          </View>
          {short(x) ? (
            <View style={{ maxWidth: '38%' }}>
              <Mono size={15} lines={2} color={c.ok}>
                {short(x)}
              </Mono>
            </View>
          ) : null}
        </Row>
      ))}
    </View>
  );
}
