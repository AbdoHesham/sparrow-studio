export type Point = [number, number];
export type Ring = Point[];
export type RotationRule = { kind: 'discrete'; degrees: number[] } | { kind: 'continuous' };
export type Part = {
  id: string; name: string;
  source: { format: 'svg' | 'dxf' | 'sparrow' | 'drawn'; fileName?: string; entityId?: string };
  outer: Ring; holes: Ring[]; approximationToleranceMm: number; quantity: number;
  rotations: RotationRule; preparationPosition: Point;
  /** Garment size read from the DXF piece (e.g. 'M'); sized parts scale with their size's garment count. */
  size?: string;
};
/** garments: garments in the marker for parts without a size; sizes: garments per size for sized parts.
 * Quantities scale with these counts and yardage is divided by their total. */
export type Settings = { solverPreset?: 'standard' | 'fast'; materialWidthMm: number; clearanceMm: number; timeLimitSeconds: 10 | 30 | 60 | 120 | 300 | 600 | null; garments?: number; sizes?: Record<string, number> };
export type Placement = { partId: string; copyIndex: number; xMm: number; yMm: number; angleDeg: number };
/** A document keeps the editable position of every demanded copy. */
export type Document = { name: string; parts: Part[]; settings: Settings; placements?: Placement[] };
export type Validation = { status: 'pending' | 'passed' | 'failed'; source?: 'solver'; overlapAreaMm2: number | null;
  maxBoundaryViolationMm: number | null; minClearanceMm: number | null; errors: string[] };
export type Result = { documentRevision: number; solverRevision: string; seed: string;
  elapsedSeconds: number; usedLengthMm: number; placements: Placement[]; validation: Validation };
export type Project = Document & { schemaVersion: 1; revision: number; result?: Result };
export const DEFAULT_SETTINGS: Settings = { materialWidthMm: 1000, clearanceMm: 0, timeLimitSeconds: null };
export const SOLVER_REVISION = '7f0e10f946f70a86138d3938548a13ee46464f39';
export const LIMITS = { copies: 500, verticesPerPart: 5000, verticesTotal: 100000, extent: 100000 };
// DXF exports draw the sheet on this layer; DXF import leaves it out unless chosen, so exports reimport as their parts.
export const SHEET_LAYER = 'SPARROW_SHEET';
export const defaultDXFLayers = (layers: string[]) => layers.filter((layer) => layer !== SHEET_LAYER);
export const POLICY = { linearMm: 1e-6, overlapMm2: 1e-8, angleDeg: 1e-4 };
// getRandomValues also works on HTTP LAN addresses, unlike randomUUID.
export function newPartId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
}
export function newPart(outer: Ring, name = 'Part'): Part {
  return { id: newPartId(), name, source: { format: 'drawn' }, outer, holes: [],
    approximationToleranceMm: 0, quantity: 1, rotations: { kind: 'discrete', degrees: [0, 180] }, preparationPosition: [0, 0] };
}
export function example(): Document {
  const shapes: Ring[] = [ [[0,0],[36,0],[36,12],[12,12],[12,38],[0,38]],
    [[0,0],[28,0],[36,20],[14,32],[0,20]], [[0,0],[38,0],[38,10],[26,10],[26,26],[12,26],[12,10],[0,10]],
    [[0,0],[30,0],[30,30],[0,30]] ];
  return { name: 'Workshop parts', settings: { materialWidthMm: 100, clearanceMm: 0, timeLimitSeconds: null },
    parts: shapes.map((ring, i) => ({ ...newPart(ring, ['Bracket', 'Shield', 'Tab', 'Plate'][i]), quantity: 3,
      preparationPosition: [[0,0],[40,0],[0,42],[42,42]][i] as Point })) };
}

export const validGarments = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= LIMITS.copies;
export const SIZE_ORDER = ['XXS','XS','S','M','L','XL','XXL','2XL','XXXL','3XL','4XL','5XL','6XL'];
/** Letter sizes in wearing order, then numeric sizes ascending, then anything else alphabetically. */
export const sortSizes = (sizes: string[]) => [...sizes].sort((a, b) => {
  const rank = (s: string) => { const i = SIZE_ORDER.indexOf(s.toUpperCase()); return i >= 0 ? i : Number.isFinite(Number(s)) ? 100 + Number(s) : 1e9; };
  return rank(a) - rank(b) || a.localeCompare(b);
});
export const partSizes = (doc: Document) => sortSizes([...new Set(doc.parts.flatMap(p => p.size ? [p.size] : []))]);
/** Garments in the marker for one size, or for parts without a size when `size` is omitted. */
export const garmentCount = (doc: Document, size?: string) => (size ? doc.settings.sizes?.[size] : doc.settings.garments) ?? 1;
/** Garments the marker holds: the per-size counts when any part has a size, otherwise the plain garment count. */
export function garmentTotal(doc: Document): number {
  const sizes = partSizes(doc);
  return sizes.length ? sizes.reduce((n, s) => n + garmentCount(doc, s), 0) : garmentCount(doc);
}
/** Rescale the quantities of one size (or of unsized parts) from its current garment count to `garments`,
 * e.g. 2 sleeves per garment × 5 garments = 10. */
// ponytail: proportional rescale, no stored per-garment base; a hand-edited quantity that isn't a multiple of the old count is rounded.
export function setGarments(doc: Document, garments: number, size?: string): Document {
  const old = garmentCount(doc, size);
  const settings = size ? { ...doc.settings, sizes: { ...doc.settings.sizes, [size]: garments } } : { ...doc.settings, garments };
  return { ...doc, settings, parts: doc.parts.map(part => part.size === size && part.quantity > 0
    ? { ...part, quantity: Math.max(1, Math.round(part.quantity * garments / old)) } : part) };
}
/** Marker length per garment, in metres and yards. */
export const perGarment = (usedLengthMm: number, garments = 1) =>
  ({ m: usedLengthMm / garments / 1000, yd: usedLengthMm / garments / 914.4 });

export function rotationSummary(rule: RotationRule): string {
  if (rule.kind === 'continuous') return 'Free rotation';
  const degrees = [...new Set(rule.degrees.map(d => ((d % 360) + 360) % 360))].sort((a,b) => a-b);
  if (degrees.length === 1) return 'Fixed';
  if (degrees.length === 2 && degrees[1]-degrees[0] === 180) return 'Half-turns';
  if (degrees.length === 4 && degrees.every((d,i) => d-degrees[0] === i*90)) return 'Quarter-turns';
  return `${degrees.length} angles`;
}
