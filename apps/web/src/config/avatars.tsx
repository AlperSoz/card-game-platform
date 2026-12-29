import { DEFAULT_AVATAR_CONFIG, type AvatarConfig } from "@talo/protocol";
import type { ReactNode } from "react";

export type AvatarSlot = "base" | "outfit" | "hair" | "eyewear" | "jewelry";

export const AVATAR_VIEWBOX = {
  width: 240,
  height: 280
} as const;

export interface AvatarRenderContext {
  skinBase: string;
  skinShadow: string;
  skinHighlight: string;
  lipColor: string;
  accentGold: string;
  isDealer: boolean;
}

/**
 * Swap-ready layer descriptor.
 * v1 ships pixel-aligned layered Art-Deco SVGs (`kind: "svg"`).
 * Future Blender pre-rendered transparent `.webp` busts from the same locked
 * camera can replace any single item or entire slot using `kind: "sprite"`.
 */
export type AvatarLayerAsset =
  | {
      kind: "svg";
      renderBack?: (ctx: AvatarRenderContext) => ReactNode;
      render: (ctx: AvatarRenderContext) => ReactNode;
    }
  | {
      kind: "sprite";
      src: string;
      backSrc?: string;
    };

export interface AvatarSkinToneMeta {
  base: string;
  shadow: string;
  highlight: string;
  lip: string;
}

export interface AvatarItemDefinition {
  id: string;
  slot: AvatarSlot;
  name: string;
  subtitle: string;
  swatch: string;
  asset: AvatarLayerAsset;
  tone?: AvatarSkinToneMeta;
  isAnimal?: boolean;
}

export const AVATAR_SLOT_META: ReadonlyArray<{
  slot: AvatarSlot;
  label: string;
  shortLabel: string;
}> = [
  { slot: "base", label: "Character / Tone", shortLabel: "Base" },
  { slot: "outfit", label: "Outfit", shortLabel: "Outfit" },
  { slot: "hair", label: "Hairstyle", shortLabel: "Hair" },
  { slot: "eyewear", label: "Eyewear", shortLabel: "Eyes" },
  { slot: "jewelry", label: "Jewelry", shortLabel: "Jewelry" }
];

function renderHumanBase(ctx: AvatarRenderContext): ReactNode {
  return (
    <g data-avatar-part="base">
      {/* Subtle shoulders foundation underneath outfit neckline */}
      <path
        d="M54 205 C56 176 80 162 120 162 C160 162 184 176 186 205 L192 280 L48 280 Z"
        fill={ctx.skinShadow}
      />
      {/* Neck */}
      <path
        d="M101 128 L139 128 L143 174 C132 186 108 186 97 174 Z"
        fill={ctx.skinBase}
      />
      {/* Neck chiaroscuro shadow under chin */}
      <path
        d="M101 128 L139 128 L140 148 C131 157 109 157 100 148 Z"
        fill={ctx.skinShadow}
        opacity={0.55}
      />
      {/* Collarbone warm highlight */}
      <path
        d="M106 174 Q120 180 134 174"
        fill="none"
        stroke={ctx.skinHighlight}
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.38}
      />
      {/* Ears */}
      <ellipse cx="75" cy="94" rx="7.5" ry="12" fill={ctx.skinShadow} />
      <ellipse cx="76.5" cy="94" rx="4.2" ry="7.8" fill={ctx.skinBase} opacity={0.65} />
      <ellipse cx="165" cy="94" rx="7.5" ry="12" fill={ctx.skinShadow} />
      <ellipse cx="163.5" cy="94" rx="4.2" ry="7.8" fill={ctx.skinBase} opacity={0.65} />

      {/* Sculpted Art-Deco Head */}
      <path
        d="M78 82 C78 48 96 36 120 36 C144 36 162 48 162 82 C162 104 156 122 142 134 C134 141 127 143 120 143 C113 143 106 141 98 134 C84 122 78 104 78 82 Z"
        fill={ctx.skinBase}
      />
      {/* Warm overhead key light on forehead & cheekbones */}
      <ellipse cx="120" cy="60" rx="26" ry="14" fill={ctx.skinHighlight} opacity={0.28} />
      <ellipse cx="97" cy="100" rx="10" ry="7" fill={ctx.skinHighlight} opacity={0.2} />
      <ellipse cx="143" cy="100" rx="10" ry="7" fill={ctx.skinHighlight} opacity={0.2} />
      {/* Sculpted jawline & side shading */}
      <path
        d="M78 88 C78 108 85 123 98 134 C105 140 112 142 120 143 C106 138 94 126 89 109 C86 99 84 91 84 82 Z"
        fill={ctx.skinShadow}
        opacity={0.42}
      />
      <path
        d="M162 88 C162 108 155 123 142 134 C135 140 128 142 120 143 C134 138 146 126 151 109 C154 99 156 91 156 82 Z"
        fill={ctx.skinShadow}
        opacity={0.34}
      />
      {/* Left warm gold edge rim light (overhead lounge lamp feel) */}
      <path
        d="M84 62 C80 73 79 90 83 106"
        fill="none"
        stroke={ctx.accentGold}
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.32}
      />

      {/* Eyebrows */}
      <path
        d="M91 77 Q101 72 111 76"
        fill="none"
        stroke="#1C1917"
        strokeWidth={3.1}
        strokeLinecap="round"
        opacity={0.86}
      />
      <path
        d="M129 76 Q139 72 149 77"
        fill="none"
        stroke="#1C1917"
        strokeWidth={3.1}
        strokeLinecap="round"
        opacity={0.86}
      />

      {/* Eyes */}
      <ellipse cx="101" cy="87" rx="7.6" ry="4.4" fill="#F5F0E6" />
      <circle cx="101" cy="87" r="3.4" fill="#1C1D24" />
      <circle cx="99.8" cy="85.8" r="1.2" fill="#FFFDF8" />
      <path
        d="M92.5 85.8 Q101 81 109.5 85.8"
        fill="none"
        stroke="#1A1716"
        strokeWidth={2}
        strokeLinecap="round"
      />

      <ellipse cx="139" cy="87" rx="7.6" ry="4.4" fill="#F5F0E6" />
      <circle cx="139" cy="87" r="3.4" fill="#1C1D24" />
      <circle cx="137.8" cy="85.8" r="1.2" fill="#FFFDF8" />
      <path
        d="M130.5 85.8 Q139 81 147.5 85.8"
        fill="none"
        stroke="#1A1716"
        strokeWidth={2}
        strokeLinecap="round"
      />

      {/* Nose */}
      <path
        d="M120 84 L117 104 Q120 108 125 105"
        fill="none"
        stroke={ctx.skinShadow}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={0.78}
      />
      <path
        d="M120 85 L120.5 100"
        fill="none"
        stroke={ctx.skinHighlight}
        strokeWidth={1.5}
        strokeLinecap="round"
        opacity={0.35}
      />

      {/* Relaxed confident lounge half-smile */}
      <path
        d="M107 120 Q120 126.5 133 118.5"
        fill="none"
        stroke={ctx.lipColor}
        strokeWidth={2.8}
        strokeLinecap="round"
      />
      <path
        d="M111 124.2 Q120 128 128.5 123.5"
        fill="none"
        stroke={ctx.skinShadow}
        strokeWidth={1.4}
        strokeLinecap="round"
        opacity={0.45}
      />
    </g>
  );
}

