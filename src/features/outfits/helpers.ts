import type { Garment, OutfitPlan, WornGarments } from '@/domain/types';
import { WEAR_ORDER } from '@/domain/types';
import { isValidIsoDate } from '@/utils/date';

/** Capi indossati in ordine di vestizione, saltando slot vuoti/eliminati. */
export function wornGarments(
  worn: WornGarments,
  resolve: (id: string | null) => Garment | undefined,
): Garment[] {
  return WEAR_ORDER.map((slot) => resolve(worn[slot])).filter(
    (g): g is Garment => g != null,
  );
}

export function hasAnyWorn(worn: WornGarments): boolean {
  return Object.values(worn).some((id) => id != null);
}

/** "gio 24 lug · Cena" — etichetta compatta per un outfit pianificato. */
export function formatPlan(plan: OutfitPlan | null): string | null {
  if (!plan?.date || !isValidIsoDate(plan.date)) return null;
  const d = new Date(`${plan.date}T12:00:00`);
  const label = d.toLocaleDateString('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return plan.event ? `${label} · ${plan.event}` : label;
}
