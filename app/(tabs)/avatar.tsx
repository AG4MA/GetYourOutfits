import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { ColorSwatch } from '@/components/ColorSwatch';
import { Screen } from '@/components/Screen';
import { SectionHeader } from '@/components/SectionHeader';
import { Stepper } from '@/components/Stepper';
import { HAIR_COLORS, HAIR_LABEL, SKIN_TONES } from '@/domain/labels';
import type { HairStyle } from '@/domain/types';
import { DressingRoom } from '@/features/avatar/DressingRoom';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

const HAIR_STYLES = Object.keys(HAIR_LABEL) as HairStyle[];

export default function AvatarScreen() {
  const theme = useTheme();
  const avatar = useAppStore((s) => s.avatar);
  const worn = useAppStore((s) => s.worn);
  const resolve = useAppStore((s) => s.garmentById);
  const updateAvatar = useAppStore((s) => s.updateAvatar);

  return (
    <Screen title="Avatar" subtitle="Definisci proporzioni, incarnato e dettagli personali.">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <DressingRoom avatar={avatar} worn={worn} resolve={resolve} idPrefix="avatar" />

        <View
          style={[
            styles.section,
            {
              backgroundColor: theme.colors.surfaceRaised,
              shadowColor: theme.colors.shadow,
              borderRadius: theme.radius.xl,
            },
          ]}
        >
          <SectionHeader title="Corpo" />
          <Stepper
            label="Altezza"
            value={avatar.heightCm}
            unit="cm"
            min={150}
            max={205}
            onChange={(v) => updateAvatar({ heightCm: v })}
          />
          <Stepper
            label="Peso"
            value={avatar.weightKg}
            unit="kg"
            min={45}
            max={130}
            onChange={(v) => updateAvatar({ weightKg: v })}
          />
        </View>

        <View
          style={[
            styles.section,
            {
              backgroundColor: theme.colors.surfaceRaised,
              shadowColor: theme.colors.shadow,
              borderRadius: theme.radius.xl,
            },
          ]}
        >
          <SectionHeader title="Capelli" />
          <View style={styles.row}>
            {HAIR_STYLES.map((s) => (
              <Chip
                key={s}
                label={HAIR_LABEL[s]}
                selected={avatar.hairStyle === s}
                onPress={() => updateAvatar({ hairStyle: s })}
              />
            ))}
          </View>
        </View>

        <View
          style={[
            styles.section,
            {
              backgroundColor: theme.colors.surfaceRaised,
              shadowColor: theme.colors.shadow,
              borderRadius: theme.radius.xl,
            },
          ]}
        >
          <SectionHeader title="Colore capelli" />
          <View style={styles.row}>
            {HAIR_COLORS.map((c) => (
              <ColorSwatch
                key={c}
                color={c}
                selected={avatar.hairColor === c}
                onPress={() => updateAvatar({ hairColor: c })}
              />
            ))}
          </View>
        </View>

        <View
          style={[
            styles.section,
            {
              backgroundColor: theme.colors.surfaceRaised,
              shadowColor: theme.colors.shadow,
              borderRadius: theme.radius.xl,
            },
          ]}
        >
          <SectionHeader title="Incarnato" />
          <View style={styles.row}>
            {SKIN_TONES.map((c) => (
              <ColorSwatch
                key={c}
                color={c}
                selected={avatar.skinTone === c}
                onPress={() => updateAvatar({ skinTone: c })}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 38, gap: 14 },
  section: {
    padding: 18,
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
});
