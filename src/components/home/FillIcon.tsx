import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

/**
 * The few filled icons the Home and Rate designs use (Material Symbols with FILL 1). The app loads only the outlined Material
 * Symbols font, so these come from Ionicons, which has the same shapes filled. `edge` draws a thin outline (the stars).
 */
const NAMES = {
  star: 'star',
  local_fire_department: 'flame',
  trophy: 'trophy',
  check_circle: 'checkmark-circle',
  bolt: 'flash',
} as const;

export function FillIcon({ name, size = 24, color, edge }: { name: keyof typeof NAMES; size?: number; color: string; edge?: string }) {
  const glyph = NAMES[name];
  return (
    <View accessible={false} pointerEvents="none" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={glyph} size={size * 0.92} color={color} />
      {edge && name === 'star' ? <Ionicons name="star-outline" size={size * 0.92} color={edge} style={{ position: 'absolute' }} /> : null}
    </View>
  );
}
