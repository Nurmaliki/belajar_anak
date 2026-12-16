#!/usr/bin/env node
/**
 * Generate narration audio for Dunia Pintar 3D.
 *
 * Renders every line in the narration corpus with ElevenLabs' Indonesian
 * voices, writing an MP3 per key into `static/audio/`.
 *
 * Why this design:
 *  - The app ships real audio, so narration sounds native — `speechSynthesis`
 *    remains only a fallback, per AGENTS.md ("never depend on a file that is
 *    not there" — absence simply falls back).
 *  - Files are generated at build time, not runtime, so a child playing uses
 *    0 bytes of network and there is no per-play API cost.
 *  - Idempotent: a baris whose MP3 already exists is skipped, so re-running
 *    never costs anything and never re-renders unchanged lines.
 *
 * Usage:
 *   node scripts/generate-voice.mjs            # render missing lines only
 *   node scripts/generate-voice.mjs --force    # re-render everything
 *
 * Requires ELEVENLABS_API_KEY in the environment and internet access to
 * api.elevenlabs.io. ffmpeg on PATH is used only for the pitched lines (the
 * animal cries). Voice ids are not secret and default to the two
 * Indonesian voices this game ships with:
 *   Bubu / narrator — Irma, "Calm Indonesian Teacher" (female)
 *   Bimo            — Bima, "Warm Indonesian Storyteller" (male)
 */

import { mkdir, readFile, access, readdir, rm, writeFile, rename } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { buildCorpus } from './narration-corpus.mjs';

const run = promisify(execFile);

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const AUDIO_DIR = join(ROOT, 'static', 'audio');
const MANIFEST = join(AUDIO_DIR, 'manifest.json');

const API_KEY = process.env.ELEVENLABS_API_KEY;
const BUBU_VOICE_ID = process.env.BUBU_VOICE_ID || 'NDafJhAiP86TdSmualT9';
const BIMO_VOICE_ID = process.env.BIMO_VOICE_ID || 'pKKlYLBtz87xwGSx70c0';

// eleven_v4 is deliberately not used: it ignores `voice_settings.speed`, which
// is what carries the per-line pacing below.
const MODEL_ID = 'eleven_multilingual_v2';
const OUTPUT_FORMAT = 'mp3_44100_128';
const VOICE_SETTINGS = { stability: 0.5, similarity_boost: 0.75, style: 0, use_speaker_boost: true };

const FORCE = process.argv.includes('--force');

/** ElevenLabs only accepts speed in [0.7, 1.2]; the corpus stays inside it. */
function clampSpeed(rate) {
	return Math.min(1.2, Math.max(0.7, rate));
}

const SAMPLE_RATE = 44100;

/** Shift pitch by semitones without changing duration (asetrate + atempo).
 *  The API has no pitch control, and an animal cry at the wrong register is
 *  just a teacher reading a word aloud.
 */
async function applyPitch(dest, semitones) {
	const ratio = 2 ** (semitones / 12);
	const filter = `asetrate=${Math.round(SAMPLE_RATE * ratio)},aresample=${SAMPLE_RATE},atempo=${(1 / ratio).toFixed(6)}`;
	const tmp = `${dest}.tmp.mp3`;
	await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', dest, '-af', filter, '-b:a', '128k', tmp]);
	await rename(tmp, dest);
}

/** Render one line to MP3 through the ElevenLabs text-to-speech REST API.
 *  Retries on 429; any other failure throws with the response body attached,
 *  because ElevenLabs reports real reasons (missing permission, plan too low,
 *  voice not in library) in that body and they are invisible otherwise.
 */
