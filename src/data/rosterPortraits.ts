// The portraits character roster cards show: none. The repository, the tests and every public build
// use this empty list. Keep it empty; a portrait is never added here by hand.
//
// A build on one computer can be given approved portraits. scripts/index-roster-portraits.ts writes
// them beside this file as rosterPortraits.native.ts, the name Metro prefers on iOS and Android.
// That file is git-ignored, and running the script with --no-media removes it.
import type { RosterPortrait } from "./cardPhotoDisplay";

export const ROSTER_PORTRAITS: readonly RosterPortrait[] = [];
