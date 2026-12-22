import type { TranslateFn } from "i18n";

/**
 * What the character roster cards look like in this build, inside the About sentence about them.
 * Portraits are cleared one card at a time, so anywhere from none to all of them can have one.
 */
export const describeRosterArtwork = (
  portraits: number,
  characters: number,
  translate: TranslateFn
): string => {
  if (portraits === 0) return translate("settings.rostersDrawn");
  return portraits < characters
    ? translate("settings.rostersPortraits", { count: portraits })
    : translate("settings.rostersPortraitsAll");
};
