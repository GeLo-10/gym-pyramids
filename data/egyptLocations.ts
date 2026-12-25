/**
 * Egypt administrative-division hierarchy: 27 governorates -> 351 cities /
 * centers -> 5,716 cities, villages and areas.
 *
 * Source JSON lives in `public/data/egypt/` so it is fetched on demand instead
 * of bloating the initial bundle. Every list is cached for the session.
 *
 * Data notes:
 *  - Everything is displayed in Arabic (`name_ar`).
 *  - `name_en` is kept only so older orders that stored an English city name
 *    can still be matched back onto dataset ids.
 */

export interface EgyptLocationRow {
  id: string;
  code?: string | null;
  name_ar: string;
  name_en: string;
  /** Set when the plain display name is ambiguous inside its parent. */
  label?: string;
}

export interface EgyptCenterRow extends EgyptLocationRow {
  governorate_id: string;
}

export interface EgyptAreaRow extends EgyptLocationRow {
  center_gov_id: string;
  governorate_id: string;
}

export type EgyptLocationLevel = 'governorate' | 'center' | 'area';

export interface EgyptLocationBundle {
  governorates: EgyptLocationRow[];
  centers: EgyptCenterRow[];
  areas: EgyptAreaRow[];
  centersByGovernorate: Map<string, EgyptCenterRow[]>;
  areasByCenter: Map<string, EgyptAreaRow[]>;
  /**
   * Ids are only unique *within* a level (a governorate, a center and an area
   * can all be id "4"), so lookups must always name the level.
   */
  rowsByLevel: Record<EgyptLocationLevel, Map<string, EgyptLocationRow>>;
}

// Imported rather than fetched: fetch() is blocked for file:// pages, so
// double-clicking dist/index.html must still be able to show the dropdowns.
import governoratesData from '../public/data/egypt/governorates.json';
import centersData from '../public/data/egypt/centers.json';
import areasData from '../public/data/egypt/areas.json';

/** Sentinel used when an area is not covered by the dataset. */
export const OTHER_AREA = '__other__';