function renderFoxBase(): ReactNode {
  return (
    <g data-avatar-part="base" data-avatar-species="fox">
      {/* Fur neck & chest tuft */}
      <path d="M54 205 C56 176 80 162 120 162 C160 162 184 176 186 205 L192 280 L48 280 Z" fill="#9A4216" />
      <path d="M98 128 L142 128 L146 176 C132 188 108 188 94 176 Z" fill="#C45B1F" />
      <path d="M107 136 L133 136 L128 180 Q120 186 112 180 Z" fill="#F2E4CE" />
      {/* Tall pointed fox ears */}
      <path d="M78 72 L64 20 L106 46 Z" fill="#B84F18" />
      <path d="M64 20 L74 42 L84 32 Z" fill="#231915" />
      <path d="M77 62 L71 32 L98 48 Z" fill="#F0DFC7" />
      <path d="M162 72 L176 20 L134 46 Z" fill="#B84F18" />
      <path d="M176 20 L166 42 L156 32 Z" fill="#231915" />
      <path d="M163 62 L169 32 L142 48 Z" fill="#F0DFC7" />
      {/* Sculpted fox head with cheek tufts */}
      <path
        d="M78 78 C78 48 96 38 120 38 C144 38 162 48 162 78 L178 99 L154 118 L140 138 Q120 148 100 138 L86 118 L62 99 Z"
        fill="#CC5E1E"
      />
      {/* Warm cream lower cheeks & snout */}
      <path
        d="M66 99 L94 98 L120 112 L146 98 L174 99 L152 120 L136 138 Q120 147 104 138 L88 120 Z"
        fill="#F2E4CE"
      />
      {/* Tapered snout bridge */}
      <path d="M108 92 L120 86 L132 92 L128 118 L112 118 Z" fill="#D96D2A" />
      <ellipse cx="120" cy="116" rx="14" ry="9" fill="#F5EBDC" />
      {/* Glossy dark nose & sly smile */}
      <path d="M111 112 Q120 107 129 112 Q125 121 120 121 Q115 121 111 112 Z" fill="#1B1817" />
      <path d="M115 112 Q119 110 123 112" stroke="#FFFFFF" strokeWidth="1.2" opacity={0.35} fill="none" strokeLinecap="round" />
      <path d="M109 128 Q120 133 131 127" stroke="#2D1E19" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {/* Expressive golden eyes */}
      <ellipse cx="101" cy="87" rx="8" ry="4.8" fill="#1D1A18" />
      <ellipse cx="101" cy="87" rx="5.2" ry="3.8" fill="#E5B869" />
      <ellipse cx="101" cy="87" rx="2" ry="3.4" fill="#151313" />
      <circle cx="99.3" cy="85.4" r="1.2" fill="#FFFDF8" />
      <ellipse cx="139" cy="87" rx="8" ry="4.8" fill="#1D1A18" />
      <ellipse cx="139" cy="87" rx="5.2" ry="3.8" fill="#E5B869" />
      <ellipse cx="139" cy="87" rx="2" ry="3.4" fill="#151313" />
      <circle cx="137.3" cy="85.4" r="1.2" fill="#FFFDF8" />
    </g>
  );
}

