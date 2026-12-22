import { rosterPortraitSource, type DisplayCardPhoto } from "data";

import photoObjects from "../../../assets/card-photos/objects.json";
import { localPhotoSource } from "./photoAssets";
import {
  parsePhotoOrigin,
  resolvePhotoView,
  type PhotoSourceOptions,
  type PhotoView,
} from "./photoResolver";

// Expo writes EXPO_PUBLIC_ values into the bundle when it is built, so this is fixed per build.
// Customer builds leave it unset: no photo service is ever contacted.
declare const process: { env: { EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN?: string } };

const PHOTO_ORIGIN = parsePhotoOrigin(process.env.EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN);

if (PHOTO_ORIGIN.status === "invalid") {
  console.warn(
    "EXPO_PUBLIC_AUCTION_PHOTO_ORIGIN must be http://127.0.0.1:4325, http://localhost:4325 or " +
      "an https origin; network photos are off."
  );
}

const OPTIONS: PhotoSourceOptions = {
  origin: PHOTO_ORIGIN,
  objects: photoObjects,
  // A roster portrait's file name never matches a catalog photo's, so only one of them answers.
  local: (file) => rosterPortraitSource(file) ?? localPhotoSource(file),
};

// One answer per cleared photo, so a re-render passes expo-image the same source.
const views = new WeakMap<DisplayCardPhoto, PhotoView | null>();

/** A cleared photo's picture and identity, or null when the card shows its monogram. */
export const photoViewOf = (photo: DisplayCardPhoto): PhotoView | null => {
  const known = views.get(photo);
  if (known !== undefined) return known;
  const view = resolvePhotoView(photo, OPTIONS);
  views.set(photo, view);
  return view;
};