const clean = (v: unknown): string =>
  String(v ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/[\u200e\u200f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Arabic is the display language, so `name_ar` always wins. The upstream
 * dataset only carries real English names for governorates and cities - every
 * area row duplicates its Arabic name into `name_en` - so showing English would
 * leave the whole village level untranslated anyway.
 */
export function locationName(row: EgyptLocationRow | null | undefined): string {
  if (!row) return '';
  return clean(row.name_ar) || clean(row.name_en);
}

const collator = new Intl.Collator('ar', { sensitivity: 'base', numeric: true });

/**
 * Cities that share an English name are told apart by their Arabic prefix
 * ("قسم ميت غمر" = district vs "مركز ميت غمر" = markaz). In Arabic mode the
 * prefix is already part of the name, so a label is only needed for the rare
 * case of two rows with a byte-identical Arabic name - the official code then
 * keeps them apart. Nothing is ever dropped.
 */
function disambiguator(row: EgyptLocationRow): string {
  return row.code ? `#${row.code}` : `#${row.id}`;
}

/** Text shown in a dropdown: the display name, qualified if it repeats here. */
export function locationLabel(row: EgyptLocationRow | null | undefined): string {
  if (!row) return '';
  return row.label || locationName(row);
}

/**
 * Sorts rows and flags the ones whose display name repeats inside this parent.
 * Nothing is ever removed: ids are unique and every row is a real place.
 */
function sortAndLabel<T extends EgyptLocationRow>(rows: T[]): T[] {
  const sorted = rows
    .filter((r) => locationName(r))
    .sort((a, b) => collator.compare(locationName(a), locationName(b)));
  const counts = new Map<string, number>();
  for (const row of sorted) {
    const key = locationName(row).toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return sorted.map((row) => {
    if ((counts.get(locationName(row).toLowerCase()) || 0) < 2) return row;
    return { ...row, label: `${locationName(row)} \u2014 ${disambiguator(row)}` };
  });
}

let bundlePromise: Promise<EgyptLocationBundle> | null = null;

async function buildBundle(): Promise<EgyptLocationBundle> {
  const governorates = governoratesData as EgyptLocationRow[];
  const centers = centersData as EgyptCenterRow[];
  const areas = areasData as EgyptAreaRow[];

  const centersByGovernorate = new Map<string, EgyptCenterRow[]>();
  for (const center of centers) {
    const key = String(center.governorate_id);
    const list = centersByGovernorate.get(key);
    if (list) list.push(center);
    else centersByGovernorate.set(key, [center]);
  }
  for (const [key, list] of centersByGovernorate) {
    centersByGovernorate.set(key, sortAndLabel(list));
  }

  // Names are only unique *within* a parent, so dedupe per group - never
  // globally, which would drop same-named areas in different centers.
  const areasByCenter = new Map<string, EgyptAreaRow[]>();
  for (const area of areas) {
    const key = String(area.center_gov_id);
    const list = areasByCenter.get(key);
    if (list) list.push(area);
    else areasByCenter.set(key, [area]);
  }
  for (const [key, list] of areasByCenter) {
    areasByCenter.set(key, sortAndLabel(list));
  }

  const rowsByLevel: Record<EgyptLocationLevel, Map<string, EgyptLocationRow>> = {
    governorate: new Map(),
    center: new Map(),
    area: new Map(),
  };
  for (const row of governorates) rowsByLevel.governorate.set(String(row.id), row);
  for (const row of centers) rowsByLevel.center.set(String(row.id), row);
  for (const row of areas) rowsByLevel.area.set(String(row.id), row);

  return {
    governorates: sortAndLabel(governorates),
    centers: sortAndLabel(centers),
    areas: sortAndLabel(areas),
    centersByGovernorate,
    areasByCenter,
    rowsByLevel,
  };
}

/** Loads (once) and returns the full hierarchy. Safe to call from many places. */
export function loadEgyptLocations(): Promise<EgyptLocationBundle> {
  if (!bundlePromise) {
    bundlePromise = buildBundle().catch((err) => {
      bundlePromise = null;
      throw err;
    });
  }
  return bundlePromise;
}

export function findLocationById(
  bundle: EgyptLocationBundle | null,
  level: EgyptLocationLevel,
  id: string | null | undefined
): EgyptLocationRow | undefined {
  if (!bundle || !id) return undefined;
  return bundle.rowsByLevel[level].get(String(id));
}

function findByName<T extends EgyptLocationRow>(
  rows: T[],
  name: string | null | undefined
): T | undefined {
  const target = clean(name).toLowerCase();
  if (!target) return undefined;
  return rows.find((row) => {
    const en = clean(row.name_en).toLowerCase();
    const ar = clean(row.name_ar).toLowerCase();
    return en === target || ar === target || locationName(row).toLowerCase() === target;
  });
}

/**
 * Resolves a stored location back to dataset ids. Lets older orders (which only
 * kept a free-text city) pre-fill the cascade instead of resetting it.
 */
export function matchStoredLocation(
  bundle: EgyptLocationBundle | null,
  stored: { governorateId?: string; centerId?: string; areaId?: string } & {
    governorateName?: string;
    centerName?: string;
    areaName?: string;
  }
): { governorateId: string; centerId: string; areaId: string } {
  const empty = { governorateId: '', centerId: '', areaId: '' };
  if (!bundle) return empty;

  let governorateId = clean(stored.governorateId);
  if (!governorateId) {
    const row = findByName(bundle.governorates, stored.governorateName);
    governorateId = row ? String(row.id) : '';
  }

  let centerId = clean(stored.centerId);
  if (!centerId) {
    const scope = governorateId ? bundle.centersByGovernorate.get(governorateId) || [] : bundle.centers;
    const row = findByName(scope, stored.centerName);
    centerId = row ? String(row.id) : '';
  }

  let areaId = clean(stored.areaId);
  if (!areaId) {
    const scope = centerId ? bundle.areasByCenter.get(centerId) || [] : bundle.areas;
    const row = findByName(scope, stored.areaName);
    areaId = row ? String(row.id) : '';
  }

  return { governorateId, centerId, areaId };
}
