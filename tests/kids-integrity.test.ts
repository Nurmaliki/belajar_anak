import { describe, expect, it } from 'vitest';
import { emptyProgress } from '../src/lib/kids/game/ProgressTypes';
import { applyMissionResult, applyMissionWrong } from '../src/lib/kids/game/MissionReward';
import { getMission } from '../src/lib/kids/data/missions';
import { summarizeMissions, learningSnapshot } from '../src/lib/kids/game/ProgressInsights';
import { shuffleChoices } from '../src/lib/kids/game/Choices';

/**
 * The dashboard's labels must mean what they say.
 *
 * Regression: "Dikuasai" was derived from `wrongCount`, which halves on every
 * successful completion (`recordCompleted`). One wrong guess followed by one
 * correct answer therefore became "Dikuasai" — and because mission buttons are
 * laid out deterministically, a child could reach that by memorising *where*
 * the answer sat rather than by learning anything.
 *
 * A parent reading "mastered" has to be able to trust it.
 */
describe('"Dikuasai" means answered correctly on the first attempt', () => {
	it('one wrong guess then one right answer is NOT mastered', () => {
		const m = getMission('letter-a')!;
		let p = emptyProgress();
		p = applyMissionWrong(p, m.id);
		p = applyMissionResult(p, m);

		const row = summarizeMissions(p).find((r) => r.id === m.id)!;
		expect(row.firstTry, 'the clean attempt was recorded').toBe(false);
		expect(row.confidence, 'a fumbled mission is not mastered').not.toBe('mastered');
	});

	it('a mission replayed cleanly still is not mastered if it was once fumbled', () => {
		// `wrongCount` halves on every success, so two clean replays drive it to
		// zero while `firstTry` stays false. The label must follow `firstTry`.
		const m = getMission('letter-a')!;
		let p = emptyProgress();
		p = applyMissionWrong(p, m.id);
		p = applyMissionResult(p, m);
		p = applyMissionResult(p, m);
		p = applyMissionResult(p, m);

		const row = summarizeMissions(p).find((r) => r.id === m.id)!;
		expect(row.wrongCount, 'wrongCount was halved to zero by replays').toBe(0);
		expect(row.firstTry).toBe(false);
		expect(row.confidence, 'still not mastered, however often it is replayed').toBe('practising');
	});

	it('a genuinely clean first attempt is mastered', () => {
		const m = getMission('letter-a')!;
		const p = applyMissionResult(emptyProgress(), m);
		const row = summarizeMissions(p).find((r) => r.id === m.id)!;
		expect(row.firstTry).toBe(true);
		expect(row.confidence).toBe('mastered');
	});

	it('an untouched mission is never reported as mastered', () => {
		for (const row of summarizeMissions(emptyProgress())) {
			expect(row.confidence).toBe('untouched');
		}
	});

	it('the dashboard snapshot agrees with the per-mission labels', () => {
		const m = getMission('letter-b')!;
		let p = emptyProgress();
		p = applyMissionWrong(p, m.id);
		p = applyMissionResult(p, m);
		p = applyMissionResult(p, getMission('letter-c')!);

		const snap = learningSnapshot(p);
		expect(snap.mastered, 'only the clean one counts').toBe(1);
		expect(snap.practising).toBe(1);
		expect(snap.mastered + snap.practising + snap.untouched).toBe(snap.total);
	});
});

/**
 * Button order must not be memorisable.
 *
 * The mission *content* is deterministic on purpose — a child should recognise
 * the same question on a later visit. But that also fixed which slot held the
 * answer, so a child could learn "tap the second button" and win without
 * reading the prompt at all. Shuffling the order separates the two: the
 * question is stable, its answer's position is not.
 */
describe('shuffleChoices', () => {
	const base = ['A', 'B', 'C', 'D'];

	it('keeps every choice, loses none and adds none', () => {
		for (let seed = 0; seed < 40; seed++) {
			const out = shuffleChoices(base, seed);
			expect([...out].sort()).toEqual([...base].sort());
		}
	});

	it('does not mutate the array it is given', () => {
		const input = [...base];
		shuffleChoices(input, 7);
		expect(input).toEqual(base);
	});

	it('is deterministic for a given seed, so a replayed mission is stable', () => {
		expect(shuffleChoices(base, 3)).toEqual(shuffleChoices(base, 3));
	});

	it('actually moves the answer away from its authored slot', () => {
		// Over many seeds the first authored choice must not stay first every
		// time — that is the whole point.
		const firsts = new Set<string>();
		for (let seed = 0; seed < 40; seed++) firsts.add(shuffleChoices(base, seed)[0]);
		expect(firsts.size, 'the answer always sat in the same slot').toBeGreaterThan(1);
	});

	it('handles a single choice and an empty list without throwing', () => {
		expect(shuffleChoices(['A'], 1)).toEqual(['A']);
		expect(shuffleChoices([], 1)).toEqual([]);
	});
});
