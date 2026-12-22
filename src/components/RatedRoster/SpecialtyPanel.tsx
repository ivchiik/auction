import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { TextVariant, useTheme } from "theme";

import { AppText } from "../AppText/AppText";
import { Pill, PillTone } from "../Pill/Pill";
import type { RatingDetailSpecialty } from "./buildRatingDetail";
import { _styles } from "./SpecialtyPanel.styles";

export interface SpecialtyPanelProps {
  specialty: RatingDetailSpecialty;
}

/**
 * A character's specialty ("Tactical execution"): the two skills it needs with their grades, the
 * lower one that counts, why the role needs both and what it adds to the score. One spoken label
 * says all of it in order.
 */
export const SpecialtyPanel = ({ specialty }: SpecialtyPanelProps) => {
  const { styles } = useTheme(_styles);
  const { t } = useTranslation();
  const [first, second] = specialty.skills;
  return (
    <View
      style={styles.panel}
      accessible
      accessibilityLabel={t("ratingDetail.specialtyLabel", {
        name: specialty.name,
        value: specialty.value,
        first: first.label,
        firstGrade: first.value,
        second: second.label,
        secondGrade: second.value,
        reason: specialty.reason,
        weight: specialty.weight,
        points: specialty.points,
      })}
      testID="rating-detail-specialty"
    >
      <AppText variant={TextVariant.Label} color="primary">
        {t("ratingDetail.specialtyEyebrow", { weight: specialty.weight })}
      </AppText>
      <View style={styles.head}>
        <AppText variant={TextVariant.Heading} color="primary" style={styles.name}>
          {specialty.name}
        </AppText>
        <AppText variant={TextVariant.Stat} color="primary">
          {specialty.value}
        </AppText>
      </View>
      <View style={styles.skills}>
        {specialty.skills.map((skill) => (
          <Pill
            key={skill.label}
            label={t("ratingDetail.specialtySkill", { skill: skill.label, grade: skill.value })}
            tone={PillTone.Ivory}
          />
        ))}
      </View>
      <AppText variant={TextVariant.Body}>
        {t("ratingDetail.specialtyRule", { reason: specialty.reason })}
      </AppText>
      <AppText variant={TextVariant.Label} color="primary">
        {t("ratingDetail.metricWeight", { weight: specialty.weight, points: specialty.points })}
      </AppText>
    </View>
  );
};
