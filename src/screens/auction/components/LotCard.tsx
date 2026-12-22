import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Animated,
  Pressable,
  useWindowDimensions,
  View,
  type AccessibilityActionEvent,
  type LayoutChangeEvent,
} from "react-native";

import {
  AppText,
  CardArt,
  CardPhotoSheet,
  Link2Icon,
  LockIcon,
  Maximize2Icon,
  Pill,
  PillTone,
  TOPIC_SURFACE,
  useCardPhotoSheet,
  usePressGuard,
} from "components";
import { getDisplayCardPhoto, type PublicCard, type TopicId } from "data";
import { LotOutcomeKind } from "engine";
import { TextVariant, useTheme, type ColorToken } from "theme";

import type { OutcomeModel } from "../container/useAuction";
import { _styles, lotArtSize, lotNameType, NAME_MAX_SCALE } from "./LotCard.styles";

export interface LotCardProps {
  card: PublicCard;
  topic: TopicId;
  lotNumber: number;
  outcome: OutcomeModel | null;
  /** "Goalkeeper" when the pack mixes positions. */
  positionLabel?: string | null;
  accessibilityLabel: string;
  isReducedMotion: boolean;
  /** The photo sheet is the auction's overlay, so the clock and the bots wait while it's open. */
  isPhotoOpen: boolean;
  onOpenPhoto: () => void;
  onClosePhoto: () => void;
}

const ENTER_MS = 240;
const ENTER_OFFSET = 14;

/**
 * The card on the block. Rating and basis never reach this component (PublicCard only), and the
 * photo's credits stay in its sheet. A related photo is captioned as related on the card itself.
 * The picture leads at the top right, so short phones show it above the fixed bid dock.
 */
