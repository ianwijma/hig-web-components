// The pure part of D-pad spatial focus: which tile is next in a direction (G28).
import { describe, expect, test } from 'bun:test';
import { pickSpatial, type SpatialDirection, type SpatialRect } from '../../packages/core/src/interaction/spatial-focus';

interface Tile {
  item: string;
  rect: SpatialRect;
}

function box(left: number, top: number, width: number, height: number): SpatialRect {
  return { left, top, right: left + width, bottom: top + height };
}

/** A grid of 100x100 tiles with a 20px gap, named by "row,column". Tiles are listed row by row. */
function grid(rows: number, columns: number): Tile[] {
  const tiles: Tile[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) tiles.push({ item: `${r},${c}`, rect: box(c * 120, r * 120, 100, 100) });
  }
  return tiles;
}

function from(tiles: Tile[], name: string, direction: SpatialDirection): string | undefined {
  const start = tiles.find((tile) => tile.item === name)!;
  return pickSpatial(start.rect, tiles, direction);
}

describe('3x3 grid', () => {
  const tiles = grid(3, 3);
  test('from the centre every direction picks the neighbour', () => {
    expect(from(tiles, '1,1', 'up')).toBe('0,1');
    expect(from(tiles, '1,1', 'down')).toBe('2,1');
    expect(from(tiles, '1,1', 'left')).toBe('1,0');
    expect(from(tiles, '1,1', 'right')).toBe('1,2');
  });
  test('from a corner the inner directions work', () => {
    expect(from(tiles, '0,0', 'right')).toBe('0,1');
    expect(from(tiles, '0,0', 'down')).toBe('1,0');
    expect(from(tiles, '2,2', 'left')).toBe('2,1');
    expect(from(tiles, '2,2', 'up')).toBe('1,2');
  });
  test('every edge returns undefined: there is no wrap', () => {
    for (let i = 0; i < 3; i++) {
      expect(from(tiles, `0,${i}`, 'up')).toBeUndefined();
      expect(from(tiles, `2,${i}`, 'down')).toBeUndefined();
      expect(from(tiles, `${i},0`, 'left')).toBeUndefined();
      expect(from(tiles, `${i},2`, 'right')).toBeUndefined();
    }
  });
  test('a candidate list with only the start has no target', () => {
    const only = tiles.slice(0, 1);
    for (const direction of ['up', 'down', 'left', 'right'] as const) expect(pickSpatial(only[0]!.rect, only, direction)).toBeUndefined();
  });
});

describe('uneven rows', () => {
  // A row of 4 above a row of 3 that starts half a tile to the right.
  const tiles: Tile[] = [
    ...[0, 1, 2, 3].map((c) => ({ item: `a${c}`, rect: box(c * 120, 0, 100, 100) })),
    ...[0, 1, 2].map((c) => ({ item: `b${c}`, rect: box(60 + c * 120, 120, 100, 100) })),
  ];
  test('down picks the tile with the nearest centre when two overlap', () => {
    expect(from(tiles, 'a0', 'down')).toBe('b0');
    expect(from(tiles, 'a1', 'down')).toBe('b0'); // centre 170 is 60 from b0 (110) and 60 from b1 (230): the list order decides
    expect(from(tiles, 'a2', 'down')).toBe('b1');
  });
  test('down from a tile past the shorter row picks the nearest tile below', () => {
    expect(from(tiles, 'a3', 'down')).toBe('b2');
  });
  test('up picks the nearest overlapping tile', () => {
    expect(from(tiles, 'b0', 'up')).toBe('a0');
    expect(from(tiles, 'b2', 'up')).toBe('a2');
  });
  test('left and right stay in the row', () => {
    expect(from(tiles, 'b0', 'right')).toBe('b1');
    expect(from(tiles, 'b2', 'left')).toBe('b1');
    expect(from(tiles, 'b2', 'right')).toBeUndefined();
  });
});

describe('different tile sizes', () => {
  test('a tile beside wins over a nearer tile that does not overlap', () => {
    const start = box(0, 0, 100, 100);
    const beside = { item: 'beside', rect: box(200, 10, 100, 80) };
    const nearButOff = { item: 'off', rect: box(110, 300, 50, 50) };
    expect(pickSpatial(start, [nearButOff, beside], 'right')).toBe('beside');
  });
  test('a tall tile beside two small ones picks the one that overlaps most by centre', () => {
    const start = box(0, 0, 100, 400);
    const small = [
      { item: 'top', rect: box(120, 0, 100, 100) },
      { item: 'low', rect: box(120, 300, 100, 100) },
    ];
    // Both overlap and both have the same gap: the centre offset breaks the tie (200 from either), then the list order.
    expect(pickSpatial(start, small, 'right')).toBe('top');
  });
  test('the nearer of two tiles in line wins', () => {
    const start = box(0, 0, 100, 100);
    const near = { item: 'near', rect: box(120, 0, 300, 100) };
    const far = { item: 'far', rect: box(500, 0, 100, 100) };
    expect(pickSpatial(start, [far, near], 'right')).toBe('near');
  });
  test('a wide tile below is found by overlap, not by centre', () => {
    const start = box(0, 0, 100, 100);
    const wide = { item: 'wide', rect: box(-300, 120, 800, 100) };
    const small = { item: 'small', rect: box(150, 120, 50, 100) };
    expect(pickSpatial(start, [small, wide], 'down')).toBe('wide');
  });
});

describe('ties and tolerance', () => {
  test('equal score and equal centre offset goes to the first in the list', () => {
    const start = box(100, 100, 100, 100);
    const left = { item: 'left', rect: box(0, 220, 100, 100) };
    const right = { item: 'right', rect: box(200, 220, 100, 100) };
    expect(pickSpatial(start, [left, right], 'down')).toBe('left');
    expect(pickSpatial(start, [right, left], 'down')).toBe('right');
  });
  test('equal score goes to the smaller centre offset before list order', () => {
    const start = box(0, 0, 100, 100);
    // Same primary gap. Both overlap vertically (cross 0); the second is centred on the start.
    const offset = { item: 'offset', rect: box(120, 60, 100, 100) };
    const centred = { item: 'centred', rect: box(120, 0, 100, 100) };
    expect(pickSpatial(start, [offset, centred], 'right')).toBe('centred');
  });
  test('a tile touching the edge counts, one overlapping by more than a pixel does not', () => {
    const start = box(0, 0, 100, 100);
    expect(pickSpatial(start, [{ item: 'touch', rect: box(100, 0, 100, 100) }], 'right')).toBe('touch');
    expect(pickSpatial(start, [{ item: 'within', rect: box(99.5, 0, 100, 100) }], 'right')).toBe('within');
    expect(pickSpatial(start, [{ item: 'inside', rect: box(50, 0, 100, 100) }], 'right')).toBeUndefined();
  });
  test('the same box is never a target', () => {
    const start = box(0, 0, 100, 100);
    expect(pickSpatial(start, [{ item: 'same', rect: box(0, 0, 100, 100) }], 'right')).toBeUndefined();
  });
  test('an empty list has no target', () => expect(pickSpatial(box(0, 0, 10, 10), [], 'up')).toBeUndefined());
});
