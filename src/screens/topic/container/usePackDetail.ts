import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ContentPack } from "data";

import { buildPackDetail, type PackDetailNote, type PackDetailSource } from "./detailModels";

/** The "About this pack" sheet, shared by the topic and sport choosers. */
export const usePackDetail = () => {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<PackDetailSource | null>(null);

  const detail = useMemo(
    () => (opened ? buildPackDetail(opened, (key, values) => t(key, values ?? {})) : null),
    [opened, t]
  );

  return {
    detail,
    /** `base` is the shipped pack a re-rated `next` was copied from; `next` itself otherwise. */
    handleOpenDetail: (
      next: ContentPack,
      note: PackDetailNote | null = null,
      base: ContentPack = next
    ) => setOpened({ pack: next, note, base }),
    handleCloseDetail: () => setOpened(null),
  };
};