function renderHoundBase(): ReactNode {
  return (
    <g data-avatar-part="base" data-avatar-species="hound">
      {/* Sleek dark Doberman neck & shoulders */}
      <path d="M54 205 C56 176 80 162 120 162 C160 162 184 176 186 205 L192 280 L48 280 Z" fill="#1B191B" />
      <path d="M97 128 L143 128 L146 176 C132 188 108 188 94 176 Z" fill="#272427" />
      <path d="M107 148 L120 166 L133 148 L129 180 Q120 185 111 180 Z" fill="#9D5E32" />
      {/* Cropped upright Doberman ears */}
      <path d="M82 68 L74 14 L104 42 Z" fill="#201D20" />
      <path d="M84 60 L78 24 L98 44 Z" fill="#8C522B" opacity={0.75} />
      <path d="M158 68 L166 14 L136 42 Z" fill="#201D20" />
      <path d="M156 60 L162 24 L142 44 Z" fill="#8C522B" opacity={0.75} />
      {/* Angular obsidian head */}
      <path
        d="M82 78 C82 48 98 36 120 36 C142 36 158 48 158 78 C158 104 152 128 139 140 Q120 148 101 140 C88 128 82 104 82 78 Z"
        fill="#272428"
      />
      {/* Warm tan Doberman brow dots */}
      <ellipse cx="101" cy="74" rx="5.2" ry="3.2" fill="#AD6736" />
      <ellipse cx="139" cy="74" rx="5.2" ry="3.2" fill="#AD6736" />
      {/* Defined angular muzzle with tan markings */}
      <path d="M102 98 L120 92 L138 98 L135 130 Q120 141 105 130 Z" fill="#9C5D32" />
      <path d="M108 92 L120 84 L132 92 L128 114 L112 114 Z" fill="#2C282C" />
      {/* Glossy dark nose */}
      <path d="M109 112 Q120 105 131 112 Q126 122 120 122 Q114 122 109 112 Z" fill="#121012" />
      <path d="M114 111 Q120 108 125 111" stroke="#FFFFFF" strokeWidth="1.2" opacity={0.3} fill="none" strokeLinecap="round" />
      <path d="M108 129 Q120 132 132 128" stroke="#181517" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* Sharp amber eyes */}
      <ellipse cx="101" cy="87" rx="7.5" ry="4.4" fill="#161417" />
      <circle cx="101" cy="87" r="3.6" fill="#C9923F" />
      <circle cx="101" cy="87" r="1.8" fill="#121012" />
      <circle cx="99.6" cy="85.6" r="1.1" fill="#FFFDF8" />
      <ellipse cx="139" cy="87" rx="7.5" ry="4.4" fill="#161417" />
      <circle cx="139" cy="87" r="3.6" fill="#C9923F" />
      <circle cx="139" cy="87" r="1.8" fill="#121012" />
      <circle cx="137.6" cy="85.6" r="1.1" fill="#FFFDF8" />
    </g>
  );
}

function renderPantherBase(): ReactNode {
  return (
    <g data-avatar-part="base" data-avatar-species="panther">
      {/* Matte charcoal-black feline neck & shoulders */}
      <path d="M54 205 C56 176 80 162 120 162 C160 162 184 176 186 205 L192 280 L48 280 Z" fill="#15171E" />
      <path d="M97 128 L143 128 L146 176 C132 188 108 188 94 176 Z" fill="#1F222C" />
      {/* Rounded sleek panther ears */}
      <circle cx="84" cy="48" r="15" fill="#1F222C" />
      <circle cx="84" cy="49" r="8" fill="#35313E" />
      <circle cx="156" cy="48" r="15" fill="#1F222C" />
      <circle cx="156" cy="49" r="8" fill="#35313E" />
      {/* Sleek feline head */}
      <path
        d="M78 82 C78 48 96 36 120 36 C144 36 162 48 162 82 C162 108 153 128 139 138 Q120 146 101 138 C87 128 78 108 78 82 Z"
        fill="#232631"
      />
      {/* Warm gold edge rim highlight */}
      <path d="M84 62 C80 73 79 90 83 106" fill="none" stroke="#E5B869" strokeWidth={1.6} opacity={0.32} strokeLinecap="round" />
      {/* Subtle feline muzzle pads */}
      <ellipse cx="109" cy="119" rx="12" ry="9" fill="#2F3341" />
      <ellipse cx="131" cy="119" rx="12" ry="9" fill="#2F3341" />
      {/* Nose & cool smirk */}
      <path d="M111 110 Q120 106 129 110 L120 118 Z" fill="#121318" />
      <path d="M120 118 L120 124 M110 125 Q120 131 131 124" stroke="#111217" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      {/* Whiskers */}
      <g stroke="#6C7282" strokeWidth="1" opacity={0.45}>
        <line x1="98" y1="117" x2="72" y2="113" />
        <line x1="98" y1="121" x2="70" y2="124" />
        <line x1="142" y1="117" x2="168" y2="113" />
        <line x1="142" y1="121" x2="170" y2="124" />
      </g>
      {/* Luminous warm gold cat eyes */}
      <ellipse cx="101" cy="87" rx="8.2" ry="4.5" fill="#111216" />
      <ellipse cx="101" cy="87" rx="5.8" ry="3.8" fill="#F0C97E" />
      <ellipse cx="101" cy="87" rx="1.6" ry="3.5" fill="#111216" />
      <circle cx="99" cy="85.4" r="1.2" fill="#FFFDF8" />
      <ellipse cx="139" cy="87" rx="8.2" ry="4.5" fill="#111216" />
      <ellipse cx="139" cy="87" rx="5.8" ry="3.8" fill="#F0C97E" />
      <ellipse cx="139" cy="87" rx="1.6" ry="3.5" fill="#111216" />
      <circle cx="137" cy="85.4" r="1.2" fill="#FFFDF8" />
    </g>
  );
}

