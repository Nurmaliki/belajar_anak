import type { MissionDefinition } from '../../types';
import { VOWELS } from './BlendSession';

export interface BlendMissionInput {
	id: string;
	title: string;
	instruction: string;
	/** The consonant shown, e.g. "B". */
	consonant: string;
	/** The vowel shown, e.g. "A". */
	vowel: string;
	/** The syllable choices offered, including the correct blend. */
	choices: string[];
	stars?: number;
}

/**
 * Builds a "B and A make what?" mission — the bridge from letters to syllables.
 *
 * Validated at load for the same reason as every other builder: a mission whose
 * blend is not among its buttons is unwinnable, and a preschooler cannot report
 * that. The letters are also normalised here so the panel never has to guess
 * whether it is drawing "b" or "B".
 */
export function blendMission(input: BlendMissionInput): MissionDefinition {
	const consonant = input.consonant.toUpperCase();
	const vowel = input.vowel.toUpperCase();
	if (!/^[A-Z]$/.test(consonant)) {
		throw new Error(`mission "${input.id}" needs a single consonant letter`);
	}
	if (!VOWELS.includes(vowel)) {
		throw new Error(`mission "${input.id}" needs a vowel, got "${input.vowel}"`);
	}
	const blend = consonant + vowel;
	if (!input.choices.includes(blend)) {
		throw new Error(`mission "${input.id}" offers no button for its blend "${blend}"`);
	}
	if (new Set(input.choices).size !== input.choices.length) {
		throw new Error(`mission "${input.id}" repeats an answer`);
	}
	return {
		id: input.id,
		area: 'reading',
		title: input.title,
		instruction: input.instruction,
		kind: 'blend-letters',
		targetAnswer: blend,
		choices: [...input.choices],
		// The two letters are data, so the panel draws exactly what it was given
		// and a reworded title cannot silently change the question.
		blend: { consonant, vowel },
		teaches: { syllables: [blend] },
		stars: input.stars ?? 1
	};
}
