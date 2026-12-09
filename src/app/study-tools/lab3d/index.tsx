import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Chip, Col, Ms, T, kp } from '@/components/kit';
import { ToolScreen, useToolUsed } from '@/components/studytools/parts';
import { haptic } from '@/lib/haptics';
import { INSTRUMENTS, LAB3D_LABS, searchInstruments, type Lab3DLab } from '@/lab3d/instruments';

/**
 * Every 3D instrument (canvas "3D Virtual Lab", Instrument Studio): all 44, grouped by lab, with a search. Each opens the
 * full-screen 3D viewer.
 */
export default function Lab3DList() {
  useToolUsed('practical');
  const p = kp();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [lab, setLab] = useState<Lab3DLab | 'all'>('all');
  const found = searchInstruments(query, lab === 'all' ? INSTRUMENTS : INSTRUMENTS.filter((i) => i.lab === lab));
  const groups = LAB3D_LABS.map((l) => ({ ...l, items: found.filter((i) => i.lab === l.id) })).filter((g) => g.items.length > 0);

  return (
    <ToolScreen title="3D instruments" subtitle={`${INSTRUMENTS.length} real models · works offline`} fallback="/study-tools/practical">
      <Col gap={16} style={{ paddingHorizontal: 16, paddingBottom: 32 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 14, borderRadius: 16, backgroundColor: p.card, borderWidth: 1.5, borderColor: p.line }}>
          <Ms name="search" size={22} color={p.sub} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search: burette, lens, microscope…"
            placeholderTextColor={p.mute}
            accessibilityLabel="Search the 3D instruments"
            autoCorrect={false}
            returnKeyType="search"
            style={{ flex: 1, minHeight: 46, fontSize: 16, color: p.text }}
          />
          {query ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Clear the search" onPress={() => setQuery('')} hitSlop={8}>
              <Ms name="close" size={20} color={p.sub} />
            </Pressable>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Lab">
          <Chip label={`All ${INSTRUMENTS.length}`} on={lab === 'all'} onPress={() => setLab('all')} />
          {LAB3D_LABS.map((l) => (
            <Chip key={l.id} label={l.name} on={lab === l.id} onPress={() => setLab(l.id)} />
          ))}
        </View>

        {groups.length === 0 ? (
          <T k="b" color={p.sub}>
            {`No instrument matches “${query}”.`}
          </T>
        ) : null}

        {groups.map((g) => (
          <Col key={g.id} gap={10}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <T k="h3" accessibilityRole="header" style={{ flex: 1 }}>
                {g.name}
              </T>
              <T k="tag" w="800" color={p.sub}>
                {`${g.items.length} ${g.items.length === 1 ? 'model' : 'models'}`}
              </T>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
              {g.items.map((i) => (
                <Pressable
                  key={i.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${i.title}, ${i.small}. Open in 3D.`}
                  onPress={() => {
                    haptic.tap();
                    router.push(`/study-tools/lab3d/${i.key}` as Href);
                  }}
                  style={({ pressed }) => ({ width: '48.5%', borderRadius: 18, backgroundColor: p.card, overflow: 'hidden', boxShadow: `0 ${pressed ? 1 : 4}px 0 0 ${p.line}`, transform: [{ translateY: pressed ? 3 : 0 }] })}
                >
                  <Image source={i.thumb} contentFit="cover" style={{ width: '100%', aspectRatio: 1.25, backgroundColor: '#E9EDF3' }} accessibilityIgnoresInvertColors />
                  <View style={{ position: 'absolute', top: 8, right: 8, paddingVertical: 2, paddingHorizontal: 7, borderRadius: 999, backgroundColor: 'rgba(29,32,48,0.62)' }}>
                    <T k="tag" w="900" color="#FFFFFF" style={{ fontSize: 10 }}>
                      3D
                    </T>
                  </View>
                  <View style={{ padding: 10, gap: 2 }}>
                    <T k="b" w="900" size={14} lh={18} numberOfLines={2}>
                      {i.title}
                    </T>
                    <T k="sm" color={p.sub} numberOfLines={1}>
                      {i.small}
                    </T>
                  </View>
                </Pressable>
              ))}
            </View>
          </Col>
        ))}
      </Col>
    </ToolScreen>
  );
}