async function renderLine(entry, dest) {
	const voiceId = entry.voice === 'bimo' ? BIMO_VOICE_ID : BUBU_VOICE_ID;
	const url = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=${OUTPUT_FORMAT}`;
	const body = JSON.stringify({
		text: entry.text,
		model_id: MODEL_ID,
		voice_settings: { ...VOICE_SETTINGS, speed: clampSpeed(entry.rate) }
	});
	for (let attempt = 0; ; attempt++) {
		const res = await fetch(url, {
			method: 'POST',
			headers: { 'xi-api-key': API_KEY, 'Content-Type': 'application/json' },
			body,
			signal: AbortSignal.timeout(60_000)
		});
		if (res.ok) {
			await writeFile(dest, Buffer.from(await res.arrayBuffer()));
			if (entry.pitch) await applyPitch(dest, entry.pitch);
			return;
		}
		const detail = (await res.text()).replace(/\s+/g, ' ').slice(0, 200);
		if (res.status === 429 && attempt < 3) {
			await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
			continue;
		}
		throw new Error(`${res.status} ${detail}`);
	}
}

/** Crash loudly if a rendered file is empty/zero bytes — a build-time guard. */
async function assertAudio(dest, key) {
	const st = await access(dest).then(
		() => undefined,
		() => 0
	);
	// access() returns nothing on success; we re-stat via readFile size below.
	const buf = await readFile(dest);
	if (buf.length === 0) throw new Error(`generated empty audio for "${key}" (${dest})`);
}

async function main() {
	if (!API_KEY) {
		throw new Error('ELEVENLABS_API_KEY is not set — see the header of this file.');
	}
	const srv = await createServer({
		server: { middlewareMode: true },
		appType: 'custom',
		logLevel: 'silent'
	});
	try {
		const corpus = await buildCorpus((id) => srv.ssrLoadModule(id));
		await mkdir(AUDIO_DIR, { recursive: true });

		let generated = 0;
		let skipped = 0;
		const manifest = {};

		// Two corpus entries can speak the *same text*: the letter B says "be"
		// and the syllable BE says "be", and the runtime looks audio up by
		// spoken text, so they share one file by definition. Rendering one file
		// per *key* then shipped a second, unreachable MP3 (letter-b.mp3) that
		// the manifest could never point at, because the later entry had already
		// claimed that text. Key by text instead: one spoken line, one file.
		const fileForText = new Map();

		for (const entry of corpus) {
			const spoken = normalise(entry.text);
			let file = fileForText.get(spoken);
			if (!file) {
				file = `${entry.key}.mp3`;
				fileForText.set(spoken, file);
			}
			const dest = join(AUDIO_DIR, file);
			// Manifest maps the spoken text (normalised) to the bundled file, so
			// the runtime can find a line by the exact string the engine speaks
			// — no key plumbing through every call site.
			manifest[spoken] = file;

			const exists =
				!FORCE &&
				(await access(dest).then(() => true, () => false));
			if (exists) {
				skipped++;
				continue;
			}

			process.stdout.write(`  ${entry.key} … `);
			try {
				await renderLine(entry, dest);
				await assertAudio(dest, entry.key);
				generated++;
				console.log('ok');
			} catch (err) {
				// Leave no broken file: remove and let the runtime fall back.
				await import('node:fs/promises').then((fs) =>
					fs.rm(dest, { force: true })
				);
				console.log(`FAILED (${err.message?.split('\n')[0] || err}) — fallback will cover`);
			}
		}

		await writeManifest(manifest);

		// Remove MP3s the manifest no longer names.
		//
		// Because two corpus entries can share one spoken line, the *first* one
		// to claim a text owns the file and any file rendered for the later key
		// becomes unreachable — the runtime looks audio up through the manifest,
		// so a file that is not in it is dead weight shipped in the build.
		// Doing this here keeps `static/audio/` honest after every regeneration,
		// which is what `tests/kids-audio-bundled.test.ts` asserts.
		const named = new Set(Object.values(manifest));
		const files = await readdir(AUDIO_DIR);
		const pruned = [];
		for (const f of files) {
			if (!f.endsWith('.mp3') || named.has(f)) continue;
			await rm(join(AUDIO_DIR, f), { force: true });
			pruned.push(f);
		}
		if (pruned.length > 0) {
			console.log(`\nPruned ${pruned.length} unreferenced file(s): ${pruned.join(', ')}`);
		}

		console.log(`\nDone: ${generated} generated, ${skipped} skipped (${corpus.length} total).`);
		console.log(`Voices: Irma (${BUBU_VOICE_ID}) + Bima (${BIMO_VOICE_ID}) → ${AUDIO_DIR}`);
	} finally {
		await srv.close();
	}
}

async function writeManifest(manifest) {
	await import('node:fs/promises').then((fs) =>
		fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8')
	);
}

/** Normalise a spoken line so text-vs-manifest matching survives casing/spacing. */
function normalise(text) {
	return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
