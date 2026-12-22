import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AccessibilityInfo } from "react-native";

import { getRosterWorlds, type ContentPack } from "data";
import type { TranslationKey, TranslationValues } from "i18n";

import {
  buildRosterSheet,
  describeRosterPick,
  openingSelection,
  pickForTarget,
  selectShape,
  selectSide,
  type RosterSelection,
  type RosterTarget,
} from "./rosterModels";

interface OpenedRoster {
  target: RosterTarget;
  selection: RosterSelection;
  /** False while the sheet closes, so its content stays until the sheet is gone. */
  isOpen: boolean;
}

/**
 * The options behind a full roster's card: its sides and, for the comics, its team shapes. Every
 * opening starts from the card that was tapped, so the sheet always agrees with it and nothing
 * chosen earlier can be dealt by surprise. Under Heroes or Villains only the card's own side is
 * there. Rosters scored differently sit in separate groups and are never mixed; only sides and
 * shapes that seat two are offered. Nothing here shows a rating, a rank or how a character was
 * scored.
 */
export const useRosters = (onChoose: (pack: ContentPack) => void) => {
  const { t } = useTranslation();
  const translate = useCallback(
    (key: TranslationKey, values?: TranslationValues) => t(key, values ?? {}),
    [t]
  );
  const [opened, setOpened] = useState<OpenedRoster | null>(null);

  // Read only once a roster is opened, so no other chooser ever builds one.
  const world = opened
    ? (getRosterWorlds().find((entry) => entry.id === opened.target.worldId) ?? null)
    : null;
  const pick = useMemo(
    () => (world && opened ? pickForTarget(world, opened.target, opened.selection) : null),
    [opened, world]
  );
  const sheet = useMemo(
    () => (world && pick ? buildRosterSheet(world, pick, translate) : null),
    [pick, translate, world]
  );

  /** Stores a choice and says it: the summary it changes is far from the finger. */
  const select = useCallback(
    (selection: RosterSelection | null) => {
      if (!world || !opened || !selection) return;
      setOpened((current) => (current ? { ...current, selection } : current));
      const picked = pickForTarget(world, opened.target, selection);
      const message = picked ? describeRosterPick(picked, translate) : null;
      if (message) AccessibilityInfo.announceForAccessibility(message);
    },
    [opened, translate, world]
  );

  const handleSelectSide = useCallback(
    (rosterId: string) => {
      if (pick && opened) select(selectSide(pick, opened.selection, rosterId));
    },
    [opened, pick, select]
  );

  const handleSelectShape = useCallback(
    (shapePackId: string) => {
      if (pick && opened) select(selectShape(pick, opened.selection, shapePackId));
    },
    [opened, pick, select]
  );

  const handleOpen = useCallback(
    (target: RosterTarget) =>
      setOpened({ target, selection: openingSelection(target), isOpen: true }),
    []
  );
  const handleClose = useCallback(
    () => setOpened((current) => (current?.isOpen ? { ...current, isOpen: false } : current)),
    []
  );

  /** Closes the sheet and sets the table. */
  const handleStart = useCallback(() => {
    if (!pick) return;
    handleClose();
    onChoose(pick.pack);
  }, [handleClose, onChoose, pick]);

  return {
    sheet,
    isOpen: !!sheet && !!opened?.isOpen,
    handleOpen,
    handleClose,
    handleSelectSide,
    handleSelectShape,
    handleStart,
  };
};
