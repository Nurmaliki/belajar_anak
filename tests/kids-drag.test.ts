import { describe, expect, it } from 'vitest';
import { onPointerDown, onPointerMove, onPointerUp, type DragState } from '../src/lib/kids/game/DragDrop';

/**
 * Dragging a syllable into a slot — the multisensory half of the reading work.
 *
 * Montessori's whole-body idea does not survive a touchscreen intact: a child
 * cannot walk a wooden letter across a room in a browser. What *does* survive
 * is the hand: picking a block up and carrying it somewhere is a different
 * motor act from tapping, and it gives the child the same "this goes here" feel
 * the physical material gives.
 *
 * Two rules, both learned from how three-year-olds actually use a screen:
 *
 *  - **Tap must keep working.** A drag that is the only way in will fail for
 *    many children this age. Every draggable block is still tappable.
 *  - **A tiny wobble is not a drag.** A finger that moves two pixels while
 *    tapping must be treated as a tap, or the child's tap silently does nothing.
 */

const start = (): DragState => onPointerDown({ x: 100, y: 200 }, 'MA', 0);

describe('a drag begins only after the finger actually moves', () => {
	it('records the piece and the starting point', () => {
		const s = start();
		expect(s.syllable).toBe('MA');
		expect(s.active).toBe(false);
	});

	it('treats a 2px wobble as a tap, not a drag', () => {
		const s = onPointerMove(start(), { x: 102, y: 201 });
		expect(s.active, 'a shaky tap must not become a drag').toBe(false);
	});

	it('becomes a drag once the finger travels far enough', () => {
		const s = onPointerMove(start(), { x: 130, y: 200 });
		expect(s.active).toBe(true);
	});

	it('follows the finger while dragging', () => {
		const s = onPointerMove(onPointerMove(start(), { x: 130, y: 200 }), { x: 180, y: 260 });
		expect(s.current.x).toBe(180);
		expect(s.current.y).toBe(260);
	});
});

describe('releasing reports whether the child tapped or dragged', () => {
	it('a tap that never moved reports a tap, so the old path still runs', () => {
		const r = onPointerUp(start(), { x: 101, y: 200 })!;
		expect(r.kind).toBe('tap');
		expect(r.syllable).toBe('MA');
	});

	it('a real drag reports a drop, with where it landed', () => {
		const moved = onPointerMove(start(), { x: 300, y: 400 });
		const r = onPointerUp(moved, { x: 305, y: 402 })!;
		expect(r.kind).toBe('drag');
		expect(r.syllable).toBe('MA');
		expect(r.x).toBe(305);
	});

	it('a drag carries which slot it was released over, if any', () => {
		const moved = onPointerMove(start(), { x: 300, y: 400 });
		const r = onPointerUp(moved, { x: 305, y: 402 }, 1)!;
		expect(r.slot).toBe(1);
	});

	it('a drag released over nothing reports no slot rather than guessing', () => {
		const moved = onPointerMove(start(), { x: 300, y: 400 });
		const r = onPointerUp(moved, { x: 305, y: 402 })!;
		expect(r.slot).toBeNull();
	});

	it('releasing without starting does nothing and does not throw', () => {
		expect(() => onPointerUp(null, { x: 0, y: 0 })).not.toThrow();
	});
});
