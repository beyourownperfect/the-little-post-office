import type { Transition } from 'motion/react';

/**
 * Unified physical motion tokens for The Little Post Office.
 * Every object on the desk has a consistent tactile weight —
 * nothing teleports, nothing bounces like rubber.
 */

/** Paper sheets, P.S. slips, matte photo prints, and twine bundles. */
export const MOTION_PAPER: Transition = {
  type: 'spring',
  stiffness: 260,
  damping: 26,
  mass: 0.9,
};

/** Brass dials, stamps, typewriter keys, latches, and magnetic shard snaps. */
export const MOTION_BRASS: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 28,
  mass: 0.8,
};

/** Warm molten wax pooling, flap fold arcs, wet ink drying, and calm fades. */
export const MOTION_WAX: Transition = {
  duration: 0.36,
  ease: [0.22, 1, 0.36, 1],
};

/** Gentle cascade delay for cards & fanned prints (capped calmly). */
export function calmStagger(index: number): number {
  return Math.min(index, 6) * 0.045;
}
