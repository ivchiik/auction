import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppSheet, AppText } from "components";
import { TextVariant, useTheme } from "theme";

import type { PackDetailModel } from "../container/detailModels";
import { _styles } from "./PackDetailSheet.styles";

export interface PackDetailSheetProps {
  detail: PackDetailModel | null;
  onClose: () => void;
}

/**
 * What a Heroes or Villains card keeps, positions, where the cards came from, rating method and
 * photo credits. The card-data source is not named.
 */
export const PackDetailSheet = ({ detail, onClose }: PackDetailSheetProps) => {
  const { styles } = useTheme(_styles);
  const { t } = useTranslation();
  return (
    <AppSheet
      visible={!!detail}
      onClose={onClose}
      eyebrow={detail?.pack.subtitle ?? t("topic.detailEyebrow")}
      title={detail?.pack.title}
      testID="pack-detail"
    >
      {detail ? (
        <>
          {detail.note ? (
            <View style={styles.section} testID="pack-detail-note">
              <AppText variant={TextVariant.Subhead}>{detail.note.title}</AppText>
              <AppText variant={TextVariant.Body} color="textMuted">
                {detail.note.body}
              </AppText>
            </View>
          ) : null}
          {detail.positions ? (
            <View style={styles.section}>
              <AppText variant={TextVariant.Subhead}>{detail.positionsTitle}</AppText>
              <AppText variant={TextVariant.Body} color="textMuted">
                {detail.positions}
              </AppText>
            </View>
          ) : null}
          <View style={styles.section}>
            <AppText variant={TextVariant.Subhead}>{detail.sourceTitle}</AppText>
            <AppText variant={TextVariant.Body} color="textMuted" testID="pack-detail-source">
              {detail.source}
            </AppText>
          </View>
          <View style={styles.section}>
            <AppText variant={TextVariant.Subhead} i18nKey="topic.method" />
            <AppText variant={TextVariant.Body} color="textMuted" testID="pack-detail-method">
              {detail.method}
            </AppText>
          </View>
          <View style={styles.section}>
            <AppText variant={TextVariant.Subhead} i18nKey="topic.images" />
            <AppText variant={TextVariant.Body} color="textMuted">
              {detail.imagesLine}
            </AppText>
          </View>
        </>
      ) : null}
    </AppSheet>
  );
};
