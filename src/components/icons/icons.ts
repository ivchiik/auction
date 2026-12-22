import type { ComponentType } from "react";

/** Any icon the app draws: Lucide glyphs and the two custom marks share this shape. */
export type IconComponent = ComponentType<{
  color?: string;
  size?: number;
  strokeWidth?: number;
}>;

// One import per glyph keeps the bundle to the icons actually used.
export { default as ArrowLeftIcon } from "lucide-react-native/icons/arrow-left";
export { default as ArrowRightIcon } from "lucide-react-native/icons/arrow-right";
export { default as ArrowUpRightIcon } from "lucide-react-native/icons/arrow-up-right";
export { default as BadgeCheckIcon } from "lucide-react-native/icons/badge-check";
// Animals' sky role: a bird in flight.
export { default as BirdIcon } from "lucide-react-native/icons/bird";
// A balanced character team's strategist; its other spots are Shield, Zap, Swords and Shapes.
export { default as BrainIcon } from "lucide-react-native/icons/brain";
export { default as CakeSliceIcon } from "lucide-react-native/icons/cake-slice";
export { default as CarIcon } from "lucide-react-native/icons/car";
export { default as CarrotIcon } from "lucide-react-native/icons/carrot";
export { default as CheckIcon } from "lucide-react-native/icons/check";
export { default as ChefHatIcon } from "lucide-react-native/icons/chef-hat";
export { default as ChevronDownIcon } from "lucide-react-native/icons/chevron-down";
export { default as CircleHelpIcon } from "lucide-react-native/icons/circle-help";
// "Action!": the clapperboard marks the Actors action role.
export { default as ClapperboardIcon } from "lucide-react-native/icons/clapperboard";
export { default as CrownIcon } from "lucide-react-native/icons/crown";
export { default as Disc3Icon } from "lucide-react-native/icons/disc-3";
// Both theatre masks for the Actors drama role (Characters keeps its single comedy mask).
export { default as DramaIcon } from "lucide-react-native/icons/drama";
export { default as EggFriedIcon } from "lucide-react-native/icons/egg-fried";
export { default as ExternalLinkIcon } from "lucide-react-native/icons/external-link";
export { default as FilmIcon } from "lucide-react-native/icons/film";
export { default as FishIcon } from "lucide-react-native/icons/fish";
export { default as FlameIcon } from "lucide-react-native/icons/flame";
export { default as GlassWaterIcon } from "lucide-react-native/icons/glass-water";
export { default as GlobeIcon } from "lucide-react-native/icons/globe";
// A closed fist for UFC: no other topic or sport draws a hand.
export { default as HandFistIcon } from "lucide-react-native/icons/hand-fist";
export { default as InfoIcon } from "lucide-react-native/icons/info";
export { default as LaughIcon } from "lucide-react-native/icons/laugh";
export { default as LayersIcon } from "lucide-react-native/icons/layers";
export { default as LayoutGridIcon } from "lucide-react-native/icons/layout-grid";
// Marks a related photo: linked to the card, not a picture of it.
export { default as Link2Icon } from "lucide-react-native/icons/link-2";
export { default as LockIcon } from "lucide-react-native/icons/lock";
// The lot photo's enlarge cue.
export { default as Maximize2Icon } from "lucide-react-native/icons/maximize-2";
// A paw print for Animals: one mark for land, sea and sky alike.
export { default as PawPrintIcon } from "lucide-react-native/icons/paw-print";
export { default as PencilIcon } from "lucide-react-native/icons/pencil";
// Animals' land role.
export { default as RabbitIcon } from "lucide-react-native/icons/rabbit";
// Lucide's rugby ball is the pointed, laced American football the NFL design shows.
export { default as RugbyBallIcon } from "lucide-react-native/icons/rugby-ball";
export { default as SaladIcon } from "lucide-react-native/icons/salad";
export { default as SettingsIcon } from "lucide-react-native/icons/settings";
export { default as ShapesIcon } from "lucide-react-native/icons/shapes";
export { default as ShareIcon } from "lucide-react-native/icons/share";
export { default as ShieldIcon } from "lucide-react-native/icons/shield";
export { default as SoupIcon } from "lucide-react-native/icons/soup";
export { default as SunIcon } from "lucide-react-native/icons/sun";
export { default as SwordsIcon } from "lucide-react-native/icons/swords";
// A curtained stage for Actors, apart from Movies' film strip.
export { default as TheaterIcon } from "lucide-react-native/icons/theater";
export { default as TimerIcon } from "lucide-react-native/icons/timer";
export { default as TrendingDownIcon } from "lucide-react-native/icons/trending-down";
// People at the table: the Characters casts' table sizes.
export { default as UsersIcon } from "lucide-react-native/icons/users";
// Fork and knife side by side, as on the Food design's "Five courses" eyebrow.
export { default as UtensilsIcon } from "lucide-react-native/icons/utensils";
export { default as XIcon } from "lucide-react-native/icons/x";
export { default as ZapIcon } from "lucide-react-native/icons/zap";
