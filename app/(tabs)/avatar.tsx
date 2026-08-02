import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { ColorSwatch } from '@/components/ColorSwatch';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SectionHeader } from '@/components/SectionHeader';
import { Stepper } from '@/components/Stepper';
import {
  HAIR_COLORS,
  HAIR_COLOR_LABELS,
  HAIR_LABEL,
  SKIN_TONES,
  SKIN_TONE_LABELS,
} from '@/domain/labels';
import type { HairStyle } from '@/domain/types';
import { AvatarView } from '@/features/avatar/AvatarView';
import { useAppStore } from '@/store';

const HAIR_STYLES = Object.keys(HAIR_LABEL) as HairStyle[];

export default function AvatarScreen() {
  const avatar = useAppStore((s) => s.avatar);
  const worn = useAppStore((s) => s.worn);
  const resolve = useAppStore((s) => s.garmentById);
  const updateAvatar = useAppStore((s) => s.updateAvatar);

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenHeader
          title="Il tuo avatar"
          subtitle="Personalizza proporzioni e dettagli per rendere ogni look davvero tuo."
        />
        <View style={styles.stage}>
          <AvatarView avatar={avatar} worn={worn} resolve={resolve} size={180} idPrefix="avatar" />
        </View>

        <View style={styles.section}>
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

        <View style={styles.section}>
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

        <View style={styles.section}>
          <SectionHeader title="Colore capelli" />
          <View style={styles.row}>
            {HAIR_COLORS.map((c, index) => (
              <ColorSwatch
                key={c}
                color={c}
                selected={avatar.hairColor === c}
                onPress={() => updateAvatar({ hairColor: c })}
                accessibilityLabel={`Colore capelli: ${HAIR_COLOR_LABELS[index]}`}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Incarnato" />
          <View style={styles.row}>
            {SKIN_TONES.map((c, index) => (
              <ColorSwatch
                key={c}
                color={c}
                selected={avatar.skinTone === c}
                onPress={() => updateAvatar({ skinTone: c })}
                accessibilityLabel={SKIN_TONE_LABELS[index] ?? 'Incarnato'}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  stage: { alignItems: 'center', marginBottom: 8 },
  section: { marginBottom: 24 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
});
