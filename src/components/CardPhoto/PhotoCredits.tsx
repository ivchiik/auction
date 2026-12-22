import { useTranslation } from "react-i18next";
import { Linking, Pressable, View } from "react-native";

import { photoLinkHost, type DisplayCardPhoto } from "data";
import { TextVariant, useTheme } from "theme";

import { AppText } from "../AppText/AppText";
import { ExternalLinkIcon } from "../icons/icons";
import { usePressGuard } from "../usePressGuard";
import { _styles } from "./PhotoCredits.styles";

export interface PhotoCreditsProps {
  /** A cleared photo (getDisplayCardPhoto). */
  photo: DisplayCardPhoto;
}

interface CreditRowProps {
  label: string;
  value: string;
  /** A checked https address the row opens, or null for plain text. */
  url: string | null;
}

const CreditRow = ({ label, value, url }: CreditRowProps) => {
  const { styles, theme } = useTheme(_styles);
  const { t } = useTranslation();
  const spoken = t("photo.linkLabel", { label, value });
  const handleOpen = usePressGuard(() => {
    if (!url || !photoLinkHost(url)) return;
    Linking.openURL(url).catch((error) => console.warn("PhotoCredits: cannot open link", error));
  });
  const text = (
    <View style={styles.rowText}>
      <AppText variant={TextVariant.Label} color="textMuted">
        {label}
      </AppText>
      <AppText variant={TextVariant.Body} style={url ? styles.linkText : undefined}>
        {value}
      </AppText>
    </View>
  );
  if (!url) {
    return (
      <View style={styles.row} accessible accessibilityLabel={spoken}>
        {text}
      </View>
    );
  }
  return (
    <Pressable
      onPress={handleOpen}
      accessibilityRole="link"
      accessibilityLabel={spoken}
      accessibilityHint={t("photo.linkHint")}
      style={({ pressed }) => [styles.row, styles.link, pressed && styles.pressed]}
    >
      {text}
      <ExternalLinkIcon size={18} color={theme.color.text} />
    </Pressable>
  );
};

/**
 * Who took the photo, its license and where it comes from, exactly as the catalog credits them.
 * Only checked https addresses become links; a source page shows as its short host name.
 */
export const PhotoCredits = ({ photo }: PhotoCreditsProps) => {
  const { styles } = useTheme(_styles);
  const { t } = useTranslation();
  const sourceHost = photoLinkHost(photo.source);
  const hasLicenseLink = !!photo.licenseUrl && !!photoLinkHost(photo.licenseUrl);
  return (
    <View style={styles.credits} testID="photo-credits">
      <AppText
        variant={TextVariant.Subhead}
        i18nKey="photo.creditsTitle"
        accessibilityRole="header"
      />
      <CreditRow label={t("photo.credit")} value={photo.credit} url={null} />
      <CreditRow
        label={t("photo.license")}
        value={photo.license}
        url={hasLicenseLink ? photo.licenseUrl : null}
      />
      <CreditRow
        label={t("photo.source")}
        value={sourceHost ?? photo.source}
        url={sourceHost ? photo.source : null}
      />
    </View>
  );
};
