import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { getDisplayCardPhoto } from "data";
import { averageRatingOf, formatAverage, type HistorySeat } from "game";
import type { PickPositionLookup } from "hooks";
import { TextVariant, useTheme, type ColorToken } from "theme";

import { AppText } from "../AppText/AppText";
import { CardPhotoSheet } from "../CardPhoto/CardPhotoSheet";
import { CardThumb, isThumbPhoto } from "../CardPhoto/CardThumb";
import { useCardPhotoSheet } from "../CardPhoto/useCardPhotoSheet";
import { InfoIcon } from "../icons/icons";
import { _styles } from "./RatedRoster.styles";
import { RatingDetailSheet } from "./RatingDetailSheet";
import { useRatingDetail } from "./useRatingDetail";

export interface RatedRosterProps {
  seats: HistorySeat[];
  onDark: boolean;
  /** Lineups: each pick's position tag, and picks listed in lineup order (keeper first). */
  positionOf?: PickPositionLookup | null;
  /**
   * The pack the result was played with. A pick whose saved score matches that pack's rating
   * profile opens a sheet showing how the score was built; every other pick stays a plain row.
   */
  packId?: string | null;
}

const THUMB_SIZE = 40;

/**
 * After the reveal: every pick with its rating, price and the published basis line. A pick opens
 * its rating sheet (photo and credits included) when it has one, else its photo sheet.
 */
export const RatedRoster = ({ seats, onDark, positionOf, packId = null }: RatedRosterProps) => {
  const { styles, theme } = useTheme(_styles);
  const { t } = useTranslation();
  const rating = useRatingDetail(packId, seats);
  const photoSheet = useCardPhotoSheet();
  // Photos once any pick has one of itself, so the rows stay aligned.
  const showThumbs = seats.some((seat) =>
    seat.picks.some((pick) => isThumbPhoto(getDisplayCardPhoto(pick.cardId)))
  );
  const ink: ColorToken = onDark ? "textOnDark" : "text";
  const muted: ColorToken = onDark ? "textMutedOnDark" : "textMuted";
  const accent: ColorToken = onDark ? "highlight" : "accent";
  return (
    <>
      <View style={styles.list} testID="rated-roster">
        {rating.hasDetails ? (
          <View style={styles.hint}>
            <InfoIcon size={16} color={theme.color[muted]} />
            <AppText
              variant={TextVariant.Caption}
              color={muted}
              i18nKey="ratingDetail.hint"
              style={styles.hintText}
            />
          </View>
        ) : null}
        {seats.map((seat, index) => {
          const average = formatAverage(averageRatingOf(seat.picks));
          const picks = positionOf
            ? [...seat.picks].sort(
                (a, b) => (positionOf(a.cardId)?.order ?? 0) - (positionOf(b.cardId)?.order ?? 0)
              )
            : seat.picks;
          return (
            <View key={`seat-${index}`} style={styles.seat}>
              <View
                style={styles.seatHeader}
                accessible
                accessibilityRole="header"
                accessibilityLabel={t("verdict.seatHeaderLabel", {
                  name: seat.name,
                  points: seat.totalRating,
                  average,
                })}
              >
                <AppText variant={TextVariant.Subhead} color={ink} style={styles.seatName}>
                  {seat.name}
                </AppText>
                <AppText variant={TextVariant.BodyStrong} color={accent}>
                  {t("verdict.ptsAverage", { points: seat.totalRating, average })}
                </AppText>
              </View>
              {picks.map((pick) => {
                const tag = positionOf?.(pick.cardId)?.tag ?? null;
                const label = [
                  tag,
                  t("auction.pick", { name: pick.name, price: pick.price }),
                  t("verdict.ratingLabel", { rating: pick.rating, basis: pick.basis }),
                ]
                  .filter(Boolean)
                  .join(". ");
                const canOpen = rating.canOpen(pick.cardId);
                const photo = getDisplayCardPhoto(pick.cardId);
                const opensPhoto = !canOpen && !!photo;
                const rowStyle = [styles.pick, onDark ? styles.pickDark : styles.pickLight];
                const content = (
                  <>
                    <AppText variant={TextVariant.Stat} color={accent} style={styles.rating}>
                      {t("verdict.rating", { rating: pick.rating })}
                    </AppText>
                    {showThumbs ? (
                      <CardThumb photo={photo} name={pick.name} size={THUMB_SIZE} onDark={onDark} />
                    ) : null}
                    <View style={styles.pickText}>
                      {tag ? (
                        <AppText variant={TextVariant.Label} color={muted}>
                          {tag}
                        </AppText>
                      ) : null}
                      <AppText variant={TextVariant.BodyStrong} color={ink}>
                        {pick.name}
                      </AppText>
                      <AppText variant={TextVariant.Caption} color={muted}>
                        {pick.basis}
                      </AppText>
                    </View>
                    <AppText variant={TextVariant.BodyStrong} color={ink}>
                      {t("verdict.price", { price: pick.price })}
                    </AppText>
                    {canOpen || opensPhoto ? (
                      <InfoIcon size={18} color={theme.color[muted]} />
                    ) : null}
                  </>
                );
                // Only picks with a score sheet or a photo are buttons; the rest read as before.
                // No hit slop: the rows touch, so a slop would hand one row's edge to the next.
                return canOpen || opensPhoto ? (
                  <Pressable
                    key={pick.cardId}
                    onPress={() =>
                      canOpen
                        ? rating.handleOpen(pick.cardId)
                        : photoSheet.handleOpen(pick.cardId, pick.name)
                    }
                    accessibilityRole="button"
                    accessibilityLabel={label}
                    accessibilityHint={canOpen ? t("ratingDetail.openHint") : t("photo.openHint")}
                    style={({ pressed }) => [rowStyle, styles.pickOpen, pressed && styles.pressed]}
                    testID={canOpen ? `rating-open-${pick.cardId}` : `photo-open-${pick.cardId}`}
                  >
                    {content}
                  </Pressable>
                ) : (
                  <View key={pick.cardId} style={rowStyle} accessible accessibilityLabel={label}>
                    {content}
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
      {rating.hasDetails ? (
        <RatingDetailSheet
          detail={rating.detail}
          visible={rating.isOpen}
          onClose={rating.handleClose}
        />
      ) : null}
      <CardPhotoSheet
        photo={photoSheet.photo}
        name={photoSheet.name}
        visible={photoSheet.isOpen}
        onClose={photoSheet.handleClose}
      />
    </>
  );
};
