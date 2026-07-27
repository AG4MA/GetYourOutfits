import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type Garment, type WardrobeSlot } from '@/domain/types';
import { DressingRoom } from '@/features/avatar/DressingRoom';
import { hasAnyWorn, wornGarments } from '@/features/outfits/helpers';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { isColorPhoto } from '@/utils/photo';

type Filter = 'all' | WardrobeSlot;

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
    await Share.share({
      message: `Il mio look su Get Your Outfit: ${wornList.map((garment) => garment.name).join(', ')}`,
    }).catch(() => undefined);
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
            wardrobeGarments={garments}
          />
        </View>

        <View style={styles.sceneMeta}>
          <View style={styles.sceneName}>
            <View style={[styles.liveDot, { backgroundColor: theme.colors.success }]} />
            <Text style={[styles.sceneText, { color: theme.colors.textMuted }]}>Studio personale · Ambiente 01</Text>
          </View>
          <View style={styles.sceneDots}>
            <View style={[styles.sceneDotActive, { backgroundColor: theme.colors.accent }]} />
            <View style={[styles.sceneDot, { backgroundColor: theme.colors.line }]} />
            <View style={[styles.sceneDot, { backgroundColor: theme.colors.line }]} />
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
                  onPress={() => toggleWear(garment.slot, garment.id)}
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
          saveCurrentOutfit({
            name: name || `Look ${useAppStore.getState().outfits.length + 1}`,
            plan,
          });
          setSaveVisible(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 38 },
  environment: { position: 'relative' },
  sceneMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
  },
  sceneName: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  liveDot: { width: 6, height: 6, borderRadius: 3 },
  sceneText: { fontSize: 10, fontWeight: '600' },
  sceneDots: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sceneDotActive: { width: 14, height: 4, borderRadius: 2 },
  sceneDot: { width: 4, height: 4, borderRadius: 2 },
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
