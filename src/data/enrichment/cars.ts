// Cars enrichment plan: one standing grade per car across every mode, editorial additions and
// discovery pools. Supplied entries are matched through their game card ids (origins), never
// through an assumed Studio slug.
import { CARS_ADDITIONS_CLASSIC } from "./carsAdditionsClassic";
import { CARS_ADDITIONS_MODERN } from "./carsAdditionsModern";
import { CARS_HYPERCARS } from "./carsHypercars";
import {
  CAR_ROLES,
  type CarAddition,
  type CarCountry,
  type CarRole,
  type CarRow,
  type CarTag,
  additionFacts,
  additionMetrics,
  parseCarSpecs,
  suppliedFacts,
  suppliedMetrics,
} from "./carsModel";
import { CARS_OFF_ROAD } from "./carsOffRoad";
import { CARS_SPORTS_20S } from "./carsSports";
import { CARS_SUPERCARS_80S } from "./carsSupercars";
import type { SourceEntry } from "./sourceTypes";
import type { ExtraEntry, GroupPlan, PoolRule, Profile } from "./types";

const GROUP = "cars";
const EDITORIAL_DATE = "2026-12-20";
const MIN_POOL_SIZE = 10;

const SUPPLIED_ROWS: Record<string, CarRow> = {
  ...CARS_SUPERCARS_80S,
  ...CARS_SPORTS_20S,
  ...CARS_HYPERCARS,
  ...CARS_OFF_ROAD,
};

const ADDITIONS: readonly CarAddition[] = [...CARS_ADDITIONS_CLASSIC, ...CARS_ADDITIONS_MODERN];

const METHOD =
  "One standing grade per car, the same in every mode, from five to seven weighted axes chosen " +
  "by the car's specialist role. Supplied cards turn their own printed power, 0–60 and top-speed " +
  "figures into grades on one fixed scale per segment: road cars 180–2,000 hp (logarithmic), " +
  "7.0–1.7 s and 135–305 mph; off-roaders 60–470 hp (logarithmic) and road pace from 22–4.5 s " +
  "and 62–130 mph. Engineering or driver focus, terrain ability, durability, design and impact " +
  "are Auction editorial judgements, each with a written reason. Added cars have no supplied " +
  "figures, so their pace is judged against their era instead. Hypercars lean on performance, " +
  "roadsters and hot hatches on driver focus, off-roaders on terrain ability and durability.";

const SUPPLIED_SOURCE =
  "Power, 0–60 and top speed: the supplied snapshot's basis line, mapped onto Auction's fixed " +
  `scales. Layout: widely published model data. Other grades: Auction editorial judgement, ${EDITORIAL_DATE}.`;

const ADDITION_SOURCE =
  "Layout, dates and build details: widely published model histories. Every grade, era pace " +
  `included, is an Auction editorial judgement made ${EDITORIAL_DATE}; no measured figures.`;

interface PooledCar {
  id: string;
  year: number;
  country: CarCountry | null;
  role: CarRole;
  tags: readonly CarTag[];
}

const isRoadCar = (car: PooledCar): boolean => CAR_ROLES[car.role].kind !== "offroad";
const has = (car: PooledCar, tag: CarTag): boolean => car.tags.includes(tag);
const inYears = (car: PooledCar, from: number, to: number): boolean =>
  car.year >= from && car.year <= to;

const WORKING_ROLES: readonly CarRole[] = [
  "Military utility",
  "Expedition truck",
  "Utility workhorse",
  "Heavy-duty pickup",
];

interface PoolSpec {
  slug: string;
  title: string;
  section: string;
  description: string;
  test: (car: PooledCar) => boolean;
}

