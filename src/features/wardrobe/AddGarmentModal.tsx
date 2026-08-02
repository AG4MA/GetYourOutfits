import { Image } from 'expo-image';
import { useState } from 'react';
import {
  Modal,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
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
}

export function AddGarmentModal({
  visible,
  photoUri,
  onCancel,
  onConfirm,
}: AddGarmentModalProps) {
  if (!visible) return null;

  return (
    <AddGarmentModalContent
      photoUri={photoUri}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

type AddGarmentModalContentProps = Omit<AddGarmentModalProps, 'visible'>;

function AddGarmentModalContent({
  photoUri,
  onCancel,
  onConfirm,
}: AddGarmentModalContentProps) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [slot, setSlot] = useState<WardrobeSlot>('top');

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onCancel}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
      <ScrollView
        contentContainerStyle={styles.backdrop}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
          ]}
        >
          <Text style={[styles.title, { color: theme.colors.text }]}>Nuovo capo</Text>

          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={[styles.preview, { borderColor: theme.colors.line }]}
              contentFit="cover"
            />
          ) : null}

          <View style={styles.field}>
            <SectionHeader title="Nome" />
            <TextInput
              accessibilityLabel="Nome del capo"
              value={name}
              onChangeText={setName}
              placeholder="Es. Maglia a righe"
              placeholderTextColor={theme.colors.textMuted}
              maxLength={40}
              style={[
                styles.input,
                {
                  backgroundColor: theme.colors.bg,
                  borderColor: theme.colors.line,
                  color: theme.colors.text,
                  borderRadius: theme.radius.sm,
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
              <Button label="Annulla" variant="secondary" onPress={onCancel} />
            </View>
            <View style={styles.actionItem}>
              <Button
                label="Aggiungi"
                onPress={() =>
                  onConfirm({ name: name.trim() || SLOT_LABEL[slot], slot })
                }
              />
            </View>
          </View>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  keyboard: { flex: 1 },
  backdrop: { flexGrow: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,10,16,0.5)' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 34,
    gap: 4,
  },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  preview: {
    width: 96,
    height: 96,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    alignSelf: 'center',
  },
  field: { marginBottom: 8 },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 12 },
  actionItem: { flex: 1 },
});
