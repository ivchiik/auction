import { useCallback, useState } from "react";

import { getDisplayCardPhoto, type DisplayCardPhoto } from "data";

interface OpenedPhoto {
  photo: DisplayCardPhoto;
  name: string;
  /** False while the sheet closes, so its content stays until the sheet is gone. */
  isOpen: boolean;
}

/**
 * The card whose photo sheet is open. Opening is idempotent, so a double tap opens it once. Only
 * a cleared photo opens; any other card has no sheet.
 */
export const useCardPhotoSheet = () => {
  const [opened, setOpened] = useState<OpenedPhoto | null>(null);
  const handleOpen = useCallback((cardId: string, name: string) => {
    const photo = getDisplayCardPhoto(cardId);
    if (photo) setOpened({ photo, name, isOpen: true });
  }, []);
  const handleClose = useCallback(
    () => setOpened((current) => (current?.isOpen ? { ...current, isOpen: false } : current)),
    []
  );
  return {
    photo: opened?.photo ?? null,
    name: opened?.name ?? "",
    isOpen: !!opened?.isOpen,
    handleOpen,
    handleClose,
  };
};
