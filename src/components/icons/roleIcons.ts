import {
  BirdIcon,
  BrainIcon,
  CakeSliceIcon,
  CarrotIcon,
  ChefHatIcon,
  ClapperboardIcon,
  DramaIcon,
  EggFriedIcon,
  FishIcon,
  GlassWaterIcon,
  HandFistIcon,
  LaughIcon,
  RabbitIcon,
  SaladIcon,
  ShapesIcon,
  ShieldIcon,
  SoupIcon,
  SwordsIcon,
  UtensilsIcon,
  ZapIcon,
  type IconComponent,
} from "./icons";

/**
 * Drawn-card glyphs for the editorial roles (Food courses, UFC weight groups, Actors' genres,
 * Animals' habitats and the spots of a balanced character team), so a starter and a dessert, or a
 * land animal and a bird, look different without photos. Every other pack keeps its topic glyph.
 */
export const ROLE_ICONS: Readonly<Record<string, IconComponent>> = {
  drama: DramaIcon,
  comedy: LaughIcon,
  action: ClapperboardIcon,
  land: RabbitIcon,
  sea: FishIcon,
  sky: BirdIcon,
  starter: SaladIcon,
  soup: SoupIcon,
  main: ChefHatIcon,
  side: CarrotIcon,
  dessert: CakeSliceIcon,
  breakfast: EggFriedIcon,
  drink: GlassWaterIcon,
  dish: UtensilsIcon,
  light: HandFistIcon,
  heavy: HandFistIcon,
  women: HandFistIcon,
  fighter: HandFistIcon,
  defender: ShieldIcon,
  powerhouse: ZapIcon,
  attacker: SwordsIcon,
  strategist: BrainIcon,
  allrounder: ShapesIcon,
};

/** Own keys only, so codes such as "constructor" never match Object.prototype. */
export const hasRoleIcon = (position: string | null | undefined): position is string =>
  !!position && Object.prototype.hasOwnProperty.call(ROLE_ICONS, position);
