import { useMemo } from 'react';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  Image as SvgImage,
  Path,
  Rect,
} from 'react-native-svg';

import type { Avatar, Garment, WardrobeSlot, WornGarments } from '@/domain/types';
import { isColorPhoto } from '@/utils/photo';
import {
  SILHOUETTE,
  SILHOUETTE_BOX,
  hairDecorations,
  hairPaths,
} from './silhouettes';

interface AvatarViewProps {
  avatar: Avatar;
  worn: WornGarments;
  /** Risolutore capo per id: passato dallo store per disaccoppiare il rendering. */
  resolve: (id: string | null) => Garment | undefined;
  size?: number;
  /** Prefisso univoco per gli id delle clipPath (evita collisioni tra istanze). */
  idPrefix?: string;
  /** Posa puramente visuale: non modifica le misure o l'outfit salvato. */
  pose?: AvatarPose;
}

export type AvatarPose = 'relaxed' | 'confident';

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Rende un capo indossato: la foto ritagliata nella sagoma dello slot. */
function WornGarment({
  slot,
  garment,
  idPrefix,
}: {
  slot: WardrobeSlot;
  garment: Garment;
  idPrefix: string;
}) {
  const d = SILHOUETTE[slot];
  const box = SILHOUETTE_BOX[slot];
  const clipId = `${idPrefix}-clip-${slot}`;
  const asColor = isColorPhoto(garment.photoUri);
  return (
    <G opacity={garment.status === 'failed' ? 0.5 : garment.status === 'processing' ? 0.78 : 1}>
      {asColor ? (
        <Path d={d} fill={garment.photoUri} />
      ) : (
        <>
          <Defs>
            <ClipPath id={clipId}>
              <Path d={d} />
            </ClipPath>
          </Defs>
          <G clipPath={`url(#${clipId})`}>
            <SvgImage
              href={{ uri: garment.photoUri }}
              x={box.x}
              y={box.y}
              width={box.w}
              height={box.h}
              preserveAspectRatio="xMidYMid slice"
            />
          </G>
        </>
      )}
      <Path d={d} fill="black" opacity={0.06} />
      <Path
        d={d}
        fill="none"
        stroke="rgba(0,0,0,0.3)"
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </G>
  );
}

/**
 * L'"omino": corpo procedurale in SVG con proporzioni guidate da altezza/peso
 * e capi indossati renderizzati per slot. È volutamente leggero (il telefono
 * lo disegna da solo); i capi 3D veri arriveranno dal backend.
 */
