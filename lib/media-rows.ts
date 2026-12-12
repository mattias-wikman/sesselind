import type { Block, GridSectionData } from './content';
import { filmRatio } from './content';

/**
 * Turns a grid section made only of media (Beauty, the motion pages, the opening video) into
 * rows with one even gap, the way the galleries are laid out.
 *
 * The section's CSS places every block on a 24-column grid. That placement decides what sits
 * side by side and in what order; the gaps it produced were uneven and are not kept. Blocks
 * stacked in the same place (a Beauty tile's image over its video) become one unit.
 */

export type MediaUnit = {
  key: string;
  /** Width / height of the unit. */
  ratio: number;
  /** Bottom block first. */
  blocks: { block: Block; z: number }[];
  /** Position in the single phone column. */
  phoneOrder: number;
};

export type MediaRow = {
  key: string;
  units: MediaUnit[];
  /** Share of the full width this row spans, in grid columns out of 24, and where it starts. */
  span: number;
  offset: number;
  text?: Block;
};

type Area = { r0: number; c0: number; r1: number; c1: number };
type Placed = { block: Block; phone: Area; desktop: Area; z: number };

const COLUMNS = 24;
const FIRST_LINE = 2; // grid line of the first content column; line 1 is the side gutter

const isMedia = (block: Block) => block.kind === 'image' || block.kind === 'video' || block.kind === 'code';

/** A grid section is laid out as rows when everything in it is media, apart from the odd text. */
export function isMediaSection(section: GridSectionData): boolean {
  const media = section.blocks.filter(isMedia).length;
  return media > 0 && section.blocks.every((block) => isMedia(block) || block.kind === 'text') && media >= section.blocks.length - 1;
}

function ratioOf(block: Block): number | undefined {
  if (block.kind === 'image') return block.image.w / block.image.h;
  if (block.kind === 'video') return block.ratio;
  if (block.kind === 'code') return filmRatio(block.src);
  return undefined;
}

function parseArea(value: string): Area {
  const [r0, c0, r1, c1] = value.split('/').map((n) => Number(n.trim()));
  return { r0, c0, r1, c1 };
}

/** Each block's rules list its phone position first and its desktop position second. */
function place(section: GridSectionData): Placed[] {
  const rules = new Map<string, { areas: string[]; z: number }>();
  for (const m of section.css.matchAll(/\.(fe-block-[\w-]+)\s*\{\s*grid-area:\s*([\d\s/-]+);\s*(?:z-index:\s*(-?\d+))?/g)) {
    const entry = rules.get(m[1]) ?? { areas: [], z: 0 };
    entry.areas.push(m[2]);
    if (m[3] !== undefined) entry.z = Number(m[3]);
    rules.set(m[1], entry);
  }
  return section.blocks.map((block, index) => {
    const entry = rules.get(block.id);
    const phone = parseArea(entry?.areas[0] ?? `${index + 1}/2/${index + 2}/10`);
    const desktop = entry?.areas[1] ? parseArea(entry.areas[1]) : { r0: phone.r0, c0: FIRST_LINE, r1: phone.r1, c1: FIRST_LINE + COLUMNS };
    return { block, phone, desktop, z: entry?.z ?? 0 };
  });
}

const overlap = (a0: number, a1: number, b0: number, b1: number) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));

/** How much two areas coincide: their shared area over their combined area, 0 to 1. */
function coincidence(a: Area, b: Area): number {
  const shared = overlap(a.r0, a.r1, b.r0, b.r1) * overlap(a.c0, a.c1, b.c0, b.c1);
  const size = (x: Area) => (x.r1 - x.r0) * (x.c1 - x.c0);
  return shared / (size(a) + size(b) - shared);
}

