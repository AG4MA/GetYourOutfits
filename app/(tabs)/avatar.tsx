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
    <Screen title="Il tuo avatar" subtitle="Personalizza corpo, capelli e incarnato">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <DressingRoom avatar={avatar} worn={worn} resolve={resolve} idPrefix="avatar" />

        <View
          style={[
            styles.section,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
              borderRadius: theme.radius.lg,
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
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
              borderRadius: theme.radius.lg,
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
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
              borderRadius: theme.radius.lg,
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
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
              borderRadius: theme.radius.lg,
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
  content: { padding: 16, paddingBottom: 32, gap: 12 },
  section: { borderWidth: 1, padding: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
