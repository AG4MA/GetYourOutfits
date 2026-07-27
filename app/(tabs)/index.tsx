import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type Garment, type WardrobeSlot } from '@/domain/types';
import type { AvatarEnvironment } from '@/features/avatar/Avatar3D';
import { DressingRoom } from '@/features/avatar/DressingRoom';
import { hasAnyWorn, wornGarments } from '@/features/outfits/helpers';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { isColorPhoto } from '@/utils/photo';

type Filter = 'all' | WardrobeSlot;

const ENVIRONMENTS: readonly {
  key: AvatarEnvironment;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: 'atelier', label: 'Atelier', icon: 'sunny-outline' },
  { key: 'loft', label: 'Loft', icon: 'business-outline' },
  { key: 'night', label: 'Night', icon: 'moon-outline' },
];

function GarmentImage({ garment, style }: { garment: Garment; style: object }) {
  return isColorPhoto(garment.photoUri) ? (
    <View style={[style, { backgroundColor: garment.photoUri }]} />
  ) : (
    <Image source={{ uri: garment.photoUri }} style={style} contentFit="cover" />
  );
}

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const garments = useAppStore((state) => state.garments);
  const avatar = useAppStore((state) => state.avatar);
  const worn = useAppStore((state) => state.worn);
  const resolve = useAppStore((state) => state.garmentById);
  const toggleWear = useAppStore((state) => state.toggleWear);
  const clearSlot = useAppStore((state) => state.clearSlot);
  const saveCurrentOutfit = useAppStore((state) => state.saveCurrentOutfit);

  const [filter, setFilter] = useState<Filter>('all');
  const [saveVisible, setSaveVisible] = useState(false);
  const [environment, setEnvironment] = useState<AvatarEnvironment>('atelier');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const wornList = wornGarments(worn, resolve);
  const visibleGarments = useMemo(
    () =>
      (filter === 'all' ? garments : garments.filter((garment) => garment.slot === filter)).filter(
        (garment) => garment.status !== 'failed',
      ),
    [filter, garments],
  );
  const share = async () => {
    if (!hasAnyWorn(worn)) {
      Alert.alert('Il look è ancora vuoto', 'Scegli almeno un capo dal cambio rapido.');
      return;
    }
    try {
      await Share.share({
        message: `Il mio look su Get Your Outfit: ${wornList.map((garment) => garment.name).join(', ')}`,
      });
    } catch {
      Alert.alert('Condivisione non riuscita', 'Riprova tra qualche istante.');
    }
  };

  const changeEnvironment = (nextEnvironment: AvatarEnvironment) => {
    setEnvironment(nextEnvironment);
    void Haptics.selectionAsync().catch(() => undefined);
  };

  const toggleGarment = (garment: Garment) => {
    toggleWear(garment.slot, garment.id);
    setSavedNotice(null);
    void Haptics.selectionAsync().catch(() => undefined);
  };

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Tutto' },
    ...WARDROBE_SLOTS.map((slot) => ({ key: slot, label: SLOT_LABEL[slot] })),
  ];

  return (
    <Screen title="Studio" subtitle="Il tuo spazio, il tuo guardaroba, un look alla volta.">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.environment}>
          <DressingRoom
            avatar={avatar}
            worn={worn}
            resolve={resolve}
            idPrefix="home-studio"
            variant="compact"
            interactive
            environment={environment}
            wardrobeGarments={garments}
          />
        </View>

        <View style={styles.sceneMeta}>
          <View style={styles.sceneName}>
            <View style={[styles.liveDot, { backgroundColor: theme.colors.success }]} />
            <Text style={[styles.sceneText, { color: theme.colors.textMuted }]}>Studio 3D · Avatar interattivo</Text>
          </View>
          <View style={styles.environmentSwitch}>
            {ENVIRONMENTS.map((item) => {
              const selected = item.key === environment;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`Ambiente ${item.label}`}
                  onPress={() => changeEnvironment(item.key)}
                  style={({ pressed }) => [
                    styles.environmentButton,
                    {
                      backgroundColor: selected ? theme.colors.accent : theme.colors.surfaceAlt,
                      opacity: pressed ? 0.72 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={12}
                    color={selected ? theme.colors.accentInk : theme.colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.environmentLabel,
                      { color: selected ? theme.colors.accentInk : theme.colors.textMuted },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {wornList.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.wornRow}
          >
            {wornList.map((garment) => (
              <Pressable
                key={garment.id}
                onPress={() => clearSlot(garment.slot)}
                style={({ pressed }) => [
                  styles.wornChip,
                  { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.68 : 1 },
                ]}
              >
                <Text style={[styles.wornChipText, { color: theme.colors.text }]}>
                  {garment.name}
                </Text>
                <Ionicons name="close" size={14} color={theme.colors.textMuted} />
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.actions}>
          <View style={styles.actionItem}>
            <Button
              label="Salva look"
              icon="bookmark-outline"
              onPress={() => {
                if (hasAnyWorn(worn)) setSaveVisible(true);
                else Alert.alert('Il look è ancora vuoto', 'Scegli almeno un capo dal cambio rapido.');
              }}
            />
          </View>
          <View style={styles.actionItem}>
            <Button label="Condividi" icon="share-outline" variant="secondary" onPress={share} />
          </View>
        </View>

        {savedNotice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Apri il look ${savedNotice}`}
            onPress={() => router.navigate('/outfits')}
            style={({ pressed }) => [
              styles.savedNotice,
              {
                backgroundColor: theme.colors.accentSoft,
                borderColor: theme.colors.accent,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <View style={[styles.savedIcon, { backgroundColor: theme.colors.accent }]}>
              <Ionicons name="checkmark" size={14} color={theme.colors.accentInk} />
            </View>
            <View style={styles.savedCopy}>
              <Text style={[styles.savedTitle, { color: theme.colors.text }]}>{savedNotice} salvato</Text>
              <Text style={[styles.savedSubtitle, { color: theme.colors.textMuted }]}>Disponibile nei tuoi Look</Text>
            </View>
            <Ionicons name="arrow-forward" size={16} color={theme.colors.accent} />
          </Pressable>
        ) : null}

        <View style={styles.quickHeader}>
          <View>
            <Text style={[styles.quickEyebrow, { color: theme.colors.accent }]}>CAMBIO RAPIDO</Text>
            <Text style={[styles.quickTitle, { color: theme.colors.text }]}>Prova in un tocco</Text>
          </View>
          <Pressable
            onPress={() => router.navigate('/wardrobe')}
            style={({ pressed }) => [styles.manage, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Text style={[styles.manageText, { color: theme.colors.accent }]}>Apri armadio</Text>
            <Ionicons name="arrow-forward" size={15} color={theme.colors.accent} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {filters.map((item) => (
            <Chip
              key={item.key}
              label={item.label}
              selected={filter === item.key}
              onPress={() => setFilter(item.key)}
            />
          ))}
        </ScrollView>

        {visibleGarments.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.quickList}
          >
            {visibleGarments.map((garment) => {
              const selected = worn[garment.slot] === garment.id;
              return (
                <Pressable
                  key={garment.id}
                  onPress={() => toggleGarment(garment)}
                  disabled={garment.status === 'processing'}
                  style={({ pressed }) => [
                    styles.quickCard,
                    {
                      backgroundColor: theme.colors.surfaceRaised,
                      borderColor: selected ? theme.colors.accent : 'transparent',
                      opacity: garment.status === 'processing' ? 0.55 : pressed ? 0.86 : 1,
                      shadowColor: theme.colors.shadow,
                    },
                  ]}
                >
                  <GarmentImage garment={garment} style={styles.quickImage} />
                  {garment.status === 'processing' || isColorPhoto(garment.photoUri) ? (
                    <View
                      style={[
                        styles.assetBadge,
                        {
                          backgroundColor:
                            garment.status === 'processing'
                              ? theme.colors.warning
                              : 'rgba(20,22,20,0.78)',
                        },
                      ]}
                    >
                      <Text style={styles.assetBadgeText}>
                        {garment.status === 'processing' ? 'ELABORAZIONE' : 'DEMO'}
                      </Text>
                    </View>
                  ) : null}
                  {selected ? (
                    <View style={[styles.quickCheck, { backgroundColor: theme.colors.accent }]}>
                      <Ionicons name="checkmark" size={13} color={theme.colors.accentInk} />
                    </View>
                  ) : null}
                  <Text numberOfLines={1} style={[styles.quickName, { color: theme.colors.text }]}>
                    {garment.name}
                  </Text>
                  <Text style={[styles.quickSlot, { color: theme.colors.textSubtle }]}>
                    {SLOT_LABEL[garment.slot]}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <Pressable
            onPress={() => router.navigate('/wardrobe')}
            style={[styles.emptyQuick, { backgroundColor: theme.colors.surface }]}
          >
            <View style={[styles.emptyIcon, { backgroundColor: theme.colors.accentSoft }]}>
              <Ionicons name="scan-outline" size={21} color={theme.colors.accent} />
            </View>
            <View style={styles.emptyCopy}>
              <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Aggiungi il primo capo</Text>
              <Text style={[styles.emptySubtitle, { color: theme.colors.textMuted }]}>
                Digitalizzalo nell’Armadio e provalo qui.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={19} color={theme.colors.textSubtle} />
          </Pressable>
        )}
      </ScrollView>

      <OutfitFormModal
        key={saveVisible ? 'save-open' : 'save-closed'}
        visible={saveVisible}
        mode="save"
        onCancel={() => setSaveVisible(false)}
        onSubmitForm={({ name, plan }) => {
          const saved = saveCurrentOutfit({
            name: name || `Look ${useAppStore.getState().outfits.length + 1}`,
            plan,
          });
          setSavedNotice(saved.name);
          setSaveVisible(false);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => undefined,
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 38 },
  environment: { position: 'relative' },
  sceneMeta: {
    gap: 9,
    paddingVertical: 11,
  },
  sceneName: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  sceneText: { fontSize: 10, fontWeight: '600' },
  environmentSwitch: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  environmentButton: {
    flex: 1,
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  environmentLabel: { fontSize: 8, fontWeight: '800', letterSpacing: 0.15 },
  wornRow: { gap: 7, paddingVertical: 3, paddingRight: 16 },
  wornChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  wornChipText: { fontSize: 11, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  actionItem: { flex: 1 },
  savedNotice: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 17,
  },
  savedIcon: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  savedCopy: { flex: 1 },
  savedTitle: { fontSize: 12, fontWeight: '800' },
  savedSubtitle: { fontSize: 10, marginTop: 1 },
  quickHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 30,
    marginBottom: 14,
  },
  quickEyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 1.35, marginBottom: 4 },
  quickTitle: { fontSize: 21, fontWeight: '700', letterSpacing: -0.55 },
  manage: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 5 },
  manageText: { fontSize: 11, fontWeight: '700' },
  filters: { gap: 8, paddingBottom: 15 },
  quickList: { gap: 10, paddingRight: 20, paddingBottom: 4 },
  quickCard: {
    width: 112,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderRadius: 18,
    paddingBottom: 10,
    shadowOpacity: 0.07,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  quickImage: { width: '100%', height: 126 },
  assetBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    minHeight: 22,
    justifyContent: 'center',
    paddingHorizontal: 7,
    borderRadius: 7,
  },
  assetBadgeText: { color: '#FFFFFF', fontSize: 7, fontWeight: '900', letterSpacing: 0.7 },
  quickCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickName: { fontSize: 12, fontWeight: '700', paddingHorizontal: 10, marginTop: 9 },
  quickSlot: {
    fontSize: 8,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    marginTop: 2,
  },
  emptyQuick: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 19,
    padding: 14,
  },
  emptyIcon: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  emptyCopy: { flex: 1 },
  emptyTitle: { fontSize: 14, fontWeight: '700' },
  emptySubtitle: { fontSize: 11, lineHeight: 16, marginTop: 2 },
});