const AVATAR_BASES: readonly AvatarItemDefinition[] = [
  {
    id: "base-warm-ivory",
    slot: "base",
    name: "Warm Ivory",
    subtitle: "Skin Tone",
    swatch: "#E4C0A0",
    tone: {
      base: "#E4C0A0",
      shadow: "#B68A6B",
      highlight: "#F7DEC7",
      lip: "#9F5D52"
    },
    asset: { kind: "svg", render: renderHumanBase }
  },
  {
    id: "base-cool-porcelain",
    slot: "base",
    name: "Cool Porcelain",
    subtitle: "Skin Tone",
    swatch: "#EBD2C5",
    tone: {
      base: "#EBD2C5",
      shadow: "#BA9A8F",
      highlight: "#FCF0E8",
      lip: "#AD6868"
    },
    asset: { kind: "svg", render: renderHumanBase }
  },
  {
    id: "base-golden-olive",
    slot: "base",
    name: "Golden Olive",
    subtitle: "Skin Tone",
    swatch: "#C89B74",
    tone: {
      base: "#C89B74",
      shadow: "#916745",
      highlight: "#E4BF99",
      lip: "#8E4F45"
    },
    asset: { kind: "svg", render: renderHumanBase }
  },
  {
    id: "base-amber-bronze",
    slot: "base",
    name: "Amber Bronze",
    subtitle: "Skin Tone",
    swatch: "#A4724E",
    tone: {
      base: "#A4724E",
      shadow: "#72472B",
      highlight: "#C9966E",
      lip: "#723D34"
    },
    asset: { kind: "svg", render: renderHumanBase }
  },
  {
    id: "base-rich-espresso",
    slot: "base",
    name: "Rich Espresso",
    subtitle: "Skin Tone",
    swatch: "#6E4935",
    tone: {
      base: "#6E4935",
      shadow: "#462A1C",
      highlight: "#94684F",
      lip: "#5A302B"
    },
    asset: { kind: "svg", render: renderHumanBase }
  },
  {
    id: "base-noir-fox",
    slot: "base",
    name: "Red Fox",
    subtitle: "Lounge Animal",
    swatch: "#CC5E1E",
    isAnimal: true,
    tone: {
      base: "#CC5E1E",
      shadow: "#9A4216",
      highlight: "#F2E4CE",
      lip: "#2D1E19"
    },
    asset: { kind: "svg", render: renderFoxBase }
  },
  {
    id: "base-noir-hound",
    slot: "base",
    name: "Doberman Hound",
    subtitle: "Lounge Animal",
    swatch: "#272428",
    isAnimal: true,
    tone: {
      base: "#272428",
      shadow: "#1B191B",
      highlight: "#9C5D32",
      lip: "#181517"
    },
    asset: { kind: "svg", render: renderHoundBase }
  },
  {
    id: "base-noir-panther",
    slot: "base",
    name: "Noir Panther",
    subtitle: "Lounge Animal",
    swatch: "#232631",
    isAnimal: true,
    tone: {
      base: "#232631",
      shadow: "#15171E",
      highlight: "#3C4050",
      lip: "#111217"
    },
    asset: { kind: "svg", render: renderPantherBase }
  }
];

function renderTailoredJacket(opts: {
  jacket: string;
  jacketDark: string;
  lapel: string;
  shirt: string;
  tie?: string | undefined;
  pocketSquare?: string | undefined;
  trim?: string | undefined;
  bowTie?: string | undefined;
}): ReactNode {
  return (
    <g data-avatar-part="outfit">
      {/* Main jacket torso & shoulders */}
      <path
        d="M28 280 L34 218 C38 184 64 166 96 158 L120 178 L144 158 C176 166 202 184 206 218 L212 280 Z"
        fill={opts.jacket}
      />
      {/* Left/Right shoulder shading */}
      <path
        d="M28 280 L34 218 C38 184 64 166 96 158 L92 212 L78 280 Z"
        fill={opts.jacketDark}
        opacity={0.45}
      />
      <path
        d="M212 280 L206 218 C202 184 176 166 144 158 L148 212 L162 280 Z"
        fill={opts.jacketDark}
        opacity={0.55}
      />
      {/* Shirt V-neck */}
      <path d="M97 160 L120 242 L143 160 L120 174 Z" fill={opts.shirt} />
      {/* Shirt collar wings */}
      <path d="M98 158 L120 178 L104 185 L92 167 Z" fill={opts.shirt} stroke="#0E0F12" strokeOpacity={0.18} />
      <path d="M142 158 L120 178 L136 185 L148 167 Z" fill={opts.shirt} stroke="#0E0F12" strokeOpacity={0.18} />
      {/* Optional necktie or bowtie */}
      {opts.tie && (
        <>
          <path d="M114 177 L126 177 L123 189 L117 189 Z" fill={opts.tie} />
          <path d="M117 189 L123 189 L127 236 L120 248 L113 236 Z" fill={opts.tie} />
        </>
      )}
      {opts.bowTie && (
        <g fill={opts.bowTie}>
          <path d="M106 172 L120 180 L106 188 Z" />
          <path d="M134 172 L120 180 L134 188 Z" />
          <rect x="116" y="175" width="8" height="10" rx="2" fill={opts.trim ?? "#E5B869"} />
        </g>
      )}
      {/* Sculpted lapels */}
      <path
        d="M96 158 L74 176 L85 200 L76 208 L118 256 L112 200 Z"
        fill={opts.lapel}
        stroke={opts.trim ?? "rgba(255,255,255,0.06)"}
        strokeWidth={opts.trim ? 1.4 : 0.8}
      />
      <path
        d="M144 158 L166 176 L155 200 L164 208 L122 256 L128 200 Z"
        fill={opts.lapel}
        stroke={opts.trim ?? "rgba(255,255,255,0.06)"}
        strokeWidth={opts.trim ? 1.4 : 0.8}
      />
      {/* Jacket buttons */}
      <circle cx="120" cy="260" r="3.4" fill={opts.trim ?? "#0E0F12"} />
      {/* Pocket square */}
      {opts.pocketSquare && (
        <path
          d="M158 232 L170 222 L176 230 L182 224 L184 235 L156 235 Z"
          fill={opts.pocketSquare}
        />
      )}
      {/* Warm gold rim highlight on left shoulder */}
      <path
        d="M36 218 C40 186 64 168 95 160"
        fill="none"
        stroke="#E5B869"
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.3}
      />
    </g>
  );
}

