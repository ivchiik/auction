// The About sentence on the character rosters: it says "drawn" until a build has portraits, and
// then exactly how many characters have one.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { CHARACTER_ROSTER_COUNT, ROSTER_PORTRAIT_COUNT } from "data";
import { i18n, type TranslateFn } from "i18n";

import { describeRosterArtwork } from "../rosterArtwork";

const translate: TranslateFn = (key, values) => i18n.t(key, values ?? {});

const aboutWith = (portraits: number): string =>
  translate("settings.rostersBody", {
    app: "Auction",
    count: CHARACTER_ROSTER_COUNT,
    date: "Tuesday, December 22",
    artwork: describeRosterArtwork(portraits, CHARACTER_ROSTER_COUNT, translate),
  });

describe("About the character rosters", () => {
  it("says every character is drawn in this repository's build", () => {
    const about = aboutWith(ROSTER_PORTRAIT_COUNT);
    assert.match(about, / 444 characters, supplied for Auction, scored on Tuesday, December 22 /);
    assert.match(about, / and shown on drawn cards\. Team ability /);
    assert.doesNotMatch(about, /portrait|\{\{/);
  });

  it("counts the portraits a build has, and claims all of them only when it has all", () => {
    const EXCEPT = "shown on drawn cards, except";
    const cases: [number, string][] = [
      [1, `${EXCEPT} 1 that has a portrait in this version`],
      [12, `${EXCEPT} 12 that have a portrait in this version`],
      [443, `${EXCEPT} 443 that have a portrait in this version`],
      [444, "shown with a portrait each"],
    ];
    for (const [portraits, artwork] of cases) {
      assert.ok(aboutWith(portraits).includes(` and ${artwork}. Team ability `), artwork);
      assert.doesNotMatch(aboutWith(portraits), /\{\{/);
    }
  });
});
