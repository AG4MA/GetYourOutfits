import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';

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
      backgroundColor: theme.colors.surfaceAlt,
      borderColor: theme.colors.line,
      color: theme.colors.text,
      borderRadius: theme.radius.md,
    },
  ];

  const dateValid = date === '' || isValidIsoDate(date);
  const removingPlan = mode === 'plan' && initialPlan != null && date === '';
  const canSubmit =
    dateValid &&
    (mode === 'save' || isValidIsoDate(date) || removingPlan) &&
    (mode !== 'save' || name.trim().length >= 2);

  const submit = () => {
    const plan = isValidIsoDate(date)
      ? { date, event: event.trim() || undefined }
      : null;
    onSubmitForm({ name: name.trim(), plan });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View
          accessibilityViewIsModal
          style={[
            styles.sheet,
            { backgroundColor: theme.colors.surfaceRaised, shadowColor: theme.colors.shadow },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.colors.line }]} />
          <Text style={[styles.title, { color: theme.colors.text }]}>
            {mode === 'save' ? 'Salva outfit' : 'Pianifica outfit'}
          </Text>
          <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
            {mode === 'save'
              ? 'Dai un nome al look e ritrovalo quando vuoi.'
              : 'Scegli quando vuoi indossare questo look.'}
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
                autoFocus
                returnKeyType="done"
                style={inputStyle}
              />
              <View style={styles.fieldMeta}>
                <Text style={[styles.requiredHint, { color: theme.colors.textMuted }]}>Minimo 2 caratteri</Text>
                <Text style={[styles.counter, { color: theme.colors.textSubtle }]}>{name.length}/40</Text>
              </View>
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
      </KeyboardAvoidingView>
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
    shadowOpacity: 0.2,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
  },
  handle: { width: 38, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 18 },
  title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.65 },
  subtitle: { fontSize: 12, lineHeight: 18, marginTop: 3, marginBottom: 18 },
  field: { marginBottom: 14 },
  input: { minHeight: 52, borderWidth: 1, paddingHorizontal: 15, paddingVertical: 12, fontSize: 15 },
  fieldMeta: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6, paddingHorizontal: 2 },
  requiredHint: { fontSize: 10, fontWeight: '600' },
  counter: { fontSize: 10, fontVariant: ['tabular-nums'] },
  quickRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  hint: { fontSize: 12, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  actionItem: { flex: 1 },
});