export const LotCard = ({
  card,
  topic,
  lotNumber,
  outcome,
  positionLabel,
  accessibilityLabel,
  isReducedMotion,
  isPhotoOpen,
  onOpenPhoto,
  onClosePhoto,
}: LotCardProps) => {
  const { styles, theme, dimensions } = useTheme(_styles);
  const { fontScale } = useWindowDimensions();
  const { t } = useTranslation();
  const [titlesWidth, setTitlesWidth] = useState(0);
  const artSize = lotArtSize(theme, dimensions);
  const nameType = lotNameType(theme, dimensions, card.name, titlesWidth, fontScale);
  const [enter] = useState(() => new Animated.Value(1));
  const [stamp] = useState(() => new Animated.Value(1));
  // Only a cleared photo; the card's own image address is never shown.
  const photo = getDisplayCardPhoto(card.id);
  const relatedPhoto = photo?.kind === "related" ? photo : null;
  const photoSheet = useCardPhotoSheet();

  useEffect(() => {
    if (isReducedMotion) {
      enter.setValue(1);
      return;
    }
    enter.setValue(0);
    Animated.timing(enter, { toValue: 1, duration: ENTER_MS, useNativeDriver: true }).start();
  }, [lotNumber, isReducedMotion, enter]);

  useEffect(() => {
    if (!outcome) return;
    if (isReducedMotion) {
      stamp.setValue(1);
      return;
    }
    stamp.setValue(0);
    Animated.spring(stamp, { toValue: 1, friction: 6, useNativeDriver: true }).start();
  }, [outcome, isReducedMotion, stamp]);

  // The sheet keeps the card it was opened for, even if the lot moves on while it closes.
  const sheetPhoto = photoSheet.photo ?? photo;
  const sheetName = photoSheet.photo ? photoSheet.name : card.name;

  // Never leave the table paused behind a sheet with nothing to show.
  useEffect(() => {
    if (isPhotoOpen && !sheetPhoto) onClosePhoto();
  }, [isPhotoOpen, sheetPhoto, onClosePhoto]);

  const handleOpenPhoto = usePressGuard(() => {
    if (!photo) return;
    photoSheet.handleOpen(card.id, card.name);
    onOpenPhoto();
  });
  const handleClosePhoto = () => {
    photoSheet.handleClose();
    onClosePhoto();
  };
  const handleAccessibilityAction = (event: AccessibilityActionEvent) => {
    if (event.nativeEvent.actionName === "activate") handleOpenPhoto();
  };
  const handleTitlesLayout = (event: LayoutChangeEvent) => {
    setTitlesWidth(event.nativeEvent.layout.width);
  };

  const spokenLabel = relatedPhoto
    ? `${accessibilityLabel}. ${t("photo.lotRelatedLabel", { name: card.name, label: relatedPhoto.label })}`
    : accessibilityLabel;
  const stampStyle =
    outcome?.kind === LotOutcomeKind.Sold
      ? styles.stampSold
      : outcome?.kind === LotOutcomeKind.ForcedFill
        ? styles.stampForced
        : styles.stampGone;
  const stampInk: ColorToken =
    outcome?.kind === LotOutcomeKind.ForcedFill ? "onHighlight" : "onPrimary";

  return (
    <>
      <Animated.View
        accessible
        accessibilityLabel={spokenLabel}
        accessibilityHint={photo ? t("photo.openHint") : undefined}
        accessibilityActions={photo ? [{ name: "activate", label: t("photo.open") }] : undefined}
        onAccessibilityAction={photo ? handleAccessibilityAction : undefined}
        testID="auction-lot-card"
        style={[
          styles.card,
          {
            backgroundColor: theme.color[TOPIC_SURFACE[topic]],
            opacity: enter,
            transform: [
              {
                translateY: enter.interpolate({
                  inputRange: [0, 1],
                  outputRange: [ENTER_OFFSET, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.head}>
          <View style={styles.titles} onLayout={handleTitlesLayout}>
            <AppText variant={TextVariant.Label} color="textMuted">
              {card.subtitle}
            </AppText>
            <AppText style={[styles.name, nameType]} maxFontSizeMultiplier={NAME_MAX_SCALE}>
              {card.name}
            </AppText>
          </View>
          {/* The whole picture is the touch target; screen readers use the card's action. */}
          <Pressable
            onPress={handleOpenPhoto}
            disabled={!photo}
            accessible={false}
            importantForAccessibility="no"
            style={({ pressed }) => [pressed && styles.artPressed]}
            testID="auction-lot-photo"
          >
            <CardArt
              name={card.name}
              topic={topic}
              position={card.position}
              photo={photo}
              width={artSize}
              height={artSize}
              radius={theme.radius.md}
            />
            {photo ? (
              <View style={styles.zoom}>
                <Maximize2Icon size={14} color={theme.color.onPrimary} strokeWidth={2.5} />
              </View>
            ) : null}
          </Pressable>
        </View>
        {relatedPhoto ? (
          <View style={styles.related}>
            <View style={styles.relatedIcon}>
              <Link2Icon size={14} color={theme.color.primary} />
            </View>
            <AppText variant={TextVariant.Caption} color="text" style={styles.relatedText}>
              {t("photo.lotRelated", { label: relatedPhoto.label })}
            </AppText>
          </View>
        ) : null}
        <View style={styles.pills}>
          {positionLabel ? <Pill label={positionLabel} tone={PillTone.Forest} shout /> : null}
          <Pill label={t("auction.ratingHidden")} icon={LockIcon} tone={PillTone.Ivory} />
        </View>
        {card.note ? (
          <AppText variant={TextVariant.Body} color="text">
            {card.note}
          </AppText>
        ) : null}
        {outcome ? (
          // The stamp lands on the picture's corner but never takes its tap.
          <Animated.View
            pointerEvents="none"
            style={[styles.stampAnchor, { transform: [{ scale: stamp }] }]}
          >
            <View style={[styles.stamp, stampStyle]}>
              <AppText variant={TextVariant.Label} color={stampInk} maxFontSizeMultiplier={1.2}>
                {outcome.stamp}
              </AppText>
            </View>
          </Animated.View>
        ) : null}
      </Animated.View>
      <CardPhotoSheet
        photo={sheetPhoto}
        name={sheetName}
        visible={isPhotoOpen}
        onClose={handleClosePhoto}
      />
    </>
  );
};
