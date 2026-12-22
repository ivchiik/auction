import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { getDisplayCardPhoto } from "data";
import { TextVariant, useTheme } from "theme";

import { AppSheet } from "../AppSheet/AppSheet";
import { AppText } from "../AppText/AppText";
import { PhotoCredits } from "../CardPhoto/PhotoCredits";
import { PhotoFigure } from "../CardPhoto/PhotoFigure";
import type { RatingDetail } from "./buildRatingDetail";
import { _styles } from "./RatingDetailSheet.styles";
import { SpecialtyPanel } from "./SpecialtyPanel";

// The score stays in view above the photo on short phones.
const PHOTO_HEIGHT_SHARE = 0.32;

export interface RatingDetailSheetProps {
  detail: RatingDetail | null;
  visible: boolean;
  onClose: () => void;
}

/**
 * After the reveal only: how one pick's score was built. It shows the pick's facts, each weighted
 * grade with its reason, the sum and rounding that give the score, the original score with its
 * basis and date, the group's rating method and the source. A character weighted by role adds its
 * specialty under the skills, and its own line in the sum. A pick with a catalog photo shows it
 * under the score, with its credits at the end.
 */
export const RatingDetailSheet = ({ detail, visible, onClose }: RatingDetailSheetProps) => {
  const { styles, dimensions } = useTheme(_styles);
  const { t } = useTranslation();
  const photo = detail ? getDisplayCardPhoto(detail.cardId) : null;
  return (
    <AppSheet
      visible={visible && !!detail}
      onClose={onClose}
      eyebrow={detail?.role}
      title={detail?.name}
      testID="rating-detail"
    >
      {detail ? (
        <>
          <View style={styles.hero}>
            <View
              style={styles.badge}
              accessible
              accessibilityLabel={t("ratingDetail.scoreLabel", { rating: detail.rating })}
              testID="rating-detail-score"
            >
              <AppText
                variant={TextVariant.Numeral}
                color="highlight"
                style={styles.badgeValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.6}
              >
                {detail.rating}
              </AppText>
              <AppText
                variant={TextVariant.Label}
                color="textMutedOnDark"
                i18nKey="ratingDetail.score"
              />
            </View>
            <View style={styles.heroText}>
              {detail.subtitle ? (
                <AppText variant={TextVariant.BodyStrong}>{detail.subtitle}</AppText>
              ) : null}
              <AppText variant={TextVariant.Body} color="textMuted">
                {t("ratingDetail.drafted", { name: detail.seatName, price: detail.price })}
              </AppText>
            </View>
          </View>

          {photo ? (
            <PhotoFigure
              photo={photo}
              name={detail.name}
              maxHeight={Math.round(dimensions.height * PHOTO_HEIGHT_SHARE)}
              testID="rating-detail-photo"
            />
          ) : null}

          {detail.facts.length > 0 ? (
            <View style={styles.section}>
              <AppText
                variant={TextVariant.Subhead}
                i18nKey="ratingDetail.factsTitle"
                accessibilityRole="header"
              />
              <View style={styles.facts}>
                {detail.facts.map((fact, index) => (
                  <View
                    key={`fact-${index}`}
                    style={styles.fact}
                    accessible
                    accessibilityLabel={t("ratingDetail.factLabel", {
                      label: fact.label,
                      value: fact.value,
                    })}
                  >
                    <AppText variant={TextVariant.Label} color="textMuted">
                      {fact.label}
                    </AppText>
                    <AppText variant={TextVariant.BodyStrong}>{fact.value}</AppText>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.section}>
            <AppText
              variant={TextVariant.Subhead}
              i18nKey="ratingDetail.breakdownTitle"
              accessibilityRole="header"
            />
            <AppText variant={TextVariant.Body} color="textMuted">
              {detail.specialty
                ? t("ratingDetail.specialtyLead", { share: detail.specialty.skillWeight })
                : t("ratingDetail.breakdownLead")}
            </AppText>
            {detail.metrics.map((metric, index) => (
              <View
                key={`metric-${index}`}
                style={styles.metric}
                accessible
                accessibilityLabel={t("ratingDetail.metricLabel", {
                  label: metric.label,
                  value: metric.value,
                  weight: metric.weight,
                  points: metric.points,
                  basis: metric.basis,
                })}
                testID={`rating-detail-metric-${index}`}
              >
                <View style={styles.metricHead}>
                  <AppText variant={TextVariant.BodyStrong} style={styles.metricName}>
                    {metric.label}
                  </AppText>
                  <AppText variant={TextVariant.Heading} color="primary" style={styles.metricGrade}>
                    {metric.value}
                  </AppText>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { flex: Math.min(metric.value, 100) }]} />
                  <View style={{ flex: Math.max(0, 100 - metric.value) }} />
                </View>
                <AppText variant={TextVariant.Label} color="primary">
                  {t("ratingDetail.metricWeight", {
                    weight: metric.weight,
                    points: metric.points,
                  })}
                </AppText>
                {metric.basis ? (
                  <AppText variant={TextVariant.Caption} color="textMuted">
                    {metric.basis}
                  </AppText>
                ) : null}
              </View>
            ))}
          </View>

          {detail.specialty ? <SpecialtyPanel specialty={detail.specialty} /> : null}

          <View
            style={styles.math}
            accessible
            accessibilityLabel={
              detail.specialty
                ? t("ratingDetail.mathSpecialtyLabel", {
                    skills: detail.specialty.skillPoints,
                    specialty: detail.specialty.name,
                    points: detail.specialty.points,
                    total: detail.weightedTotal,
                    rating: detail.rating,
                  })
                : t("ratingDetail.mathLabel", {
                    total: detail.weightedTotal,
                    rating: detail.rating,
                  })
            }
            testID="rating-detail-math"
          >
            <AppText
              variant={TextVariant.Label}
              color="highlight"
              i18nKey="ratingDetail.mathTitle"
            />
            {detail.specialty ? (
              <>
                <View style={styles.mathRow}>
                  <AppText
                    variant={TextVariant.Body}
                    color="textMutedOnDark"
                    i18nKey="ratingDetail.mathSkills"
                    style={styles.mathName}
                  />
                  <AppText variant={TextVariant.BodyStrong} color="textOnDark">
                    {detail.specialty.skillPoints}
                  </AppText>
                </View>
                <View style={styles.mathRow}>
                  <AppText
                    variant={TextVariant.Body}
                    color="textMutedOnDark"
                    style={styles.mathName}
                  >
                    {detail.specialty.name}
                  </AppText>
                  <AppText variant={TextVariant.BodyStrong} color="textOnDark">
                    {detail.specialty.points}
                  </AppText>
                </View>
              </>
            ) : null}
            <View style={[styles.mathRow, detail.specialty && styles.mathRule]}>
              <AppText
                variant={TextVariant.Body}
                color="textMutedOnDark"
                i18nKey="ratingDetail.mathTotal"
                style={styles.mathName}
              />
              <AppText variant={TextVariant.BodyStrong} color="textOnDark">
                {detail.weightedTotal}
              </AppText>
            </View>
            <View style={[styles.mathRow, styles.mathRule]}>
              <AppText
                variant={TextVariant.Body}
                color="textMutedOnDark"
                i18nKey="ratingDetail.mathRounded"
                style={styles.mathName}
              />
              <AppText variant={TextVariant.Stat} color="highlight">
                {detail.rating}
              </AppText>
            </View>
          </View>

          <View style={styles.section}>
            <AppText
              variant={TextVariant.Subhead}
              i18nKey="ratingDetail.originalTitle"
              accessibilityRole="header"
            />
            <View style={styles.original}>
              <AppText
                variant={TextVariant.Stat}
                color="accent"
                style={styles.originalValue}
                accessibilityLabel={t("ratingDetail.originalLabel", {
                  rating: detail.originalRating,
                })}
                testID="rating-detail-original"
              >
                {detail.originalRating}
              </AppText>
              <View style={styles.originalText}>
                {detail.originalBasis ? (
                  <AppText variant={TextVariant.Body}>{detail.originalBasis}</AppText>
                ) : null}
                <AppText variant={TextVariant.Caption} color="textMuted">
                  {t("ratingDetail.sourceDate", { date: detail.sourceDate })}
                </AppText>
              </View>
            </View>
          </View>

          {detail.method ? (
            <View style={styles.section}>
              <AppText
                variant={TextVariant.Subhead}
                i18nKey="ratingDetail.methodTitle"
                accessibilityRole="header"
              />
              <AppText variant={TextVariant.Body} color="textMuted">
                {detail.method}
              </AppText>
            </View>
          ) : null}
          {detail.source ? (
            <View style={styles.section}>
              <AppText
                variant={TextVariant.Subhead}
                i18nKey="ratingDetail.sourceTitle"
                accessibilityRole="header"
              />
              <AppText variant={TextVariant.Body} color="textMuted">
                {detail.source}
              </AppText>
            </View>
          ) : null}
          {photo ? <PhotoCredits photo={photo} /> : null}
        </>
      ) : null}
    </AppSheet>
  );
};
