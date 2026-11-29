/**
 * Dragging a syllable block into a slot.
 *
 * **Why this exists.** Every interaction in this game was a tap. Tapping is
 * easy to test and easy for a three-year-old, but it exercises one motor act
 * and one only. Montessori's whole-body principle cannot survive a touchscreen
 * intact — a child cannot carry a wooden letter across a room in a browser —
 * but the *hand* survives: picking a block up and carrying it to a slot is a
 * different act from tapping it, and it gives the same "this goes here" feel
 * the physical material gives.
 *
 * **Two rules, both learned from how three-year-olds actually use a screen:**
 *
 *  1. **Tap must keep working.** If dragging is the only way in, many children
 *     this age cannot do the task at all. Every draggable block stays tappable;
 *     a drag is an *additional* way to answer, never a replacement.
 *  2. **A shaky tap is a tap.** A finger that travels a couple of pixels while
 *     pressing must not be reinterpreted as a drag, or the child's tap silently
 *     does nothing and the game feels broken.
 *
 * This module is pure geometry and state. It holds no DOM and no Three.js, so
 * the thresholds are unit tested rather than eyeballed on a real device.
 */

/** How far a finger must travel before a press counts as a drag, in px. */
export const DRAG_THRESHOLD = 12;

export interface Point {
	x: number;
	y: number;
}

export interface DragState {
	/** The block being carried. */
	syllable: string;
	/** The block's index, so the panel can hide the original. */
	index: number;
	/** Where the press began. */
	origin: Point;
	/** Where the finger is now. */
	current: Point;
	/** False until the finger has travelled past `DRAG_THRESHOLD`. */
	active: boolean;
}

export type ReleaseKind = 'tap' | 'drag';

export interface ReleaseResult {
	kind: ReleaseKind;
	syllable: string;
	/** Where the finger left the screen. */
	x: number;
	y: number;
	/** The slot it was released over, or null when released over nothing. */
	slot: number | null;
}

/** Begin a press on a block. */
export function onPointerDown(point: Point, syllable: string, index: number): DragState {
	return {
		syllable,
		index,
		origin: { ...point },
		current: { ...point },
		active: false
	};
}

/**
 * Move the finger.
 *
 * The state becomes `active` only once the total travel exceeds the threshold.
 * Once active it stays active, even if the finger returns to where it started:
 * a child who drags out and back has still been dragging, and turning the
 * gesture back into a tap at the last moment would fire the wrong answer.
 */
export function onPointerMove(state: DragState, point: Point): DragState {
	const travelled = Math.hypot(point.x - state.origin.x, point.y - state.origin.y);
	// `current` always follows the finger, whether or not the gesture has
	// crossed the threshold yet: the panel draws the carried block from it, and
	// freezing it until `active` would make the block lag the finger at the
	// exact moment the child starts to move.
	return {
		...state,
		current: { ...point },
		active: state.active || travelled > DRAG_THRESHOLD
	};
}

/**
 * End the press.
 *
 * Reports `'tap'` when the finger never travelled far enough, so the caller can
 * run exactly the code path it ran before dragging existed. That is the whole
 * safety property of this feature: adding drag cannot break tap.
 */
export function onPointerUp(
	state: DragState | null,
	point: Point,
	slotOver: number | null = null
): ReleaseResult | null {
	if (!state) return null;

	// Re-evaluate from the release point as well as the moves: some browsers
	// coalesce pointermove events, so the last move can be short even when the
	// gesture was long.
	const travelled = Math.hypot(point.x - state.origin.x, point.y - state.origin.y);
	const wasDrag = state.active || travelled > DRAG_THRESHOLD;

	return {
		kind: wasDrag ? 'drag' : 'tap',
		syllable: state.syllable,
		x: point.x,
		y: point.y,
		slot: wasDrag ? slotOver : null
	};
}
