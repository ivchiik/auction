import { useTranslation } from "react-i18next";
import { FlatList, View } from "react-native";

import { AppScreen, AppText, EmptyState, ScreenHeader, SegmentedControl } from "components";
import type { RootRoute, RootScreenProps } from "navigation";
import { TextVariant, useTheme } from "theme";

import { DiscoveryRow } from "./components/DiscoveryRow";
import { DiscoverySheet } from "./components/DiscoverySheet";
import { LineupCard } from "./components/LineupCard";
import { ModeRow } from "./components/ModeRow";
import { PackCard } from "./components/PackCard";
import { PackDetailSheet } from "./components/PackDetailSheet";
import { RosterSheet } from "./components/RosterSheet";
import { SportCard } from "./components/SportCard";
import { useTopic } from "./container/useTopic";
import { _styles } from "./TopicScreen.styles";

/**
 * A topic's packs, for Sports the list of sports (each opens its own modes). Food, Actors,
 * Animals, Cars and Songs are menu pages: the lineup on forest first, then the single packs as
 * compact rows. Movies and Characters list their packs, every one on the same card; Characters puts
 * an All / Heroes / Villains switch above its casts, and each shows its card count and table sizes.
 * A full roster's card opens its sides and team shapes before setup. Every topic but Sports has a
 * discovery pools' row, which opens a sheet and never filters the packs.
 */
export const TopicScreen = ({ route }: RootScreenProps<RootRoute.TOPIC>) => {
  const { styles } = useTheme(_styles);
  const { t } = useTranslation();
  const topic = useTopic(route.params.topicId);
  const { menu, characterFilter, discovery, rosters } = topic;

  const discoveryRow = discovery.entry ? (
    <DiscoveryRow model={discovery.entry} surface={topic.surface} onPress={discovery.handleOpen} />
  ) : null;

  return (
    <>
      <AppScreen
        scroll={topic.isMenu}
        header={<ScreenHeader eyebrow={topic.topicName} onBack={topic.handleBack} testID="topic" />}
        testID="topic-screen"
      >
        {topic.isMenu ? (
          menu.lineups.length + menu.rows.length > 0 ? (
            <>
              <AppText
                variant={TextVariant.Display}
                accessibilityRole="header"
                style={styles.menuHeadline}
              >
                {topic.menuHeadline}
              </AppText>
              {discoveryRow}
              {menu.lineups.map((lineup) => (
                <LineupCard
                  key={lineup.base.id}
                  model={lineup}
                  onChoose={topic.handleChoose}
                  onAbout={topic.handleOpenDetail}
                />
              ))}
              {menu.rows.length > 0 ? (
                <View>
                  {menu.rows.map((row) => (
                    <ModeRow
                      key={row.base.id}
                      model={row}
                      onChoose={topic.handleChoose}
                      onAbout={topic.handleOpenDetail}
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
          )
        ) : topic.isSports ? (
          <FlatList
            style={styles.list}
            contentContainerStyle={styles.listContent}
            data={topic.sports}
            keyExtractor={(row) => row.sport}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View style={styles.intro}>
                <AppText
                  variant={TextVariant.Display}
                  i18nKey="sports.title"
                  accessibilityRole="header"
                />
                <AppText variant={TextVariant.Lead} color="textMuted" i18nKey="sports.lead" />
              </View>
            }
            renderItem={({ item }) => <SportCard model={item} onPress={topic.handleOpenSport} />}
            ListFooterComponent={
              <AppText
                variant={TextVariant.Label}
                color="textMuted"
                i18nKey="sports.footer"
                style={styles.footer}
              />
            }
          />
        ) : (
          <FlatList
            style={styles.list}
            contentContainerStyle={styles.listContent}
            data={topic.listItems}
            keyExtractor={(item) => item.key}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <View style={styles.header}>
                <View style={styles.intro}>
                  <AppText
                    variant={TextVariant.Display}
                    i18nKey="topic.title"
                    accessibilityRole="header"
                  />
                  <AppText variant={TextVariant.Lead} color="textMuted">
                    {topic.topicBlurb}
                  </AppText>
                </View>
                {discoveryRow}
                {characterFilter ? (
                  <View style={styles.filter}>
                    <AppText
                      variant={TextVariant.Label}
                      color="textMuted"
                      accessibilityRole="header"
                      testID="character-filter-heading"
                    >
                      {characterFilter.heading}
                    </AppText>
                    <SegmentedControl
                      options={characterFilter.options}
                      value={characterFilter.value}
                      onChange={topic.handleSelectCharacterFilter}
                      accessibilityLabel={characterFilter.label}
                      testID="character-filter"
                    />
                    <AppText
                      variant={TextVariant.Body}
                      color="textMuted"
                      testID="character-filter-hint"
                    >
                      {characterFilter.hint}
                    </AppText>
                  </View>
                ) : null}
              </View>
            }
            renderItem={({ item }) => (
              <PackCard
                model={item}
                onChoose={topic.handleChooseCard}
                onAbout={topic.handleOpenDetail}
              />
            )}
          />
        )}
      </AppScreen>

      <PackDetailSheet detail={topic.detail} onClose={topic.handleCloseDetail} />
      {discovery.entry ? (
        <DiscoverySheet
          visible={discovery.isOpen}
          model={discovery.sheet}
          surface={topic.surface}
          onSelectPool={discovery.handleSelectPool}
          onToggleNarrow={discovery.handleToggleNarrow}
          onClear={discovery.handleClear}
          onStart={discovery.handleStart}
          onClose={discovery.handleClose}
        />
      ) : null}
      {characterFilter ? (
        <RosterSheet
          visible={rosters.isOpen}
          model={rosters.sheet}
          surface={topic.surface}
          onSelectSide={rosters.handleSelectSide}
          onSelectShape={rosters.handleSelectShape}
          onStart={rosters.handleStart}
          onClose={rosters.handleClose}
        />
      ) : null}
    </>
  );
};
