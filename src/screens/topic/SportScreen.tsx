import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { AppScreen, AppText, EmptyState, ScreenHeader, SegmentedControl } from "components";
import type { RootRoute, RootScreenProps } from "navigation";
import { TextVariant, useTheme } from "theme";

import { DiscoveryRow } from "./components/DiscoveryRow";
import { DiscoverySheet } from "./components/DiscoverySheet";
import { LineupCard } from "./components/LineupCard";
import { ModeRow } from "./components/ModeRow";
import { PackDetailSheet } from "./components/PackDetailSheet";
import { PoolPickerRow } from "./components/PoolPickerRow";
import { PoolSheet } from "./components/PoolSheet";
import { useSport } from "./container/useSport";
import { _styles } from "./SportScreen.styles";

/**
 * One sport's modes as a scrolling page: headline, then (outside soccer) the discovery pools' row,
 * the current / all-time switch where both exist, soccer's player pool under it, the whole-team
 * lineups first, then single-position modes and the narrower extras. The era switch sits under the
 * pools' row, next to the modes it filters, since it never changes the pools.
 */
export const SportScreen = ({ route }: RootScreenProps<RootRoute.SPORT>) => {
  const { styles } = useTheme(_styles);
  const { t } = useTranslation();
  const sport = useSport(route.params.sportId);
  const { discovery } = sport;

  return (
    <>
      <AppScreen
        header={<ScreenHeader eyebrow={sport.eyebrow} onBack={sport.handleBack} testID="sport" />}
        testID="sport-screen"
      >
        {sport.hasModes ? (
          <>
            <View style={styles.intro}>
              <AppText
                variant={TextVariant.Display}
                accessibilityRole="header"
                style={sport.isTypeFitted ? styles.fittedHeadline : undefined}
              >
                {sport.headline}
              </AppText>
              {discovery.entry ? (
                <DiscoveryRow
                  model={discovery.entry}
                  surface={sport.surface}
                  onPress={discovery.handleOpen}
                />
              ) : null}
              {sport.eraOptions || sport.poolPicker ? (
                <View style={styles.controls}>
                  {sport.eraOptions ? (
                    <SegmentedControl
                      options={sport.eraOptions}
                      value={sport.era}
                      onChange={sport.handleSelectEra}
                      accessibilityLabel={t("sport.eraLabel")}
                      testID="sport-era"
                    />
                  ) : null}
                  {sport.poolPicker ? (
                    <PoolPickerRow model={sport.poolPicker} onPress={sport.handleOpenPools} />
                  ) : null}
                </View>
              ) : null}
            </View>

            {sport.isPoolEmpty ? (
              <EmptyState
                title={t("sport.poolEmptyTitle")}
                body={t("sport.poolEmptyBody")}
                actionLabel={t("sport.poolEmptyCta")}
                onAction={sport.handleShowAllPlayers}
                testID="sport-pool-empty"
              />
            ) : null}

            {sport.lineups.map((lineup) => (
              <LineupCard
                key={lineup.base.id}
                model={lineup}
                isFormationFitted={sport.isTypeFitted}
                onChoose={sport.handleChoose}
                onAbout={sport.handleOpenDetail}
              />
            ))}

            {sport.rows.length > 0 ? (
              <View style={sport.lineups.length > 0 ? styles.afterLineups : undefined}>
                {sport.rows.map((row) => (
                  <ModeRow
                    key={row.base.id}
                    model={row}
                    onChoose={sport.handleChoose}
                    onAbout={sport.handleOpenDetail}
                  />
                ))}
              </View>
            ) : null}

            {sport.extras.length > 0 ? (
              <View>
                <View style={styles.moreIntro}>
                  <AppText
                    variant={TextVariant.Heading}
                    i18nKey="sport.moreTitle"
                    accessibilityRole="header"
                  />
                  <AppText variant={TextVariant.Body} color="textMuted" i18nKey="sport.moreLead" />
                </View>
                {sport.extras.map((row) => (
                  <ModeRow
                    key={row.base.id}
                    model={row}
                    onChoose={sport.handleChoose}
                    onAbout={sport.handleOpenDetail}
                  />
                ))}
              </View>
            ) : null}

            <AppText
              variant={TextVariant.Body}
              color="textMuted"
              i18nKey="sport.footer"
              style={styles.footnote}
            />
          </>
        ) : (
          <EmptyState title={t("common.packMissing")} body="" />
        )}
      </AppScreen>

      <PackDetailSheet detail={sport.detail} onClose={sport.handleCloseDetail} />
      {sport.poolPicker ? (
        <PoolSheet
          visible={sport.isPoolSheetOpen}
          sections={sport.poolSections}
          onSelect={sport.handleSelectPool}
          onClose={sport.handleClosePools}
        />
      ) : null}
      {discovery.entry ? (
        <DiscoverySheet
          visible={discovery.isOpen}
          model={discovery.sheet}
          surface={sport.surface}
          onSelectPool={discovery.handleSelectPool}
          onToggleNarrow={discovery.handleToggleNarrow}
          onClear={discovery.handleClear}
          onStart={discovery.handleStart}
          onClose={discovery.handleClose}
        />
      ) : null}
    </>
  );
};
