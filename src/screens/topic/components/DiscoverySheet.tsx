import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppButton, AppSheet, AppText, ArrowRightIcon, ButtonVariant } from "components";
import { TextVariant, useTheme, type ColorToken } from "theme";

import type { DiscoverySectionModel, DiscoverySheetModel } from "../container/useDiscovery";
import { DiscoveryOption } from "./DiscoveryOption";
import { _styles, START_ARROW_SIZE } from "./DiscoverySheet.styles";

export interface DiscoverySheetProps {
  visible: boolean;
  model: DiscoverySheetModel;
  /** The chooser's topic colour, behind selected options. */
  surface: ColorToken;
  onSelectPool: (poolId: string) => void;
  onToggleNarrow: (poolId: string) => void;
  onClear: () => void;
  onStart: () => void;
  onClose: () => void;
}

interface NarrowPanelProps {
  sections: readonly DiscoverySectionModel[];
  lead: string;
  surface: ColorToken;
  onToggle: (poolId: string) => void;
}

/**
 * Opens right under the chosen pool: the pools that can narrow it, each with the cards the two
 * share and the table sizes those cards seat. Pairs that cannot seat two are never listed.
 */
const NarrowPanel = ({ sections, lead, surface, onToggle }: NarrowPanelProps) => {
  const { styles } = useTheme(_styles);
  return (
    <View style={styles.narrow} testID="discovery-narrow">
      <View style={styles.narrowIntro}>
        <AppText
          variant={TextVariant.Label}
          color="primary"
          accessibilityRole="header"
          i18nKey="discovery.narrowTitle"
        />
        <AppText variant={TextVariant.Caption} color="textMuted" testID="discovery-narrow-lead">
          {lead}
        </AppText>
      </View>
      {sections.map((section) => (
        <View key={section.title}>
          <AppText variant={TextVariant.Label} color="textMuted" style={styles.narrowGroup}>
            {section.title}
          </AppText>
          {section.options.map((option, index) => (
            <DiscoveryOption
              key={option.poolId}
              option={option}
              kind="checkbox"
              surface={surface}
              hasDivider={!option.isSelected && index < section.options.length - 1}
              onPress={onToggle}
            />
          ))}
        </View>
      ))}
    </View>
  );
};

/**
 * "Discovery pools": the chooser's pools under their content sections, each with its own rule,
 * card count and table sizes. Choosing one opens its narrowing options in place, so the list keeps
 * its scroll position; the footer then sums up the choice from the pack it deals and offers Clear
 * and Start. The sheet never shows a rating.
 */
export const DiscoverySheet = ({
  visible,
  model,
  surface,
  onSelectPool,
  onToggleNarrow,
  onClear,
  onStart,
  onClose,
}: DiscoverySheetProps) => {
  const { styles, theme } = useTheme(_styles);
  const { t } = useTranslation();
  const { summary } = model;

  const footer = model.hasSelection ? (
    <>
      {summary ? (
        <View
          style={styles.summary}
          accessible
          accessibilityLabel={summary.label}
          testID="discovery-summary"
        >
          <AppText variant={TextVariant.BodyStrong} numberOfLines={2}>
            {summary.title}
          </AppText>
          <AppText variant={TextVariant.Caption} color="textMuted">
            {summary.stats}
          </AppText>
        </View>
      ) : (
        <View style={styles.summary}>
          <AppText variant={TextVariant.Body} color="textMuted" testID="discovery-unavailable">
            {t("discovery.unavailable")}
          </AppText>
        </View>
      )}
      <View style={styles.actions}>
        <AppButton
          i18nKey="discovery.clear"
          variant={ButtonVariant.Secondary}
          onPress={onClear}
          accessibilityLabel={t("discovery.clearLabel")}
          style={summary ? undefined : styles.start}
          testID="discovery-clear"
        />
        {summary ? (
          <AppButton
            i18nKey="discovery.start"
            onPress={onStart}
            accessibilityLabel={summary.startLabel}
            trailing={<ArrowRightIcon size={START_ARROW_SIZE} color={theme.color.onPrimary} />}
            style={styles.start}
            testID="discovery-start"
          />
        ) : null}
      </View>
    </>
  ) : undefined;

  return (
    <AppSheet
      visible={visible}
      onClose={onClose}
      title={t("discovery.title")}
      titleVariant={TextVariant.Title}
      footer={footer}
      testID="discovery-sheet"
    >
      <View style={styles.intro}>
        <AppText variant={TextVariant.Body} color="textMuted">
          {model.lead}
        </AppText>
        {model.scopeNote ? (
          <AppText variant={TextVariant.Body} color="textMuted" testID="discovery-scope">
            {model.scopeNote}
          </AppText>
        ) : null}
      </View>
      <View>
        {model.sections.map((section) => (
          <View key={section.title}>
            <AppText
              variant={TextVariant.Label}
              color="textMuted"
              accessibilityRole="header"
              style={styles.group}
            >
              {section.title}
            </AppText>
            {section.options.map((option, index) => (
              <View key={option.poolId}>
                <DiscoveryOption
                  option={option}
                  kind="radio"
                  surface={surface}
                  hasDivider={!option.isSelected && index < section.options.length - 1}
                  onPress={onSelectPool}
                />
                {option.poolId === model.selectedPoolId ? (
                  <NarrowPanel
                    sections={model.narrowSections}
                    lead={model.narrowLead}
                    surface={surface}
                    onToggle={onToggleNarrow}
                  />
                ) : null}
              </View>
            ))}
          </View>
        ))}
      </View>
      {model.method ? (
        <View style={styles.method}>
          <AppText
            variant={TextVariant.Subhead}
            accessibilityRole="header"
            i18nKey="topic.method"
          />
          <AppText variant={TextVariant.Body} color="textMuted" testID="discovery-method">
            {model.method}
          </AppText>
        </View>
      ) : null}
    </AppSheet>
  );
};
