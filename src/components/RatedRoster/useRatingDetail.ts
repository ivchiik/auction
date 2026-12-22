import { useCallback, useMemo, useState } from "react";

import { getPack } from "data";
import type { HistorySeat } from "game";

import { buildRatingDetail, type RatingDetail } from "./buildRatingDetail";

interface OpenedPick {
  cardId: string;
  /** False while the sheet closes, so its content stays until the sheet is gone. */
  isOpen: boolean;
}

/**
 * Which revealed picks can show how their score was built, and the one whose sheet is open.
 * Results without a matching rating profile (every legacy pack) get no details, so their rows
 * stay as they were.
 */
export const useRatingDetail = (packId: string | null, seats: HistorySeat[]) => {
  const [opened, setOpened] = useState<OpenedPick | null>(null);

  const details = useMemo(() => {
    const byCard = new Map<string, RatingDetail>();
    if (!packId) return byCard;
    try {
      const pack = getPack(packId);
      if (!pack) return byCard;
      for (const seat of seats) {
        for (const pick of seat.picks) {
          const detail = buildRatingDetail(packId, pack, pick, seat.name);
          if (detail) byCard.set(pick.cardId, detail);
        }
      }
    } catch (error) {
      // The verdict must still show if rating data can't be read; the picks just stay plain rows.
      console.warn("useRatingDetail: rating profiles unavailable", error);
      byCard.clear();
    }
    return byCard;
  }, [packId, seats]);

  const canOpen = useCallback((cardId: string) => details.has(cardId), [details]);
  // Opening is idempotent, so a double tap on a row just opens the same sheet.
  const handleOpen = useCallback((cardId: string) => setOpened({ cardId, isOpen: true }), []);
  const handleClose = useCallback(
    () => setOpened((current) => (current?.isOpen ? { ...current, isOpen: false } : current)),
    []
  );

  const detail = opened ? (details.get(opened.cardId) ?? null) : null;
  return {
    hasDetails: details.size > 0,
    canOpen,
    detail,
    isOpen: !!detail && !!opened?.isOpen,
    handleOpen,
    handleClose,
  };
};