export function AvatarView({
  avatar,
  worn,
  resolve,
  size = 300,
  idPrefix = 'av',
  pose = 'relaxed',
}: AvatarViewProps) {
  const hair = useMemo(() => hairPaths(avatar.hairStyle), [avatar.hairStyle]);
  const decorations = useMemo(
    () => hairDecorations(avatar.hairStyle),
    [avatar.hairStyle],
  );

  const skin = avatar.skinTone;
  const stretch = clamp(avatar.heightCm / 175, 0.88, 1.12);
  const girth = clamp(1 + (avatar.weightKg - 70) * 0.006, 0.82, 1.3);

  // Mostra il capo appena è nell'armadio (anche in elaborazione): l'utente
  // vede subito l'effetto, la ricostruzione 3D lo raffina dopo.
  const g = (slot: WardrobeSlot) => resolve(worn[slot]);

  const hairStroke = { stroke: 'rgba(0,0,0,0.25)', strokeWidth: 1.5 };
  const poseTransform = pose === 'confident' ? 'rotate(-1.4 120 380)' : undefined;
  const smilePath = pose === 'confident' ? 'M108,83 Q120,95 132,82' : 'M110,84 Q120,92 130,84';
  const wornCount = Object.values(worn).filter(Boolean).length;

  return (
    <Svg
      width={size}
      height={size * (430 / 240)}
      viewBox="0 -26 240 430"
      accessibilityRole="image"
      accessibilityLabel={`Il tuo avatar, posa ${pose === 'confident' ? 'sicura' : 'rilassata'}, ${wornCount} ${wornCount === 1 ? 'capo indossato' : 'capi indossati'}`}
    >
      <Ellipse cx={120} cy={386} rx={62 * girth} ry={8} fill="rgba(0,0,0,0.12)" />

      <G transform={poseTransform}>
        <G transform={`translate(120,380) scale(1,${stretch}) translate(-120,-380)`}>
          {/* I capelli posteriori stanno davvero dietro a corpo e vestiti. */}
          {hair.back ? (
            <Path d={hair.back} fill={avatar.hairColor} {...hairStroke} />
          ) : null}

        <G transform={`translate(120,0) scale(${girth},1) translate(-120,0)`}>
          {/* gambe */}
          <Path
            d="M104,236 L102,354"
            stroke={skin}
            strokeWidth={17}
            strokeLinecap="round"
          />
          <Path
            d="M136,236 L138,354"
            stroke={skin}
            strokeWidth={17}
            strokeLinecap="round"
          />
          <Ellipse cx={99} cy={366} rx={14} ry={9} fill={skin} />
          <Ellipse cx={141} cy={366} rx={14} ry={9} fill={skin} />

          {/* intimo base */}
          <Path
            d="M88,210 Q120,218 152,210 L148,262 L126,262 L120,246 L114,262 L92,262 Z"
            fill="#B9BAC3"
          />

          {/* capi parte bassa */}
          {(['bottom', 'shoes'] as WardrobeSlot[]).map((slot) => {
            const garment = g(slot);
            return garment ? (
              <WornGarment
                key={slot}
                slot={slot}
                garment={garment}
                idPrefix={idPrefix}
              />
            ) : null;
          })}

          {/* braccia */}
          <Path
            d="M84,124 Q68,152 67,208"
            stroke={skin}
            strokeWidth={13}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M156,124 Q172,152 173,208"
            stroke={skin}
            strokeWidth={13}
            strokeLinecap="round"
            fill="none"
          />

          {/* canottiera base */}
          <Path
            d="M80,118 Q120,108 160,118 L156,214 Q120,222 84,214 Z"
            fill="#CFCFD6"
          />

          {/* capi parte alta */}
          {(['top', 'jacket'] as WardrobeSlot[]).map((slot) => {
            const garment = g(slot);
            return garment ? (
              <WornGarment
                key={slot}
                slot={slot}
                garment={garment}
                idPrefix={idPrefix}
              />
            ) : null;
          })}
        </G>

        {/* collo e testa */}
        <Rect x={111} y={98} width={18} height={18} rx={6} fill={skin} />
        <Circle cx={86} cy={74} r={6} fill={skin} />
        <Circle cx={154} cy={74} r={6} fill={skin} />
        <Ellipse cx={120} cy={70} rx={34} ry={38} fill={skin} />

        {/* viso */}
        <Circle cx={107} cy={66} r={3.2} fill="#23242B" />
        <Circle cx={133} cy={66} r={3.2} fill="#23242B" />
        <Path
          d={smilePath}
          stroke="#23242B"
          strokeWidth={2.5}
          strokeLinecap="round"
          fill="none"
        />

        {/* capelli fronte + decorazioni */}
        {hair.front ? (
          <Path d={hair.front} fill={avatar.hairColor} {...hairStroke} />
        ) : null}
        {decorations.map((c, i) => (
          <Circle
            key={i}
            cx={c.cx}
            cy={c.cy}
            r={c.r}
            fill={avatar.hairColor}
            {...hairStroke}
          />
        ))}

        {/* cappello (sopra i capelli) */}
        {g('hat') ? (
          <WornGarment slot="hat" garment={g('hat')!} idPrefix={idPrefix} />
        ) : null}
        </G>
      </G>
    </Svg>
  );
}
