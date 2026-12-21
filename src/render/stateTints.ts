import { STATE_COLOR } from "./colors";
import { PART_STATE, type PartState } from "./PartStates";

/**
 * The tint each `PART_STATE` shows, by its number. `NONE` and `HIDDEN` show
 * none, but the shader indexes the table by every state.
 */
export const STATE_TINTS: Record<PartState, number> = {
  [PART_STATE.NONE]: 0,
  [PART_STATE.AIMED]: STATE_COLOR.AIMED,
  [PART_STATE.SELECTED]: STATE_COLOR.SELECTED,
  [PART_STATE.PLANNED]: STATE_COLOR.PLANNED,
  [PART_STATE.REFUSED]: STATE_COLOR.REFUSED,
  [PART_STATE.HIDDEN]: 0,
};
