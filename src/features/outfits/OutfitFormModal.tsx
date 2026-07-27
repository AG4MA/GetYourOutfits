import { useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { SectionHeader } from '@/components/SectionHeader';
import type { OutfitPlan } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { isValidIsoDate, localIsoDate } from '@/utils/date';

export interface OutfitFormResult {
  name: string;
  plan: OutfitPlan | null;
}

interface OutfitFormModalProps {
  visible: boolean;
  mode: 'save' | 'plan';
  initialName?: string;
  initialPlan?: OutfitPlan | null;
  onCancel: () => void;
  onSubmitForm: (result: OutfitFormResult) => void;
}

export function OutfitFormModal({
  visible,
  mode,
  initialName = '',
  initialPlan = null,
  onCancel,
  onSubmitForm,
}: OutfitFormModalProps) {
  const theme = useTheme();
  const [name, setName] = useState(initialName);
  const [date, setDate] = useState(initialPlan?.date ?? '');
  const [event, setEvent] = useState(initialPlan?.event ?? '');

  const inputStyle = [
    styles.input,
    {
      backgroundColor: theme.colors.bg,
      borderColor: theme.colors.line,
      color: theme.colors.text,
      borderRadius: theme.radius.sm,
    },
  ];

  const dateValid = date === '' || isValidIsoDate(date);
  const removingPlan = mode === 'plan' && initialPlan != null && date === '';
  const canSubmit =
    dateValid &&
    (mode === 'save' || isValidIsoDate(date) || removingPlan);

  const submit = () => {
    const plan = isValidIsoDate(date)
      ? { date, event: event.trim() || undefined }
      : null;
    onSubmitForm({ name: name.trim(), plan });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
          ]}
        >
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {mode === 'save' ? 'Salva outfit' : 'Pianifica outfit'}
          </Text>

          {mode === 'save' ? (
            <View style={styles.field}>
              <SectionHeader title="Nome outfit" />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Es. Look ufficio"
                placeholderTextColor={theme.colors.textMuted}
                maxLength={40}
                style={inputStyle}
              />
            </View>
          ) : null}

          <View style={styles.field}>
            <SectionHeader
              title={mode === 'save' ? 'Per un giorno (opzionale)' : 'Giorno'}
            />
            <View style={styles.quickRow}>
              <Chip label="Oggi" selected={date === localIsoDate(0)} onPress={() => setDate(localIsoDate(0))} />
              <Chip label="Domani" selected={date === localIsoDate(1)} onPress={() => setDate(localIsoDate(1))} />
              <Chip
                label={mode === 'plan' ? 'Rimuovi' : 'Nessuno'}
                selected={date === ''}
                onPress={() => setDate('')}
              />
            </View>
            <TextInput
              value={date}
              onChangeText={setDate}
              placeholder="AAAA-MM-GG"
              placeholderTextColor={theme.colors.textMuted}
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              style={[
                ...inputStyle,
                !dateValid && { borderColor: theme.colors.danger },
              ]}
            />
            {!dateValid ? (
              <Text style={[styles.hint, { color: theme.colors.danger }]}>
                Formato data non valido (usa AAAA-MM-GG)
              </Text>
            ) : null}
          </View>

          {isValidIsoDate(date) ? (
            <View style={styles.field}>
              <SectionHeader title="Evento (opzionale)" />
              <TextInput
                value={event}
                onChangeText={setEvent}
                placeholder="Es. Cena con Marta"
                placeholderTextColor={theme.colors.textMuted}
                maxLength={40}
                style={inputStyle}
              />
            </View>
          ) : null}

          <View style={styles.actions}>
            <View style={styles.actionItem}>
              <Button label="Annulla" variant="secondary" onPress={onCancel} />
            </View>
            <View style={styles.actionItem}>
              <Button
                label={mode === 'save' ? 'Salva' : removingPlan ? 'Rimuovi data' : 'Pianifica'}
                disabled={!canSubmit}
                onPress={submit}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(10,10,16,0.5)' },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 20,
    paddingBottom: 34,
  },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  field: { marginBottom: 12 },
  input: { borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  quickRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  hint: { fontSize: 12, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 4 },
  actionItem: { flex: 1 },
});