const AVATAR_OUTFITS: readonly AvatarItemDefinition[] = [
  {
    id: "outfit-charcoal-blazer",
    slot: "outfit",
    name: "Charcoal Blazer",
    subtitle: "Lounge Tailored",
    swatch: "#262A36",
    asset: {
      kind: "svg",
      render: (ctx) =>
        renderTailoredJacket({
          jacket: ctx.isDealer ? "#1D2029" : "#262A36",
          jacketDark: "#14161D",
          lapel: ctx.isDealer ? "#13151B" : "#1C1F29",
          shirt: "#EFECE5",
          bowTie: ctx.isDealer ? "#181A20" : undefined,
          tie: ctx.isDealer ? undefined : "#2B303E",
          pocketSquare: "#E5B869",
          trim: ctx.isDealer ? "#E5B869" : undefined
        })
    }
  },
  {
    id: "outfit-ivory-vest",
    slot: "outfit",
    name: "Ivory Waistcoat",
    subtitle: "Classic Deco",
    swatch: "#E8E0CE",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="outfit">
          {/* Rolled ivory dress shirt sleeves */}
          <path
            d="M30 280 L36 216 C40 184 65 166 96 158 L120 176 L144 158 C175 166 200 184 204 216 L210 280 Z"
            fill="#F4F0E6"
          />
          {/* Waistcoat body */}
          <path
            d="M66 170 L98 160 L120 208 L142 160 L174 170 L178 280 L62 280 Z"
            fill="#DED4BE"
            stroke="#9E8B67"
            strokeOpacity={0.35}
          />
          <path d="M62 280 L66 170 L92 170 L90 280 Z" fill="#C4B699" opacity={0.4} />
          <path d="M178 280 L174 170 L148 170 L150 280 Z" fill="#C4B699" opacity={0.45} />
          {/* Waistcoat lapels */}
          <path d="M98 160 L120 212 L103 218 L86 168 Z" fill="#ECE4D2" stroke="#B7A27A" strokeWidth={1.1} />
          <path d="M142 160 L120 212 L137 218 L154 168 Z" fill="#ECE4D2" stroke="#B7A27A" strokeWidth={1.1} />
          {/* Collar + dark silk tie */}
          <path d="M98 158 L120 178 L103 185 L92 166 Z" fill="#FAF7F0" stroke="#1B1E26" strokeOpacity={0.14} />
          <path d="M142 158 L120 178 L137 185 L148 166 Z" fill="#FAF7F0" stroke="#1B1E26" strokeOpacity={0.14} />
          <path d="M114 176 L126 176 L123 188 L117 188 Z" fill="#2A2322" />
          <path d="M117 188 L123 188 L125 206 L120 216 L115 206 Z" fill="#2A2322" />
          {/* Brass buttons */}
          {[224, 244, 264].map((cy) => (
            <circle key={cy} cx="120" cy={cy} r="3.2" fill="#E5B869" stroke="#7A5A20" strokeWidth={0.8} />
          ))}
        </g>
      )
    }
  },
  {
    id: "outfit-noir-turtleneck",
    slot: "outfit",
    name: "Noir Turtleneck",
    subtitle: "Minimalist Velvet",
    swatch: "#171920",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="outfit">
          <path
            d="M28 280 L34 218 C39 184 65 166 96 158 L144 158 C175 166 201 184 206 218 L212 280 Z"
            fill="#171920"
          />
          <path
            d="M36 218 C40 186 64 169 96 160"
            fill="none"
            stroke="#E5B869"
            strokeWidth={1.6}
            opacity={0.28}
          />
          {/* Ribbed mock/turtleneck collar */}
          <path
            d="M93 150 C96 144 144 144 147 150 L150 182 C136 192 104 192 90 182 Z"
            fill="#1D202A"
            stroke="#2B2F3B"
            strokeWidth={1}
          />
          {[156, 165, 174].map((y) => (
            <path
              key={y}
              d={`M93 ${y} Q120 ${y + 6} 147 ${y}`}
              fill="none"
              stroke="#2C303D"
              strokeWidth={1.2}
              opacity={0.75}
            />
          ))}
          <path
            d="M68 206 C70 232 68 258 64 280"
            fill="none"
            stroke="#2A2E3B"
            strokeWidth={2}
            opacity={0.45}
          />
          <path
            d="M172 206 C170 232 172 258 176 280"
            fill="none"
            stroke="#0C0D12"
            strokeWidth={4}
            opacity={0.55}
          />
        </g>
      )
    }
  },
  {
    id: "outfit-emerald-jacket",
    slot: "outfit",
    name: "Emerald Smoking Jacket",
    subtitle: "Salon Brass Trim",
    swatch: "#164A3B",
    asset: {
      kind: "svg",
      render: () =>
        renderTailoredJacket({
          jacket: "#164A3B",
          jacketDark: "#0B2920",
          lapel: "#0D1F1B",
          shirt: "#F2EDE1",
          bowTie: "#11161A",
          pocketSquare: "#E5B869",
          trim: "#C9A15A"
        })
    }
  },
  {
    id: "outfit-crimson-tux",
    slot: "outfit",
    name: "Crimson Velvet Tux",
    subtitle: "High-Roller Club",
    swatch: "#6D1D2B",
    asset: {
      kind: "svg",
      render: () =>
        renderTailoredJacket({
          jacket: "#6D1D2B",
          jacketDark: "#3F0D17",
          lapel: "#19151B",
          shirt: "#FAF6EE",
          bowTie: "#1A151B",
          pocketSquare: "#F0C97E",
          trim: "#E5B869"
        })
    }
  },
  {
    id: "outfit-gilded-coat",
    slot: "outfit",
    name: "Gilded High-Roller",
    subtitle: "Gold Brocade",
    swatch: "#B98B42",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="outfit">
          {renderTailoredJacket({
            jacket: "#211E1A",
            jacketDark: "#12100E",
            lapel: "#C99A49",
            shirt: "#FAF6EC",
            tie: "#6D1D2B",
            pocketSquare: "#FAF6EC",
            trim: "#F0C97E"
          })}
          {/* Gold Art-Deco chevron embroidery along shoulders */}
          <path
            d="M46 210 L62 198 L72 216"
            fill="none"
            stroke="#E5B869"
            strokeWidth={1.6}
            opacity={0.75}
          />
          <path
            d="M194 210 L178 198 L168 216"
            fill="none"
            stroke="#E5B869"
            strokeWidth={1.6}
            opacity={0.75}
          />
        </g>
      )
    }
  }
];

