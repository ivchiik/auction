import type { OpenRecord } from "./openData";
import type { ExportFormat } from "./openQuery";

// Auction Open Data downloads: every matching record in one JSON or CSV file. A saved file loses
// its HTTP headers, so each CSV row also names the snapshot and the review status.

/** The data is a local preview and nobody has cleared it for redistribution. */
export const EXPORT_STATUS = "local-unreviewed";

type CsvValue = string | number | null;

const CSV_COLUMNS: CsvValue[] = [
  "id",
  "category",
  "name",
  "subtitle",
  "position",
  "club",
  "era",
  "sourceDate",
  "original",
  "studio",
  "editorial",
  "memberships",
  "facts",
  "rating",
  "photo",
  "snapshot",
  "status",
];

/**
 * Spreadsheet apps run a cell that starts with one of these as a formula, also after leading
 * spaces, so such a cell gets a leading apostrophe and is shown as text.
 */
const FORMULA_START = /^(?:[\t\r]|\s*[=+\-@＝＋－＠])/u;
const NEEDS_QUOTES = /[",\r\n]/;

const csvCell = (value: CsvValue): string => {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * RFC 4180 CSV with a header row and CRLF line ends, in the records' order. Lists, facts, the
 * whole rating and the photo are JSON cells, so nothing is lost; empty cells are nulls.
 */
export const renderCsv = (records: readonly OpenRecord[], snapshot: string): string =>
  [
    CSV_COLUMNS,
    ...records.map((record): CsvValue[] => [
      record.id,
      record.category,
      record.name,
      record.subtitle,
      record.position,
      record.club,
      record.era,
      record.sourceDate,
      record.rating.original,
      record.rating.studio,
      record.rating.editorial,
      JSON.stringify(record.memberships),
      JSON.stringify(record.facts),
      JSON.stringify(record.rating),
      JSON.stringify(record.photo),
      snapshot,
      EXPORT_STATUS,
    ]),
  ]
    .map((cells) => `${cells.map(csvCell).join(",")}\r\n`)
    .join("");

/** "auction-open-data-food-1a2b3c4d5e6f.csv": only safe characters, stable per scope and data. */
export const exportFileName = (scope: string, snapshot: string, format: ExportFormat): string =>
  `auction-open-data-${scope}-${snapshot.slice(0, 12)}.${format}`;
