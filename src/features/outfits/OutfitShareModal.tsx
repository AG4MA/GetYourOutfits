import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { Alert, Modal, Share, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Button } from '@/components/Button';
import type { Avatar, Garment, WornGarments } from '@/domain/types';
import { AvatarView } from '@/features/avatar/AvatarView';
import { useTheme } from '@/theme/ThemeProvider';

import { wornGarments } from './helpers';

interface OutfitShareModalProps {
  visible: boolean;
  title: string;
  avatar: Avatar;
  worn: WornGarments;
  resolve: (id: string | null) => Garment | undefined;
  onClose: () => void;
}

export function OutfitShareModal({
  visible,
  title,
  avatar,
  worn,
  resolve,
  onClose,
}: OutfitShareModalProps) {
  if (!visible) return null;
  return (
    <OutfitShareContent
      title={title}
      avatar={avatar}
      worn={worn}
      resolve={resolve}
      onClose={onClose}
    />
  );
}

type OutfitShareContentProps = Omit<OutfitShareModalProps, 'visible'>;

function OutfitShareContent({ title, avatar, worn, resolve, onClose }: OutfitShareContentProps) {
  const theme = useTheme();
  const cardRef = useRef<View>(null);
  const [sharing, setSharing] = useState(false);
  const items = wornGarments(worn, resolve);

  const shareImage = async () => {
    if (!cardRef.current || sharing) return;
    setSharing(true);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        await Share.share({ message: `${title}: ${items.map((item) => item.name).join(', ')}` });
        return;
      }
      const uri = await captureRef(cardRef, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
      });
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: `Condividi ${title}`,
      });
    } catch {
      Alert.alert('Condivisione non riuscita', 'Riprova tra qualche istante.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: theme.colors.surface }]}
        >
          <Text style={[styles.modalTitle, { color: theme.colors.text }]}>Il tuo look è pronto</Text>
          <Text style={[styles.modalSubtitle, { color: theme.colors.textMuted }]}>Anteprima dell’immagine da condividere</Text>

          <View ref={cardRef} collapsable={false} style={styles.shareCard}>
            <View style={styles.brandRow}>
              <Text style={styles.brand}>GET YOUR OUTFIT</Text>
              <View style={styles.brandDot} />
            </View>
            <Text numberOfLines={2} style={styles.lookTitle}>{title}</Text>
            <View style={styles.avatarStage}>
              <AvatarView avatar={avatar} worn={worn} resolve={resolve} size={230} idPrefix="share" />
            </View>
            <Text numberOfLines={2} style={styles.items}>
              {items.map((item) => item.name).join('  ·  ')}
            </Text>
            <Text style={styles.signature}>Creato con GetYourOutfit</Text>
          </View>

          <View style={styles.actions}>
            <View style={styles.actionItem}>
              <Button label="Chiudi" variant="secondary" onPress={onClose} />
            </View>
            <View style={styles.actionItem}>
              <Button label="Condividi immagine" loading={sharing} onPress={shareImage} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: 'rgba(10,10,16,0.72)' },
  sheet: { borderRadius: 22, padding: 16 },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  modalSubtitle: { fontSize: 13, marginTop: 2, marginBottom: 14 },
  shareCard: { aspectRatio: 0.82, borderRadius: 18, overflow: 'hidden', padding: 20, backgroundColor: '#F2F1EC' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  brand: { color: '#2742E3', fontSize: 10, fontWeight: '900', letterSpacing: 1.4 },
  brandDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#2742E3' },
  lookTitle: { color: '#1C1D26', fontSize: 26, lineHeight: 30, fontWeight: '800', letterSpacing: -0.6, marginTop: 8 },
  avatarStage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  items: { color: '#4F5160', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  signature: { color: '#7B7C87', fontSize: 9, textAlign: 'center', marginTop: 8, letterSpacing: 0.4 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionItem: { flex: 1 },
});