const AVATAR_HAIRS: readonly AvatarItemDefinition[] = [
  {
    id: "hair-slicked-back",
    slot: "hair",
    name: "Slicked Back",
    subtitle: "Classic Lounge",
    swatch: "#262220",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="hair">
          <path
            d="M75 84 C72 52 91 28 120 27 C149 28 168 52 165 84 C161 68 153 56 144 52 C133 48 107 48 96 52 C87 56 79 68 75 84 Z"
            fill="#24201E"
          />
          <path
            d="M90 42 Q120 33 150 42"
            fill="none"
            stroke="#4B433E"
            strokeWidth={3}
            strokeLinecap="round"
            opacity={0.65}
          />
          <path
            d="M96 49 Q120 42 144 49"
            fill="none"
            stroke="#E5B869"
            strokeWidth={1.1}
            strokeLinecap="round"
            opacity={0.3}
          />
        </g>
      )
    }
  },
  {
    id: "hair-cropped-fade",
    slot: "hair",
    name: "Cropped Fade",
    subtitle: "Sharp Taper",
    swatch: "#1C1917",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="hair">
          <path
            d="M77 78 C77 50 93 33 120 32 C147 33 163 50 163 78 L158 76 C156 59 148 51 140 50 L100 50 C92 51 84 59 82 76 Z"
            fill="#1D1A18"
          />
          <path
            d="M96 42 Q120 37 144 42"
            fill="none"
            stroke="#3F3935"
            strokeWidth={2.5}
            strokeLinecap="round"
            opacity={0.55}
          />
        </g>
      )
    }
  },
  {
    id: "hair-wavy-bob",
    slot: "hair",
    name: "Velvet Bob",
    subtitle: "Soft Framed",
    swatch: "#4A2A22",
    asset: {
      kind: "svg",
      renderBack: () => (
        <path
          d="M66 90 C64 46 88 26 120 26 C152 26 176 46 174 90 L178 144 C166 150 152 148 146 140 L94 140 C88 148 74 150 62 144 Z"
          fill="#3E221B"
        />
      ),
      render: () => (
        <g data-avatar-part="hair">
          <path
            d="M68 88 C68 48 90 27 120 27 C150 27 172 48 172 88 C170 112 167 128 164 136 C156 126 155 100 156 80 C152 60 138 50 120 50 C102 52 90 62 84 80 C84 102 82 126 74 136 C70 124 68 108 68 88 Z"
            fill="#4F2D24"
          />
          <path
            d="M92 48 C108 38 134 39 150 51"
            fill="none"
            stroke="#7B4D3E"
            strokeWidth={2.6}
            strokeLinecap="round"
            opacity={0.62}
          />
        </g>
      )
    }
  },
  {
    id: "hair-swept-quiff",
    slot: "hair",
    name: "Swept Quiff",
    subtitle: "Brushed Volume",
    swatch: "#3D2E24",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="hair">
          <path
            d="M75 84 C73 50 86 24 114 21 C138 18 165 30 165 62 C166 72 165 78 162 84 C159 64 148 53 134 49 C117 44 96 47 86 60 C81 66 78 75 75 84 Z"
            fill="#3B2B20"
          />
          <path
            d="M88 37 C104 24 132 23 151 36"
            fill="none"
            stroke="#6C513D"
            strokeWidth={2.8}
            strokeLinecap="round"
            opacity={0.65}
          />
        </g>
      )
    }
  },
  {
    id: "hair-shoulder-waves",
    slot: "hair",
    name: "Lounge Waves",
    subtitle: "Flowing Length",
    swatch: "#1D1924",
    asset: {
      kind: "svg",
      renderBack: () => (
        <path
          d="M62 88 C62 42 86 24 120 24 C154 24 178 42 178 88 C184 126 186 164 176 198 L64 198 C54 164 56 126 62 88 Z"
          fill="#17141E"
        />
      ),
      render: () => (
        <g data-avatar-part="hair">
          <path
            d="M67 82 C69 44 90 25 120 25 C150 25 171 44 173 82 C166 64 152 50 136 47 C124 45 112 46 102 52 C88 59 76 70 67 82 Z"
            fill="#241E2E"
          />
          <path
            d="M84 48 C100 32 134 31 154 47"
            fill="none"
            stroke="#4D4260"
            strokeWidth={2.6}
            strokeLinecap="round"
            opacity={0.6}
          />
        </g>
      )
    }
  },
  {
    id: "hair-silver-pompadour",
    slot: "hair",
    name: "Silver Pompadour",
    subtitle: "Distinguished Gray",
    swatch: "#A8AEB8",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="hair">
          <path
            d="M74 84 C70 46 88 22 120 20 C152 22 170 46 166 84 C161 63 148 50 134 48 C120 46 104 47 90 54 C82 59 77 70 74 84 Z"
            fill="#9BA2AE"
          />
          <path
            d="M82 64 C84 40 100 28 122 28 C142 28 156 40 158 64 C150 51 136 45 120 45 C104 45 90 51 82 64 Z"
            fill="#C7CDD6"
          />
          <path
            d="M90 36 Q120 26 148 36"
            fill="none"
            stroke="#F4F5F7"
            strokeWidth={2.2}
            strokeLinecap="round"
            opacity={0.65}
          />
        </g>
      )
    }
  },
  {
    id: "hair-deco-waves",
    slot: "hair",
    name: "Deco Finger Waves",
    subtitle: "Studio Signature",
    swatch: "#8E5A2B",
    asset: {
      kind: "svg",
      renderBack: () => (
        <path
          d="M64 88 C64 46 88 26 120 26 C152 26 176 46 176 88 L178 136 C164 144 148 136 144 126 L96 126 C92 136 76 144 62 136 Z"
          fill="#683D1B"
        />
      ),
      render: () => (
        <g data-avatar-part="hair">
          <path
            d="M68 88 C68 48 90 28 120 28 C150 28 172 48 172 88 C164 74 156 62 146 56 C132 48 112 52 100 58 C88 64 78 76 68 88 Z"
            fill="#8E5A2B"
          />
          <path
            d="M78 66 Q94 52 110 60 T146 56"
            fill="none"
            stroke="#C99252"
            strokeWidth={2.4}
            strokeLinecap="round"
            opacity={0.75}
          />
          <path
            d="M84 52 Q112 36 148 48"
            fill="none"
            stroke="#E5B869"
            strokeWidth={1.6}
            strokeLinecap="round"
            opacity={0.55}
          />
        </g>
      )
    }
  }
];