/** Every rule reads hand-set fields only: model year, maker country, role and curated tags. */
const POOL_SPECS: readonly PoolSpec[] = [
  {
    slug: "before-1980",
    title: "Before 1980",
    section: "Era",
    description: "Cars whose listed model year is 1979 or earlier.",
    test: (car) => car.year <= 1979,
  },
  {
    slug: "1980s",
    title: "The 1980s",
    section: "Era",
    description: "Cars whose listed model year falls between 1980 and 1989.",
    test: (car) => inYears(car, 1980, 1989),
  },
  {
    slug: "1990s",
    title: "The 1990s",
    section: "Era",
    description: "Cars whose listed model year falls between 1990 and 1999.",
    test: (car) => inYears(car, 1990, 1999),
  },
  {
    slug: "2000s",
    title: "The 2000s",
    section: "Era",
    description: "Cars whose listed model year falls between 2000 and 2009.",
    test: (car) => inYears(car, 2000, 2009),
  },
  {
    slug: "2010s",
    title: "The 2010s",
    section: "Era",
    description: "Cars whose listed model year falls between 2010 and 2019.",
    test: (car) => inYears(car, 2010, 2019),
  },
  {
    slug: "2020s",
    title: "The 2020s",
    section: "Era",
    description: "Cars whose listed model year is 2020 or later.",
    test: (car) => car.year >= 2020,
  },
  {
    slug: "germany",
    title: "German makers",
    section: "Origin",
    description: "Cars from makers based in Germany, from Porsche and BMW to RUF and Unimog.",
    test: (car) => car.country === "de",
  },
  {
    slug: "italy",
    title: "Italian makers",
    section: "Origin",
    description: "Cars from makers based in Italy, including the 1990s Bugatti company.",
    test: (car) => car.country === "it",
  },
  {
    slug: "britain",
    title: "British makers",
    section: "Origin",
    description: "Cars from makers based in Britain, from Jaguar and Lotus to Land Rover.",
    test: (car) => car.country === "gb",
  },
  {
    slug: "france",
    title: "French makers",
    section: "Origin",
    description: "Cars from makers based in France, including today's Bugatti in Molsheim.",
    test: (car) => car.country === "fr",
  },
  {
    slug: "usa",
    title: "American makers",
    section: "Origin",
    description: "Cars from makers based in the United States, from Jeep and Ford to SSC.",
    test: (car) => car.country === "us",
  },
  {
    slug: "japan",
    title: "Japanese makers",
    section: "Origin",
    description: "Cars from makers based in Japan, from Toyota and Nissan to Mazda and Honda.",
    test: (car) => car.country === "jp",
  },
  {
    slug: "rally-bred",
    title: "Rally-bred",
    section: "Discipline",
    description:
      "Rally homologation specials and road cars developed from a works rally programme.",
    test: (car) => has(car, "rally"),
  },
  {
    slug: "track-bred",
    title: "Track-bred",
    section: "Discipline",
    description:
      "Road cars built from or for circuit racing: homologation specials, converted racers and factory track editions.",
    test: (car) => has(car, "track"),
  },
  {
    slug: "working-4x4s",
    title: "Working 4x4s",
    section: "Discipline",
    description:
      "Off-roaders built for work: military, farm, aid, expedition and heavy-duty service.",
    test: (car) => WORKING_ROLES.includes(car.role),
  },
  {
    slug: "trail-and-adventure",
    title: "Trail and adventure",
    section: "Discipline",
    description:
      "Off-roaders built for trails, dunes and weekends: rock crawlers, desert runners and luxury 4x4s.",
    test: (car) => !isRoadCar(car) && !WORKING_ROLES.includes(car.role),
  },
  {
    slug: "turbocharged",
    title: "Turbocharged",
    section: "Engineering",
    description: "Road cars with at least one turbocharger; off-roaders are not included.",
    test: (car) => isRoadCar(car) && has(car, "turbo"),
  },
  {
    slug: "naturally-aspirated",
    title: "Naturally aspirated",
    section: "Engineering",
    description:
      "Road cars whose engine breathes without a turbo or supercharger; off-roaders are not included.",
    test: (car) => isRoadCar(car) && has(car, "na"),
  },
  {
    slug: "electrified",
    title: "Electric and hybrid",
    section: "Engineering",
    description: "Battery-electric cars and hybrids with electric drive motors.",
    test: (car) => has(car, "electric") || has(car, "hybrid"),
  },
  {
    slug: "all-wheel-drive",
    title: "All-wheel drive",
    section: "Engineering",
    description: "Road cars with all-wheel drive as standard; off-roaders are not included.",
    test: (car) => isRoadCar(car) && has(car, "awd"),
  },
  {
    slug: "mid-engined",
    title: "Mid-engined",
    section: "Engineering",
    description: "Cars with the engine between the cabin and the rear axle.",
    test: (car) => has(car, "mid"),
  },
  {
    slug: "twelve-plus-cylinders",
    title: "Twelve cylinders or more",
    section: "Engineering",
    description: "Cars with twelve or more cylinders: V12, flat-12, W16 and V16 engines.",
    test: (car) => has(car, "v12"),
  },
  {
    slug: "four-and-five-doors",
    title: "Four and five doors",
    section: "Body",
    description:
      "Road cars built as saloons, liftbacks or five-door hatchbacks; off-roaders are not included.",
    test: (car) => isRoadCar(car) && has(car, "saloon"),
  },
];

