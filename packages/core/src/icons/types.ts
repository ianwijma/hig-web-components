/** One SVG child element of a Tabler icon: tag name and attributes. */
export type TablerIconNode = readonly [tag: string, attrs: Readonly<Record<string, string>>];

/**
 * Data of one Tabler icon (decision G5-1). `scripts/build-icons.ts` generates one
 * constant of this type per icon into `tabler.generated.ts`.
 */
export interface TablerIconData {
  /** Tabler name, for example `arrow-left`. The filled variant has the same name. */
  readonly name: string;
  /** True for the filled variant, false for the outline variant. */
  readonly filled: boolean;
  /** Children of the 24 x 24 `<svg>`. */
  readonly nodes: readonly TablerIconNode[];
}