const AVATAR_EYEWEAR: readonly AvatarItemDefinition[] = [
  {
    id: "eyewear-none",
    slot: "eyewear",
    name: "None",
    subtitle: "Bare Eyes",
    swatch: "#2B2F3B",
    asset: {
      kind: "svg",
      render: () => null
    }
  },
  {
    id: "eyewear-gold-rounds",
    slot: "eyewear",
    name: "Gold Round Frames",
    subtitle: "Wire Opticals",
    swatch: "#E5B869",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="eyewear">
          <circle cx="101" cy="87" r="13" fill="rgba(255,248,230,0.08)" stroke="#E5B869" strokeWidth={2.3} />
          <circle cx="139" cy="87" r="13" fill="rgba(255,248,230,0.08)" stroke="#E5B869" strokeWidth={2.3} />
          <path d="M114 86 Q120 82 126 86" fill="none" stroke="#E5B869" strokeWidth={2.1} />
          <line x1="78" y1="86" x2="88" y2="86" stroke="#E5B869" strokeWidth={2} />
          <line x1="152" y1="86" x2="162" y2="86" stroke="#E5B869" strokeWidth={2} />
          <path d="M94 82 L99 79" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.45} />
          <path d="M132 82 L137 79" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.45} />
        </g>
      )
    }
  },
  {
    id: "eyewear-tortoise-browline",
    slot: "eyewear",
    name: "Tortoise Browline",
    subtitle: "Clubmaster",
    swatch: "#6B3E26",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="eyewear">
          <rect x="87" y="76" width="28" height="20" rx="7" fill="rgba(255,248,232,0.06)" stroke="#C9A25B" strokeWidth={1.8} />
          <rect x="125" y="76" width="28" height="20" rx="7" fill="rgba(255,248,232,0.06)" stroke="#C9A25B" strokeWidth={1.8} />
          <path d="M85 78 C91 72 108 72 116 78" fill="none" stroke="#4F2A17" strokeWidth={4.5} strokeLinecap="round" />
          <path d="M124 78 C132 72 149 72 155 78" fill="none" stroke="#4F2A17" strokeWidth={4.5} strokeLinecap="round" />
          <line x1="115" y1="82" x2="125" y2="82" stroke="#C9A25B" strokeWidth={2.2} />
          <line x1="77" y1="80" x2="86" y2="79" stroke="#4F2A17" strokeWidth={3} />
          <line x1="154" y1="79" x2="163" y2="80" stroke="#4F2A17" strokeWidth={3} />
        </g>
      )
    }
  },
  {
    id: "eyewear-amber-aviators",
    slot: "eyewear",
    name: "Amber Lounge Tints",
    subtitle: "Warm Shades",
    swatch: "#B9792E",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="eyewear">
          <path
            d="M84 80 C84 76 113 76 115 80 C116 90 112 101 100 101 C88 101 84 91 84 80 Z"
            fill="rgba(218, 146, 54, 0.56)"
            stroke="#E5B869"
            strokeWidth={2.2}
          />
          <path
            d="M125 80 C127 76 156 76 156 80 C156 91 152 101 140 101 C128 101 124 90 125 80 Z"
            fill="rgba(218, 146, 54, 0.56)"
            stroke="#E5B869"
            strokeWidth={2.2}
          />
          <line x1="115" y1="82" x2="125" y2="82" stroke="#E5B869" strokeWidth={2.1} />
          <line x1="94" y1="77" x2="146" y2="77" stroke="#E5B869" strokeWidth={1.6} />
          <path d="M90 83 L103 83" stroke="#FFF4D6" strokeWidth={1.6} strokeLinecap="round" opacity={0.48} />
          <path d="M131 83 L144 83" stroke="#FFF4D6" strokeWidth={1.6} strokeLinecap="round" opacity={0.48} />
        </g>
      )
    }
  },
  {
    id: "eyewear-brass-monocle",
    slot: "eyewear",
    name: "Brass Monocle",
    subtitle: "Chained Eyepiece",
    swatch: "#D4A34A",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="eyewear">
          <circle
            cx="139"
            cy="87"
            r="14"
            fill="rgba(245, 226, 175, 0.14)"
            stroke="#E5B869"
            strokeWidth={2.8}
          />
          <circle
            cx="139"
            cy="87"
            r="11.2"
            fill="none"
            stroke="#8A6421"
            strokeWidth={0.9}
          />
          <path
            d="M153 89 C163 118 162 152 150 184"
            fill="none"
            stroke="#E5B869"
            strokeWidth={1.4}
            strokeDasharray="2.5 2.5"
          />
          <path d="M132 81 L138 78" stroke="#FFFFFF" strokeWidth={1.4} strokeLinecap="round" opacity={0.55} />
        </g>
      )
    }
  },
  {
    id: "eyewear-masquerade-mask",
    slot: "eyewear",
    name: "Velvet Masquerade Mask",
    subtitle: "Gilded Salon Mask",
    swatch: "#591A2B",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="eyewear">
          <path
            d="M72 78 C84 68 104 70 120 79 C136 70 156 68 168 78 C166 96 155 104 138 102 C128 101 124 93 120 90 C116 93 112 101 102 102 C85 104 74 96 72 78 Z"
            fill="#4A1524"
            stroke="#E5B869"
            strokeWidth={2.2}
          />
          {/* Cutout eye slits showing crisp eyes */}
          <ellipse cx="101" cy="87" rx="9" ry="5" fill="#17191F" fillOpacity={0.28} stroke="#E5B869" strokeWidth={1.2} />
          <ellipse cx="139" cy="87" rx="9" ry="5" fill="#17191F" fillOpacity={0.28} stroke="#E5B869" strokeWidth={1.2} />
          {/* Art-Deco forehead diamond accent */}
          <path d="M120 67 L125 76 L120 82 L115 76 Z" fill="#E5B869" />
          <circle cx="120" cy="75" r="2" fill="#FAF6EC" />
        </g>
      )
    }
  }
];