const yearOf = (subtitle: string): number => {
  const match = /(\d{4})\s*$/.exec(subtitle);
  if (!match) {
    throw new Error(`cars enrichment: no model year in subtitle "${subtitle}"`);
  }
  return Number(match[1]);
};

const rowFor = (entry: SourceEntry): CarRow => {
  for (const origin of entry.origins) {
    const row = SUPPLIED_ROWS[origin.cardId];
    if (row) {
      return row;
    }
  }
  const origins = entry.origins.map((origin) => origin.cardId).join(", ");
  throw new Error(`cars enrichment: no editorial row for ${entry.id} (${origins})`);
};

const additionId = (addition: CarAddition): string => `${GROUP}--${addition.slug}`;

const buildPools = (cars: readonly PooledCar[]): PoolRule[] =>
  POOL_SPECS.map((spec) => {
    const ids = [...new Set(cars.filter(spec.test).map((car) => car.id))];
    if (ids.length < MIN_POOL_SIZE) {
      throw new Error(`cars enrichment: pool ${spec.slug} has ${ids.length} cars`);
    }
    return {
      slug: spec.slug,
      title: spec.title,
      section: spec.section,
      description: spec.description,
      ids,
    };
  });

export const buildGroup = (entries: readonly SourceEntry[]): GroupPlan => {
  const profiles: Profile[] = [];
  const pooled: PooledCar[] = [];
  const takenIds = new Set<string>();

  for (const entry of entries) {
    const row = rowFor(entry);
    const specs = parseCarSpecs(entry.card.ratingBasis);
    takenIds.add(entry.id);
    profiles.push({
      id: entry.id,
      role: row.role,
      facts: suppliedFacts(row, specs),
      metrics: suppliedMetrics(row, specs),
      source: SUPPLIED_SOURCE,
    });
    pooled.push({
      id: entry.id,
      year: yearOf(entry.card.subtitle),
      country: row.country,
      role: row.role,
      tags: row.tags,
    });
  }

  const additions: ExtraEntry[] = [];
  for (const addition of ADDITIONS) {
    const id = additionId(addition);
    if (takenIds.has(id)) {
      throw new Error(`cars enrichment: addition ${id} repeats an existing id`);
    }
    takenIds.add(id);
    additions.push({
      slug: addition.slug,
      name: addition.name,
      subtitle: `${addition.maker} · ${addition.year}`,
      note: addition.note,
      position: "car",
    });
    profiles.push({
      id,
      role: addition.role,
      facts: additionFacts(addition),
      metrics: additionMetrics(addition),
      source: ADDITION_SOURCE,
    });
    pooled.push({
      id,
      year: addition.year,
      country: addition.country,
      role: addition.role,
      tags: addition.tags,
    });
  }

  return { profiles, additions, pools: buildPools(pooled), method: METHOD };
};
