import { useTranslation } from "react-i18next";

import type { DisplayCardPhoto } from "data";
import { useTheme } from "theme";

import { AppSheet } from "../AppSheet/AppSheet";
import { PhotoCredits } from "./PhotoCredits";
import { PhotoFigure } from "./PhotoFigure";

export interface CardPhotoSheetProps {
  /** A cleared photo (getDisplayCardPhoto); the sheet stays closed without one. */
  photo: DisplayCardPhoto | null;
  /** The card the photo belongs to, the sheet's title. */
  name: string;
  visible: boolean;
  onClose: () => void;
}

const PHOTO_HEIGHT_SHARE = 0.45;

/**
 * A card's photo, larger: what it shows and its credits. Nothing about the card's rating or its
 * source, so it is safe to open before the reveal.
 */
export const CardPhotoSheet = ({ photo, name, visible, onClose }: CardPhotoSheetProps) => {
  const { dimensions } = useTheme();
  const { t } = useTranslation();
  return (
    <AppSheet
      visible={visible && !!photo}
      onClose={onClose}
      eyebrow={t("photo.eyebrow")}
      title={name}
      testID="card-photo"
    >
      {photo ? (
        <>
          <PhotoFigure
            photo={photo}
            name={name}
            maxHeight={Math.round(dimensions.height * PHOTO_HEIGHT_SHARE)}
            testID="card-photo-figure"
          />
          <PhotoCredits photo={photo} />
        </>
      ) : null}
    </AppSheet>
  );
};
