import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { Screen } from '@/components/Screen';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type Garment, type WardrobeSlot } from '@/domain/types';
import type { AvatarEnvironment } from '@/features/avatar/Avatar3D';
import { DressingRoom } from '@/features/avatar/DressingRoom';
import { hasAnyWorn, wornGarments } from '@/features/outfits/helpers';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { DemoGarmentPreview } from '@/features/wardrobe/DemoGarmentPreview';
import { isDemoGarment } from '@/features/wardrobe/seed';
import { hasRealGarmentPresentation } from '@/services/garment/assetReadiness';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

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
  const theme = useTheme();
  return isDemoGarment(garment) ? (
    <DemoGarmentPreview garment={garment} style={style} compact />
  ) : hasRealGarmentPresentation(garment) ? (
    <Image
      source={{ uri: garment.assetPreview.thumbnailUri }}
      style={[style, { backgroundColor: theme.colors.surfaceAlt }]}
      contentFit="contain"
    />
  ) : (
    <View style={[style, styles.quickAssetMissing, { backgroundColor: theme.colors.surfaceAlt }]}>
      <Ionicons name="warning-outline" size={20} color={theme.colors.danger} />
    </View>
  );
}

export default function HomeScreen() {
  const theme = useTheme();
  const router = useRouter();
  const isFocused = useIsFocused();
  const garments = useAppStore((state) => state.garments);
  const avatar = useAppStore((state) => state.avatar);
  const worn = useAppStore((state) => state.worn);
  const resolve = useAppStore((state) => state.garmentById);
  const toggleWear = useAppStore((state) => state.toggleWear);
  const saveCurrentOutfit = useAppStore((state) => state.saveCurrentOutfit);

  const [filter, setFilter] = useState<Filter>('all');
  const [saveVisible, setSaveVisible] = useState(false);
  const [environment, setEnvironment] = useState<AvatarEnvironment>('atelier');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const wornList = wornGarments(worn, resolve);
  const lookHasItems = hasAnyWorn(worn);
  const demoCount = garments.filter(isDemoGarment).length;
  const visibleGarments = useMemo(
    () =>
      (filter === 'all' ? garments : garments.filter((garment) => garment.slot === filter)).filter(
        (garment) =>
          garment.status === 'ready' &&
          (hasRealGarmentPresentation(garment) || isDemoGarment(garment)),
      ),
    [filter, garments],
  );

  const share = async () => {
    if (!lookHasItems) {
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

  const openSave = () => {
    if (lookHasItems) setSaveVisible(true);
    else Alert.alert('Il look è ancora vuoto', 'Scegli almeno un capo dal cambio rapido.');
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
    <Screen>
      <View style={[styles.appBar, { borderBottomColor: theme.colors.line }]}>
        <View style={styles.brandLockup}>
          <View style={[styles.brandMark, { backgroundColor: theme.colors.accent }]}>
            <View style={[styles.brandMarkCore, { backgroundColor: theme.colors.bg }]} />
          </View>
          <View>
            <Text style={[styles.brandEyebrow, { color: theme.colors.textMuted }]}>GET YOUR OUTFIT</Text>
            <Text style={[styles.appTitle, { color: theme.colors.text }]}>Studio</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Apri i look salvati"
          onPress={() => router.navigate('/outfits')}
          style={({ pressed }) => [
            styles.libraryShortcut,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
              opacity: pressed ? 0.68 : 1,
            },
          ]}
        >
          <Ionicons name="albums-outline" size={20} color={theme.colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <DressingRoom
          avatar={avatar}
          worn={worn}
          resolve={resolve}
          idPrefix="home-studio"
          variant="compact"
          height={390}
          active={isFocused}
          interactive
          environment={environment}
          wardrobeGarments={garments}
        />

        <View style={styles.controlRail}>
          <View style={[styles.environmentSwitch, { backgroundColor: theme.colors.surfaceAlt }]}>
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
                      backgroundColor: selected ? theme.colors.surfaceRaised : 'transparent',
                      opacity: pressed ? 0.65 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={14}
                    color={selected ? theme.colors.accent : theme.colors.textMuted}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.environmentLabel,
                      { color: selected ? theme.colors.text : theme.colors.textMuted },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Salva look"
            onPress={openSave}
            style={({ pressed }) => [
              styles.iconAction,
              { backgroundColor: theme.colors.accent, opacity: pressed ? 0.72 : 1 },
            ]}
          >
            <Ionicons name="bookmark-outline" size={19} color={theme.colors.accentInk} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Condividi look"
            onPress={share}
            style={({ pressed }) => [
              styles.iconAction,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.line,
                opacity: pressed ? 0.68 : 1,
              },
            ]}
          >
            <Ionicons name="share-outline" size={19} color={theme.colors.text} />
          </Pressable>
        </View>

        {savedNotice ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Apri il look ${savedNotice}`}
            accessibilityLiveRegion="polite"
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
              <Ionicons name="checkmark" size={13} color={theme.colors.accentInk} />
            </View>
            <Text numberOfLines={1} style={[styles.savedTitle, { color: theme.colors.text }]}>
              {savedNotice} salvato nei Look
            </Text>
            <Ionicons name="arrow-forward" size={16} color={theme.colors.accent} />
          </Pressable>
        ) : null}

        <View style={styles.quickHeader}>
          <View style={styles.quickHeading}>
            <Text style={[styles.quickTitle, { color: theme.colors.text }]}>Guardaroba rapido</Text>
            <Text style={[styles.quickCount, { color: theme.colors.textMuted }]}>
              {garments.length} {garments.length === 1 ? 'capo' : 'capi'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apri armadio"
            onPress={() => router.navigate('/wardrobe')}
            style={({ pressed }) => [styles.manage, { opacity: pressed ? 0.58 : 1 }]}
          >
            <Text style={[styles.manageText, { color: theme.colors.accent }]}>Armadio</Text>
            <Ionicons name="arrow-forward" size={15} color={theme.colors.accent} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {filters.map((item) => {
            const selected = filter === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setFilter(item.key)}
                style={({ pressed }) => [
                  styles.filterTab,
                  {
                    borderBottomColor: selected ? theme.colors.accent : 'transparent',
                    opacity: pressed ? 0.58 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterLabel,
                    { color: selected ? theme.colors.text : theme.colors.textMuted },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {demoCount ? (
          <Text style={[styles.presetNotice, { color: theme.colors.textMuted }]}>
            PRESET AVATAR · cambiano il colore delle mesh outfit incluse; non sono scansioni.
          </Text>
        ) : null}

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
                  accessibilityRole="button"
                  accessibilityLabel={selected ? `Rimuovi ${garment.name}` : `Indossa ${garment.name}`}
                  accessibilityState={{ selected }}
                  onPress={() => toggleGarment(garment)}
                  style={({ pressed }) => [
                    styles.quickCard,
                    {
                      backgroundColor: theme.colors.surfaceRaised,
                      borderColor: selected ? theme.colors.accent : theme.colors.line,
                      opacity: pressed ? 0.78 : 1,
                      shadowColor: theme.colors.shadow,
                    },
                  ]}
                >
                  <GarmentImage garment={garment} style={styles.quickImage} />
                  {selected ? (
                    <View style={[styles.quickCheck, { backgroundColor: theme.colors.accent }]}>
                      <Ionicons name="checkmark" size={12} color={theme.colors.accentInk} />
                    </View>
                  ) : null}
                  <Text numberOfLines={1} style={[styles.quickName, { color: theme.colors.text }]}>
                    {garment.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Aggiungi il primo capo nell'Armadio"
            onPress={() => router.navigate('/wardrobe')}
            style={({ pressed }) => [
              styles.emptyQuick,
              { backgroundColor: theme.colors.surface, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <View style={[styles.emptyIcon, { backgroundColor: theme.colors.accentSoft }]}>
              <Ionicons name="scan-outline" size={20} color={theme.colors.accent} />
            </View>
            <View style={styles.emptyCopy}>
              <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Digitalizza un capo</Text>
              <Text numberOfLines={1} style={[styles.emptySubtitle, { color: theme.colors.textMuted }]}>
                Comparirà qui pronto da provare.
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.textSubtle} />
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
  appBar: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '9deg' }],
  },
  brandMarkCore: { width: 7, height: 7, borderRadius: 2 },
  brandEyebrow: { fontSize: 7, fontWeight: '900', letterSpacing: 1.35, lineHeight: 9 },
  appTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.45, lineHeight: 24 },
  libraryShortcut: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 13,
  },
  content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 30 },
  controlRail: {
    alignSelf: 'stretch',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  environmentSwitch: {
    flex: 1,
    width: 0,
    minWidth: 0,
    flexShrink: 1,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 2,
    borderRadius: 12,
  },
  environmentButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 5,
    borderRadius: 10,
  },
  environmentLabel: { flexShrink: 1, fontSize: 8, fontWeight: '800', letterSpacing: 0.1 },
  iconAction: {
    width: 48,
    height: 48,
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 12,
  },
  savedNotice: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 12,
  },
  savedIcon: { width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
  savedTitle: { flex: 1, fontSize: 11, fontWeight: '800' },
  quickHeader: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  quickHeading: { flexDirection: 'row', alignItems: 'baseline', gap: 7 },
  quickTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.25 },
  quickCount: { fontSize: 10, fontWeight: '600' },
  manage: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingLeft: 12,
  },
  manageText: { fontSize: 11, fontWeight: '800' },
  filters: { paddingRight: 14, marginBottom: 9 },
  filterTab: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 2,
  },
  filterLabel: { fontSize: 10, fontWeight: '800' },
  quickList: { gap: 8, paddingRight: 14, paddingBottom: 3 },
  presetNotice: { marginBottom: 8, fontSize: 8, lineHeight: 12, fontWeight: '800', letterSpacing: 0.3 },
  quickCard: {
    width: 84,
    minHeight: 116,
    overflow: 'hidden',
    borderWidth: 1,
    borderRadius: 13,
    paddingBottom: 7,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  quickImage: { width: '100%', height: 88 },
  quickAssetMissing: { alignItems: 'center', justifyContent: 'center' },
  quickCheck: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickName: { fontSize: 10, fontWeight: '700', paddingHorizontal: 7, marginTop: 7 },
  emptyQuick: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 11,
  },
  emptyIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  emptyCopy: { flex: 1 },
  emptyTitle: { fontSize: 13, fontWeight: '800' },
  emptySubtitle: { fontSize: 10, marginTop: 2 },
});
