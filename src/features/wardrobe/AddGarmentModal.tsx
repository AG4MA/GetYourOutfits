import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { SectionHeader } from '@/components/SectionHeader';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type WardrobeSlot } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';

interface AddGarmentModalProps {
  visible: boolean;
  photoUri: string | null;
  onCancel: () => void;
  onConfirm: (input: { name: string; slot: WardrobeSlot }) => void;
  submitting?: boolean;
}

export function AddGarmentModal({
  visible,
  photoUri,
  onCancel,
  onConfirm,
  submitting = false,
}: AddGarmentModalProps) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [slot, setSlot] = useState<WardrobeSlot>('top');

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.colors.surfaceRaised,
              shadowColor: theme.colors.shadow,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.colors.line }]} />
          <Text style={[styles.title, { color: theme.colors.text }]}>Nuovo capo</Text>
          <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
            Dai un nome alla scansione e scegli dove indossarla.
          </Text>

          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={[styles.preview, { backgroundColor: theme.colors.surfaceAlt }]}
              contentFit="cover"
            />
          ) : null}

          <View style={styles.field}>
            <SectionHeader title="Nome" />
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Es. Maglia a righe"
              placeholderTextColor={theme.colors.textMuted}
              maxLength={40}
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.surfaceAlt,
                  color: theme.colors.text,
                  borderRadius: theme.radius.md,
                },
              ]}
            />
          </View>

          <View style={styles.field}>
            <SectionHeader title="Categoria" />
            <View style={styles.chips}>
              {WARDROBE_SLOTS.map((s) => (
                <Chip
                  key={s}
                  label={SLOT_LABEL[s]}
                  selected={s === slot}
                  onPress={() => setSlot(s)}
                />
              ))}
            </View>
          </View>

          <View style={styles.actions}>
            <View style={styles.actionItem}>
              <Button
                label="Annulla"
                variant="secondary"
                disabled={submitting}
                onPress={onCancel}
              />
            </View>
            <View style={styles.actionItem}>
              <Button
                label="Aggiungi"
                loading={submitting}
                onPress={() =>
                  onConfirm({ name: name.trim() || SLOT_LABEL[slot], slot })
                }
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(8,12,10,0.56)' },
  sheet: {
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 36,
    gap: 4,
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
  },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 18 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.65 },
  subtitle: { fontSize: 12, lineHeight: 18, marginTop: 3, marginBottom: 16 },
  preview: {
    width: 138,
    height: 148,
    borderRadius: 22,
    marginBottom: 18,
    alignSelf: 'center',
  },
  field: { marginBottom: 12 },
  input: { minHeight: 52, paddingHorizontal: 15, paddingVertical: 12, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 10 },
  actionItem: { flex: 1 },
});
