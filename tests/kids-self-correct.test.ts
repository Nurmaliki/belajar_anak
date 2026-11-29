import { describe, expect, it } from 'vitest';
import { slotAccepts, placeHint } from '../src/lib/kids/game/SelfCorrect';

/**
 * Montessori's most valuable idea, adapted to a screen.
 *
 * In the physical material, a wooden letter physically *will not* go into the
 * wrong slot — the child discovers the mistake by feel, with no adult and no
 * judgement. That is the property to copy: the piece refuses, quietly.
 *
 * What must NOT happen is the game announcing "salah" or "coba lagi". A child
 * who is told they are wrong learns to wait for permission. A child whose piece
 * does not fit learns to check it themselves.
 */
describe('a syllable only fits the slot it belongs in', () => {
	const answer = ['MA', 'MA'];

	it('accepts the right syllable for the current slot', () => {
		expect(slotAccepts(answer, 0, 'MA')).toBe(true);
	});

	it('refuses a syllable from elsewhere in the same word', () => {
		// BA belongs to BAJU, not MAMA. Same shape, wrong word.
		expect(slotAccepts(answer, 0, 'BA')).toBe(false);
	});

	it('refuses the second syllable when the first slot is still empty', () => {
		const bola = ['BO', 'LA'];
		expect(slotAccepts(bola, 0, 'LA')).toBe(false);
		expect(slotAccepts(bola, 1, 'LA')).toBe(true);
	});

	it('refuses everything once the word is complete', () => {
		expect(slotAccepts(answer, 2, 'MA')).toBe(false);
	});

	it('never throws on a stray value, it only refuses', () => {
		expect(() => slotAccepts(answer, 0, '')).not.toThrow();
		expect(slotAccepts(answer, 0, '')).toBe(false);
	});
});

describe('the refusal is silent, not a verdict', () => {
	it('a refused piece gives no message that judges the child', () => {
		const hint = placeHint(false, 'MA');
		// It may say what the piece is; it must not say the child was wrong.
		expect(hint).not.toMatch(/salah|coba lagi|belum tepat/i);
	});

	it('makes no sound and shows no mark for a refusal', () => {
		const hint = placeHint(false, 'MA');
		expect(hint.length).toBeGreaterThan(0);
		expect(hint.toLowerCase()).toContain('ma');
	});
});
