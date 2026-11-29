/**
 * Blending two letters into one syllable: B + A = BA.
 *
 * **The step the game was missing.** Hutan Huruf taught letters in isolation
 * ("A like Ayam"). Kota Membaca taught whole syllables as blocks (BA-JU).
 * Nothing connected them, so the child was expected to know that B and A make
 * BA without ever having been shown it — the most important single move in
 * Indonesian reading ("eja"), and it was skipped.
 *
 * Kept deliberately small: one consonant, one vowel, one syllable. This is the
 * first time the child is asked to *combine* rather than recognise, and asking
 * for BA-JU at the same time would be two new demands at once.
 *
 * The invariants are the project's usual ones, and they matter here more than
 * anywhere because this is the first real reading step:
 *  - **A wrong answer is never a dead end.** Latch, wobble, retry.
 *  - **A correct answer settles the question**, so a double tap cannot award twice.
 *  - **Only offered choices count**; a stray value is refused without being
 *    recorded against the child.
 *  - **Every attempt counts**, including repeats of the same wrong blend — the
 *    scaffolding depends on it.
 */

export type BlendStep = 'asking' | 'answered-correct' | 'answered-wrong';

export interface BlendSessionOptions {
	/** The consonant shown, e.g. "B". */
	consonant: string;
	/** The vowel shown, e.g. "A". */
	vowel: string;
	/** The syllable choices offered, including the correct blend. */
	choices: string[];
}

export interface BlendAnswerResult {
	correct: boolean;
	step: BlendStep;
}

/** Indonesian vowels. A blend is always consonant + one of these. */
export const VOWELS = ['A', 'I', 'U', 'E', 'O'];

export class BlendSession {
	readonly consonant: string;
	readonly vowel: string;
	readonly choices: readonly string[];
	/** The syllable the two letters make. */
	readonly correctChoice: string;
	private step: BlendStep = 'asking';
	private wrong: string[] = [];
	private attempts = 0;

	constructor(options: BlendSessionOptions) {
		const consonant = options.consonant.toUpperCase();
		const vowel = options.vowel.toUpperCase();
		if (!/^[A-Z]$/.test(consonant)) {
			throw new Error(`a blend needs a single consonant, got "${options.consonant}"`);
		}
		if (!VOWELS.includes(vowel)) {
			throw new Error(`a blend needs a vowel, got "${options.vowel}"`);
		}
		if (options.choices.length < 2) {
			throw new Error('a blend question needs at least two answers to choose from');
		}
		this.consonant = consonant;
		this.vowel = vowel;
		this.correctChoice = consonant + vowel;
		this.choices = [...options.choices];
		if (!this.choices.includes(this.correctChoice)) {
			throw new Error(`the blend "${this.correctChoice}" is not among the choices`);
		}
	}

	get currentStep(): BlendStep {
		return this.step;
	}

	canAnswer(): boolean {
		return this.step === 'asking';
	}

	/** Every wrong attempt, including repeats of the same one. */
	get wrongAttempts(): number {
		return this.attempts;
	}

	get wrongChoices(): readonly string[] {
		return this.wrong;
	}

	/** The two letters, for the panel to draw side by side. */
	get letters(): [string, string] {
		return [this.consonant, this.vowel];
	}

	answer(choice: string): BlendAnswerResult {
		if (!this.choices.includes(choice)) {
			return { correct: false, step: this.step };
		}
		if (this.step !== 'asking') {
			return { correct: false, step: this.step };
		}
		if (choice === this.correctChoice) {
			this.step = 'answered-correct';
			return { correct: true, step: this.step };
		}
		this.attempts++;
		if (!this.wrong.includes(choice)) this.wrong.push(choice);
		this.step = 'answered-wrong';
		return { correct: false, step: this.step };
	}

	acknowledgeWrong(): void {
		if (this.step === 'answered-wrong') this.step = 'asking';
	}

	restart(): BlendSession {
		return new BlendSession({
			consonant: this.consonant,
			vowel: this.vowel,
			choices: [...this.choices]
		});
	}
}
