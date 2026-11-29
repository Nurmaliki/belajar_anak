import { describe, expect, it } from 'vitest';
import { BlendSession } from '../src/lib/kids/activities/blending/BlendSession';
import { blendMission } from '../src/lib/kids/activities/blending/blendMission';
import { getMission, AREA_ROTATION } from '../src/lib/kids/data/missions';

/**
 * The bridge that was missing.
 *
 * Hutan Huruf taught letters in isolation ("A like Ayam"). Kota Membaca taught
 * syllables as whole blocks (BA-JU). Nothing connected the two: a child was
 * expected to know that B and A make BA without ever being shown it. That is
 * the single most important step in Indonesian reading ("eja"), and the game
 * skipped it.
 *
 * The question is small on purpose — one consonant, one vowel, one answer —
 * because it is the first time the child is asked to *combine* rather than
 * recognise.
 */
describe('BlendSession: two letters become one syllable', () => {
	const make = () => new BlendSession({ consonant: 'B', vowel: 'A', choices: ['BA', 'BI', 'BU'] });

	it('shows the two sounds and expects their blend', () => {
		const s = make();
		expect(s.consonant).toBe('B');
		expect(s.vowel).toBe('A');
		expect(s.correctChoice).toBe('BA');
	});

	it('accepts the blend', () => {
		expect(make().answer('BA').correct).toBe(true);
	});

	it('a wrong blend is never a dead end', () => {
		const s = make();
		expect(s.answer('BI').correct).toBe(false);
		expect(s.currentStep).toBe('answered-wrong');
		s.acknowledgeWrong();
		expect(s.answer('BA').correct).toBe(true);
	});

	it('a second tap after success does not award twice', () => {
		const s = make();
		s.answer('BA');
		expect(s.answer('BA').correct).toBe(false);
	});

	it('counts attempts, including repeats of the same wrong choice', () => {
		const s = make();
		for (let i = 0; i < 3; i++) {
			s.answer('BU');
			s.acknowledgeWrong();
		}
		expect(s.wrongAttempts).toBe(3);
	});

	it('refuses a choice it was never given', () => {
		const s = make();
		expect(s.answer('MA').correct).toBe(false);
		expect(s.wrongAttempts).toBe(0);
	});

	it('refuses to build a syllable that is not on offer', () => {
		expect(() => new BlendSession({ consonant: 'B', vowel: 'A', choices: ['BI', 'BU'] })).toThrow();
	});
});

describe('blendMission', () => {
	const base = {
		id: 'blend-ba',
		title: 'B dan A',
		instruction: 'B ditambah A jadi apa?',
		consonant: 'B',
		vowel: 'A',
		choices: ['BA', 'BI', 'BU']
	};

	it('carries the two letters so the panel can show them', () => {
		const m = blendMission(base);
		expect(m.kind).toBe('blend-letters');
		expect(m.blend).toEqual({ consonant: 'B', vowel: 'A' });
		expect(m.targetAnswer).toBe('BA');
	});

	it('belongs to the reading area, where it is read', () => {
		expect(blendMission(base).area).toBe('reading');
	});

	it('throws when the blend is not offered, because that mission is unwinnable', () => {
		expect(() => blendMission({ ...base, choices: ['BI', 'BU'] })).toThrow(/no button/);
	});

	it('throws on a vowel that is not a vowel', () => {
		expect(() => blendMission({ ...base, vowel: 'B' })).toThrow();
	});
});

describe('the bridge is actually in the game', () => {
	it('the reading area offers at least one blend mission', () => {
		const blends = AREA_ROTATION.reading.filter((id) => getMission(id)?.kind === 'blend-letters');
		expect(blends.length).toBeGreaterThan(0);
	});

	it('every blend mission has a consonant and a vowel', () => {
		for (const id of AREA_ROTATION.reading) {
			const m = getMission(id)!;
			if (m.kind !== 'blend-letters') continue;
			expect(m.blend?.consonant, `${id} has no consonant`).toBeTruthy();
			expect(m.blend?.vowel, `${id} has no vowel`).toMatch(/[AIUEO]/);
		}
	});

	it('a blend mission comes before the word missions that depend on it', () => {
		// Order matters pedagogically: the child should meet B+A=BA before
		// being asked to read BA in a word.
		const ids = AREA_ROTATION.reading;
		const firstBlend = ids.findIndex((id) => getMission(id)?.kind === 'blend-letters');
		const firstWord = ids.findIndex((id) => getMission(id)?.kind === 'assemble-word');
		expect(firstBlend, 'no blend mission').toBeGreaterThanOrEqual(0);
		expect(firstWord, 'no word mission').toBeGreaterThanOrEqual(0);
		expect(firstBlend, 'words are asked before the blend that teaches them').toBeLessThan(firstWord);
	});
});