export function mediaRows(section: GridSectionData): MediaRow[] {
  const placed = place(section);

  // Group stacked media into units; text stays on its own. A block joins the one unit whose
  // first block it coincides with most. Some images were placed in an oversized area that
  // reaches into the next tile, so units are compared with their first block only.
  const groups: Placed[][] = [];
  for (const item of placed) {
    let best: Placed[] | undefined;
    let bestScore = 0.4;
    if (isMedia(item.block)) {
      for (const group of groups) {
        if (!isMedia(group[0].block)) continue;
        const score = coincidence(group[0].desktop, item.desktop);
        if (score > bestScore) [best, bestScore] = [group, score];
      }
    }
    if (best) best.push(item);
    else groups.push([item]);
  }

  type Unit = { area: Area; phoneRow: number; items: Placed[] };
  const units: Unit[] = groups.map((items) => ({
    items,
    phoneRow: Math.min(...items.map((i) => i.phone.r0)),
    area: {
      r0: Math.min(...items.map((i) => i.desktop.r0)),
      r1: Math.max(...items.map((i) => i.desktop.r1)),
      c0: Math.min(...items.map((i) => i.desktop.c0)),
      c1: Math.max(...items.map((i) => i.desktop.c1)),
    },
  }));

  const phoneOrder = new Map([...units].sort((a, b) => a.phoneRow - b.phoneRow).map((unit, index) => [unit, index]));

  // Units that share most of their height and sit in different columns form a desktop row.
  const sorted = [...units].sort((a, b) => a.area.r0 - b.area.r0 || a.area.c0 - b.area.c0);
  const bands: Unit[][] = [];
  for (const unit of sorted) {
    const band = bands[bands.length - 1];
    if (band && isMedia(unit.items[0].block) && isMedia(band[0].items[0].block)) {
      const r0 = Math.min(...band.map((u) => u.area.r0));
      const r1 = Math.max(...band.map((u) => u.area.r1));
      const shared = overlap(r0, r1, unit.area.r0, unit.area.r1) / Math.min(r1 - r0, unit.area.r1 - unit.area.r0);
      const clash = band.some((u) => overlap(u.area.c0, u.area.c1, unit.area.c0, unit.area.c1) > 0);
      if (shared > 0.5 && !clash) {
        band.push(unit);
        continue;
      }
    }
    bands.push([unit]);
  }

  // The usual number of tiles in a row: 4 on Beauty, 2 on the motion pages.
  const tally = new Map<number, number>();
  for (const band of bands) if (isMedia(band[0].items[0].block)) tally.set(band.length, (tally.get(band.length) ?? 0) + 1);
  const usual = [...tally].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 1;

  return bands.map((band) => {
    band.sort((a, b) => a.area.c0 - b.area.c0);
    const c0 = Math.min(...band.map((u) => u.area.c0));
    const c1 = Math.max(...band.map((u) => u.area.c1));
    // Rows fill the width. A row with fewer tiles than usual (Beauty's last row, a film left
    // on its own) keeps its share of the columns instead, so its tiles match the rows above.
    const full = band.length >= usual || (c0 <= FIRST_LINE + 1 && c1 >= FIRST_LINE + COLUMNS - 1);
    const row: MediaRow = {
      key: band[0].items[0].block.id,
      span: full ? COLUMNS : c1 - c0,
      offset: full ? 0 : c0 - FIRST_LINE,
      units: [],
    };
    if (!isMedia(band[0].items[0].block)) {
      row.text = band[0].items[0].block;
      row.units = [{ key: row.key, ratio: 1, blocks: [], phoneOrder: phoneOrder.get(band[0]) ?? 0 }];
      return row;
    }
    row.units = band.map((unit) => {
      const blocks = [...unit.items].sort((a, b) => a.z - b.z).map(({ block, z }) => ({ block, z }));
      const ratio = unit.items.map((i) => ratioOf(i.block)).find((r) => r !== undefined) ?? 16 / 9;
      return { key: unit.items[0].block.id, ratio, blocks, phoneOrder: phoneOrder.get(unit) ?? 0 };
    });
    return row;
  });
}
