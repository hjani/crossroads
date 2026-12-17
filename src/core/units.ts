/**
 * The units a number is in, as types: a signature says `Meters`, not a
 * comment "in meters". Types only → nothing of it exists at runtime.
 *
 * - a plain `number` converts to any of them → formulas keep `+ − · /`
 * - one unit never converts to another: `Seconds` where `Meters` is asked
 *   for is a compile error
 * - derived units are not checked: `Meters / Seconds` is a plain `number`
 *   - TypeScript cannot overload operators; checking them would take a
 *     function call per operation instead
 */

/** Names the tag below; declared only, so never emitted. */
declare const unit: unique symbol;

/**
 * A number in unit `U`. The tag is optional → a plain `number`, which has
 * none, converts; another unit's tag clashes.
 */
type Quantity<U extends string> = number & { readonly [unit]?: U };

export type Meters = Quantity<"m">;
export type Seconds = Quantity<"s">;
export type Radians = Quantity<"rad">;
export type Pixels = Quantity<"px">;
export type MetersPerSecond = Quantity<"m/s">;
export type MetersPerSecondSquared = Quantity<"m/s²">;
export type PixelsPerSecond = Quantity<"px/s">;