const AVATAR_JEWELRY: readonly AvatarItemDefinition[] = [
  {
    id: "jewelry-none",
    slot: "jewelry",
    name: "None",
    subtitle: "Unadorned",
    swatch: "#2B2F3B",
    asset: {
      kind: "svg",
      render: () => null
    }
  },
  {
    id: "jewelry-gold-lapel",
    slot: "jewelry",
    name: "Gold Spade Pin",
    subtitle: "Brushed Brass",
    swatch: "#E5B869",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="jewelry">
          <path
            d="M84 188 C84 184 89 179 90 176 C91 179 96 184 96 188 C96 191 93.5 192.5 91.5 191.5 L92.5 196 L87.5 196 L88.5 191.5 C86.5 192.5 84 191 84 188 Z"
            fill="#E5B869"
            stroke="#5F4314"
            strokeWidth={0.9}
          />
        </g>
      )
    }
  },
  {
    id: "jewelry-pearl-studs",
    slot: "jewelry",
    name: "Pearl Ear Studs",
    subtitle: "Warm Ivory",
    swatch: "#FAF6EC",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="jewelry">
          <circle cx="76" cy="103" r="4" fill="#FAF6EC" stroke="#E5B869" strokeWidth={1.1} />
          <circle cx="75" cy="101.8" r="1.2" fill="#FFFFFF" />
          <circle cx="164" cy="103" r="4" fill="#FAF6EC" stroke="#E5B869" strokeWidth={1.1} />
          <circle cx="163" cy="101.8" r="1.2" fill="#FFFFFF" />
        </g>
      )
    }
  },
  {
    id: "jewelry-signet-chain",
    slot: "jewelry",
    name: "Brushed Gold Chain",
    subtitle: "Cuban Link",
    swatch: "#D9A94F",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="jewelry">
          <path
            d="M94 166 Q120 198 146 166"
            fill="none"
            stroke="#8B631C"
            strokeWidth={4.6}
            strokeLinecap="round"
          />
          <path
            d="M94 166 Q120 198 146 166"
            fill="none"
            stroke="#F0C97E"
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeDasharray="6 3"
          />
        </g>
      )
    }
  },
  {
    id: "jewelry-ruby-cravat",
    slot: "jewelry",
    name: "Crimson Cravat Pin",
    subtitle: "Ruby Tie Accent",
    swatch: "#D64550",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="jewelry">
          <line x1="112" y1="198" x2="128" y2="198" stroke="#E5B869" strokeWidth={2} strokeLinecap="round" />
          <path d="M120 191 L126 198 L120 205 L114 198 Z" fill="#D64550" stroke="#F0C97E" strokeWidth={1.4} />
          <circle cx="118.5" cy="196.2" r="1.3" fill="#FCA5A5" />
        </g>
      )
    }
  },
  {
    id: "jewelry-deco-brooch",
    slot: "jewelry",
    name: "Diamond Deco Brooch",
    subtitle: "Art-Deco Crest",
    swatch: "#E8F1FF",
    asset: {
      kind: "svg",
      render: () => (
        <g data-avatar-part="jewelry">
          <path
            d="M90 176 L99 186 L90 196 L81 186 Z"
            fill="#1D202A"
            stroke="#E5B869"
            strokeWidth={1.6}
          />
          <path d="M90 179 L95 186 L90 193 L85 186 Z" fill="#DCEBFF" />
          <circle cx="90" cy="186" r="2.2" fill="#FFFFFF" />
        </g>
      )
    }
  }
];

export const AVATAR_ITEMS_BY_SLOT: Readonly<
  Record<AvatarSlot, readonly AvatarItemDefinition[]>
> = {
  base: AVATAR_BASES,
  outfit: AVATAR_OUTFITS,
  hair: AVATAR_HAIRS,
  eyewear: AVATAR_EYEWEAR,
  jewelry: AVATAR_JEWELRY
};

export const AVATAR_ITEM_MAP: Readonly<Record<string, AvatarItemDefinition>> =
  Object.fromEntries(
    [
      ...AVATAR_BASES,
      ...AVATAR_OUTFITS,
      ...AVATAR_HAIRS,
      ...AVATAR_EYEWEAR,
      ...AVATAR_JEWELRY
    ].map((item) => [item.id, item])
  );

export const HOUSE_DEALER_AVATAR: AvatarConfig = {
  base: "base-warm-ivory",
  outfit: "outfit-charcoal-blazer",
  hair: "hair-silver-pompadour",
  eyewear: "eyewear-gold-rounds",
  jewelry: "jewelry-gold-lapel"
};

export function normalizeAvatarConfig(
  raw?: Partial<AvatarConfig> | null
): AvatarConfig {
  const pick = (slot: AvatarSlot, candidate: string | undefined): string => {
    if (candidate && AVATAR_ITEM_MAP[candidate]?.slot === slot) {
      return candidate;
    }
    return DEFAULT_AVATAR_CONFIG[slot];
  };
  return {
    base: pick("base", raw?.base),
    outfit: pick("outfit", raw?.outfit),
    hair: pick("hair", raw?.hair),
    eyewear: pick("eyewear", raw?.eyewear),
    jewelry: pick("jewelry", raw?.jewelry)
  };
}

export function getAvatarItem(
  slot: AvatarSlot,
  id: string
): AvatarItemDefinition {
  const found = AVATAR_ITEM_MAP[id];
  if (found && found.slot === slot) return found;
  return AVATAR_ITEMS_BY_SLOT[slot][0]!;
}
