import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppButton, AppSheet, AppText, ArrowRightIcon } from "components";
import { TextVariant, useTheme, type ColorToken } from "theme";

import type { RosterSheetModel } from "../container/rosterModels";
import type { DiscoveryOptionModel } from "../container/useDiscovery";
import { DiscoveryOption } from "./DiscoveryOption";
import { START_ARROW_SIZE } from "./DiscoverySheet.styles";
import { _styles } from "./RosterSheet.styles";

export interface RosterSheetProps {
  visible: boolean;
  /** Null until a full roster's card is first tapped. */
  model: RosterSheetModel | null;
  /** The Characters colour, behind the chosen options. */
  surface: ColorToken;
  onSelectSide: (rosterId: string) => void;
  onSelectShape: (shapePackId: string) => void;
  onStart: () => void;
  onClose: () => void;
}

interface RosterOptionsProps {
  options: readonly DiscoveryOptionModel[];
  surface: ColorToken;
  onPress: (packId: string) => void;
}

const RosterOptions = ({ options, surface, onPress }: RosterOptionsProps) =>
  options.map((option, index) => (
    <DiscoveryOption
      key={option.poolId}
      option={option}
      kind="radio"
      surface={surface}
      hasDivider={!option.isSelected && index < options.length - 1}
      onPress={onPress}
    />
  ));

/**
 * The options behind a full roster's card. Each scoring leads its own group with what it measures,
 * then the full cast and its sides, or only the side the Characters list is set to; the comics add
 * team shapes. Something is always chosen, so the footer always sums up a table that can start. The
 * sheet never shows a rating or a rank.
 */
export const RosterSheet = ({
  visible,
  model,
  surface,
  onSelectSide,
  onSelectShape,
  onStart,
  onClose,
}: RosterSheetProps) => {
  const { styles, theme } = useTheme(_styles);
  const { t } = useTranslation();

  const footer = model ? (
    <>
      <View
        style={styles.summary}
        accessible
        accessibilityLabel={model.summary.label}
        testID="roster-summary"
      >
        <AppText variant={TextVariant.BodyStrong}>{model.summary.title}</AppText>
        <AppText variant={TextVariant.Caption} color="textMuted">
          {model.summary.stats}
        </AppText>
      </View>
      <AppButton
        i18nKey="discovery.start"
        onPress={onStart}
        accessibilityLabel={model.summary.startLabel}
        trailing={<ArrowRightIcon size={START_ARROW_SIZE} color={theme.color.onPrimary} />}
        testID="roster-start"
      />
    </>
  ) : undefined;

  return (
    <AppSheet
      visible={visible && !!model}
      onClose={onClose}
      eyebrow={t("rosters.eyebrow")}
      title={model?.title}
      titleVariant={TextVariant.Title}
      footer={footer}
      testID="roster-sheet"
    >
      {model ? (
        <>
          {model.scopeNote ? (
            <AppText variant={TextVariant.Body} color="textMuted" testID="roster-scope">
              {model.scopeNote}
            </AppText>
          ) : null}
          <View
            style={styles.groups}
            accessibilityRole="radiogroup"
            accessibilityLabel={t("rosters.sidesLabel")}
          >
            {model.groups.map((group) => (
              <View key={group.title} style={styles.group}>
                <View style={styles.intro}>
                  <AppText variant={TextVariant.Subhead} accessibilityRole="header">
                    {group.title}
                  </AppText>
                  <AppText variant={TextVariant.Body} color="textMuted">
                    {group.note}
                  </AppText>
                </View>
                <View>
                  <RosterOptions options={group.options} surface={surface} onPress={onSelectSide} />
                </View>
              </View>
            ))}
          </View>
          {model.shapes.length > 0 ? (
            <View style={styles.group} testID="roster-shapes">
              <View style={styles.intro}>
                <AppText
                  variant={TextVariant.Subhead}
                  accessibilityRole="header"
                  i18nKey="rosters.shapeTitle"
                />
                <AppText variant={TextVariant.Body} color="textMuted" i18nKey="rosters.shapeLead" />
              </View>
              <View accessibilityRole="radiogroup" accessibilityLabel={t("rosters.shapeTitle")}>
                <RosterOptions options={model.shapes} surface={surface} onPress={onSelectShape} />
              </View>
            </View>
          ) : null}
          <View style={styles.method}>
            <AppText
              variant={TextVariant.Subhead}
              accessibilityRole="header"
              i18nKey="topic.method"
            />
            <AppText variant={TextVariant.Body} color="textMuted" testID="roster-method">
              {model.method}
            </AppText>
          </View>
        </>
      ) : null}
    </AppSheet>
  );
};
