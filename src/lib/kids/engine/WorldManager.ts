import * as THREE from 'three';
import { AREAS, AREA_ORDER } from '../data/areas';
import type { AreaId } from '../types';
import { COLORS as COLOR_ENTRIES } from '../data/colors';

/**
 * The island: terrain, sky, dressing and the five area landmarks.
 *
 * Everything is procedural. Terrain is a low-poly grid displaced by smooth
 * sine fields rather than Perlin noise — the hills need to be *gentle and
 * predictable*, and a deterministic height function also means collision and
 * placement agree exactly with the visuals.
 */

/** World radius, beyond which the player is gently held. */
export const ISLAND_RADIUS = 34;

/**
 * Terrain height at a point.
 *
 * Exported so the character controller, the camera and prop placement all use
 * the *same* surface. Three separate height functions is how a character ends
 * up walking through a hill.
 */
export function terrainHeight(x: number, z: number): number {
	const r = Math.hypot(x, z);
	// A gentle bowl: flat in the middle where the areas sit, rising at the rim.
	const rim = Math.max(0, (r - 18) / 16) ** 2 * 3.2;
	// Rolling hills, low frequency.
	const hills =
		Math.sin(x * 0.12) * 0.55 + Math.cos(z * 0.1) * 0.5 + Math.sin((x + z) * 0.07) * 0.35;
	// Flatten near the centre so the play area reads as a clearing.
	const centre = Math.min(1, r / 12);
	return rim + hills * 0.35 * centre;
}

/** Shortest distance from (x,z) to the segment (ax,az)-(bx,bz). */
function distanceToSegment(
	x: number,
	z: number,
	ax: number,
	az: number,
	bx: number,
	bz: number
): number {
	const dx = bx - ax;
	const dz = bz - az;
	const len = dx * dx + dz * dz;
	const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
	return Math.hypot(x - (ax + dx * t), z - (az + dz * t));
}

const COLORS = {
	grass: 0x7ecb5a,
	grassLight: 0x93db6d,
	grassDark: 0x5fae42,
	trunk: 0x8b5a35,
	leafA: 0x5fbf5a,
	leafB: 0x7fd46e,
	leafC: 0x4fa84e,
	stone: 0xb8c2c9,
	fence: 0xb98a5a,
	fenceDark: 0x9a6f45,
	apple: 0xe8453c,
	appleLeaf: 0x4caf50,
	path: 0xe7d6a8
};

export interface AreaLandmark {
	area: AreaId;
	group: THREE.Group;
	/** World position of the landmark, for proximity checks. */
	position: THREE.Vector3;
	/** The banner mesh, animated for attention. */
	banner: THREE.Mesh;
}

/**
 * A small procedural texture — a 128 px canvas of soft dapples — so grass and
 * sand are not perfectly flat colours. Made in code rather than downloaded, to
 * keep the rule that the game never depends on an asset file.
 */
function noiseTexture(base: string, spot: string): THREE.CanvasTexture | null {
	if (typeof document === 'undefined') return null;
	const size = 128;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	ctx.fillStyle = base;
	ctx.fillRect(0, 0, size, size);
	ctx.fillStyle = spot;
	let seed = 20261217;
	for (let i = 0; i < 260; i++) {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		const x = (seed / 4294967296) * size;
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		const y = (seed / 4294967296) * size;
		ctx.globalAlpha = 0.3;
		ctx.beginPath();
		ctx.arc(x, y, 1 + (i % 3), 0, Math.PI * 2);
		ctx.fill();
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
	return tex;
}

/** A letter block face: dark ink on a cream plaque, drawn in code so no font file ships. */
function letterTexture(letter: string): THREE.CanvasTexture | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 200;
	canvas.height = 280;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	ctx.fillStyle = '#fffdf5';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.fillStyle = '#2f3a5c';
	ctx.font = 'bold 190px system-ui, sans-serif';
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.fillText(letter, canvas.width / 2, canvas.height / 2 + 8);
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

/** A cream page with six grey lines of "text", so the open book reads as a book. */
function pageTexture(): THREE.CanvasTexture | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	canvas.width = 170;
	canvas.height = 200;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	ctx.fillStyle = '#fffdf5';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.strokeStyle = '#9aa7c7';
	ctx.lineWidth = 8;
	ctx.lineCap = 'round';
	for (let i = 0; i < 6; i++) {
		const y = 34 + i * 26;
		ctx.beginPath();
		ctx.moveTo(22, y);
		ctx.lineTo(i === 5 ? 96 : 148, y);
		ctx.stroke();
	}
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

/**
 * A soft radial glow for the sun's halo, drawn in code so the sky needs no
 * image file. `null` outside the browser — the WorldManager is built in Node by
 * the tests, where a missing glow is simply a sky without one.
 */
function glowTexture(): THREE.CanvasTexture | null {
	if (typeof document === 'undefined') return null;
	const size = 128;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const r = size / 2;
	const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
	grad.addColorStop(0, 'rgba(255, 246, 214, 0.95)');
	grad.addColorStop(0.35, 'rgba(255, 240, 190, 0.35)');
	grad.addColorStop(1, 'rgba(255, 240, 190, 0)');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, size, size);
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}

/**
 * One shared clock for the wind. Every wind-blown material points at the SAME
 * uniform object, so `animate()` updates one number and the whole island moves.
 */
const windTime = { value: 0 };

/**
 * Bends a material's geometry in the vertex shader with the shared wind clock:
 * no bones, no per-frame matrix writing on the CPU, and it works on instanced
 * meshes (the phase comes from the instance's own position, so no two tufts
 * move together).
 *
 * - `bend` (default): a blade or a leaf, moving more the higher it sits.
 * - `flag`: a flat banner anchored at both posts, billowing out of its own
 *   plane, thickest in the middle.
 * - `sway`: a rigid piece (a flower head) carried sideways by the same wave.
 */
function windify(
	material: THREE.Material,
	strength: number,
	mode: 'bend' | 'flag' | 'sway' = 'bend'
): void {
	const halfSpan = 1.55; // the banner is 3.1 m wide, so its centre is 1.55 from a post
	const displace =
		mode === 'flag'
			? [
					`	float wSpan = 1.0 - abs(position.x) / ${halfSpan.toFixed(2)};`,
					'	transformed.z += wBend * uWindStrength * max(wSpan, 0.0);'
				]
			: mode === 'sway'
				? [
						'	transformed.x += wBend * uWindStrength;',
						'	transformed.z += wBend * uWindStrength * 0.35;'
					]
				: [
						'	transformed.x += wBend * uWindStrength * max(transformed.y, 0.0);',
						'	transformed.z += wBend * uWindStrength * 0.35 * max(transformed.y, 0.0);'
					];
	material.onBeforeCompile = (shader) => {
		shader.uniforms.uWindTime = windTime;
		shader.uniforms.uWindStrength = { value: strength };
		shader.vertexShader = shader.vertexShader
			.replace(
				'#include <common>',
				'#include <common>\nuniform float uWindTime;\nuniform float uWindStrength;'
			)
			.replace(
				'#include <begin_vertex>',
				[
					'#include <begin_vertex>',
					'#ifdef USE_INSTANCING',
					'	float wPhase = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;',
					'#else',
					'	float wPhase = 0.0;',
					'#endif',
					'	float wBend = sin(uWindTime * 1.6 + wPhase) * 0.5 + sin(uWindTime * 2.9 + wPhase * 1.7) * 0.5;',
					...displace
				].join('\n')
			);
	};
	// The default cache key is the callback source, which is identical for every
	// material here, so be explicit instead of trusting that coincidence.
	material.customProgramCacheKey = () => `wind-${mode}-${strength}`;
}

/**
 * Three draws shadows with its own depth material, which knows nothing about
 * our wind patch — so a wind-blown caster would keep a frozen shadow. Patching
 * a matching depth material and assigning it as `mesh.customDepthMaterial`
 * makes the shadow sway with the thing that casts it.
 */
function windDepth(strength: number, mode: 'bend' | 'flag' | 'sway'): THREE.MeshDepthMaterial {
	const mat = new THREE.MeshDepthMaterial();
	windify(mat, strength, mode);
	mat.customProgramCacheKey = () => `wind-depth-${mode}-${strength}`;
	return mat;
}

/** Cloud lobes: offset from each cloud's centre. The vertical squash is applied when the matrix is written. */
const CLOUD_LOBES = [
	{ x: 0, y: 0, z: 0 },
	{ x: 2.4, y: 0.5, z: 0.4 },
	{ x: -2.2, y: 0.3, z: -0.3 }
];

/** One moving piece of an area sculpture. */
type SculpturePart =
	| { kind: 'bob'; object: THREE.Object3D; baseY: number; amp: number; phase: number }
	| { kind: 'tilt'; object: THREE.Object3D; baseZ: number; amp: number; phase: number }
	| { kind: 'spin'; object: THREE.Object3D; speed: number }
	| { kind: 'pulse'; object: THREE.Object3D; base: number; amp: number; phase: number };

export class WorldManager {
	readonly group = new THREE.Group();
	/** Circle colliders the character cannot walk through. */
	readonly colliders: { x: number; z: number; radius: number }[] = [];
	/** Solid meshes the camera must not clip through. */
	readonly occluders: THREE.Object3D[] = [];
	readonly landmarks = new Map<AreaId, AreaLandmark>();
	private disposables: { dispose: () => void }[] = [];
	/** Animated floating letters above the alphabet forest. */
	private floaters: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];
	/** Decorative clouds: one instanced mesh per lobe size, rewritten each frame. */
	private orbByHex = new Map<number, { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }>();
	private litOrb: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial } | null = null;
	private clouds: THREE.InstancedMesh[] = [];
	private cloudSeeds: {
		angle: number;
		radius: number;
		height: number;
		scale: number;
		speed: number;
	}[] = [];
	private cloudDummy = new THREE.Object3D();
	/** Butterflies: one instanced mesh whose matrices are rewritten each frame. */
	private butterflies: THREE.InstancedMesh | null = null;
	private butterflySeeds: {
		x: number;
		y: number;
		z: number;
		phase: number;
		speed: number;
		sway: number;
	}[] = [];
	private butterflyDummy = new THREE.Object3D();

	private birds: THREE.InstancedMesh | null = null;
	private birdSeeds: { radius: number; angle: number; height: number; phase: number }[] = [];
	private birdDummy = new THREE.Object3D();

	/** Leaves drifting down from the canopy: one instanced mesh of small quads. */
	private leaves: THREE.InstancedMesh | null = null;
	private leafSeeds: { x: number; z: number; ground: number; phase: number; fall: number }[] = [];
	private leafDummy = new THREE.Object3D();

	/** Pale motes of pollen hanging in the sunlight: one instanced mesh. */
	private motes: THREE.InstancedMesh | null = null;
	private moteSeeds: { x: number; z: number; baseY: number; phase: number; speed: number }[] = [];
	private moteDummy = new THREE.Object3D();

	/** The small moving pieces of the six area sculptures. */
	private sculptureParts: SculpturePart[] = [];

	constructor(scene: THREE.Scene) {
		this.group.name = 'island';
		scene.add(this.group);

		this.buildSky();
		this.buildClouds();
		this.buildTerrain();
		this.buildPath();
		this.buildTrees();
		this.buildRimPines();
		this.buildFlowersAndRocks();
		this.buildGrass();
		this.buildMushrooms();
		this.buildColorOrbs();
		this.buildButterflies();
		this.buildBirds();
		this.buildFallingLeaves();
		this.buildMotes();
		this.buildLandmarks();
		this.buildBoundsFence();
	}

	private track<T extends { dispose: () => void }>(resource: T): T {
		this.disposables.push(resource);
		return resource;
	}

	private mat(hex: number, opts: { flat?: boolean; roughness?: number } = {}): THREE.MeshStandardMaterial {
		return this.track(
			new THREE.MeshStandardMaterial({
				color: new THREE.Color().setHex(hex, THREE.SRGBColorSpace),
				roughness: opts.roughness ?? 0.92,
				metalness: 0,
				flatShading: opts.flat ?? true
			})
		);
	}

	// --- sky --------------------------------------------------------------

	private buildSky(): void {
		// A large inverted sphere with a vertical gradient. Cheaper and calmer
		// than a physical sky, and it never shows a seam.
		const geo = this.track(new THREE.SphereGeometry(240, 32, 16));
		const mat = this.track(
			new THREE.ShaderMaterial({
				side: THREE.BackSide,
				depthWrite: false,
				uniforms: {
					top: { value: new THREE.Color(0x5fb4ff) },
					bottom: { value: new THREE.Color(0xd8efff) }
				},
				vertexShader: `
					varying float vH;
					void main() {
						vec4 world = modelMatrix * vec4(position, 1.0);
						vH = normalize(world.xyz).y;
						gl_Position = projectionMatrix * viewMatrix * world;
					}
				`,
				fragmentShader: `
					uniform vec3 top;
					uniform vec3 bottom;
					varying float vH;
					void main() {
						float t = clamp(vH * 1.6 + 0.25, 0.0, 1.0);
						gl_FragColor = vec4(mix(bottom, top, t), 1.0);
					}
				`
			})
		);
		const sky = new THREE.Mesh(geo, mat);
		sky.frustumCulled = false;
		this.group.add(sky);

		// Sun disc, purely decorative. `fog: false` on purpose: it sits 130 m
		// out, so the sky fog would otherwise wash it into the horizon.
		const sunGeo = this.track(new THREE.SphereGeometry(6, 16, 12));
		const sunMat = this.track(new THREE.MeshBasicMaterial({ color: 0xfff7d6, fog: false }));
		const sun = new THREE.Mesh(sunGeo, sunMat);
		sun.position.set(70, 90, -60);
		this.group.add(sun);

		// A halo around it, so the sky has one warm light source instead of a
		// white dot. A sprite always faces the camera and costs one draw call.
		const glowTex = glowTexture();
		if (glowTex) {
			const glowMat = this.track(
				new THREE.SpriteMaterial({
					map: glowTex,
					transparent: true,
					opacity: 0.5,
					depthWrite: false,
					fog: false,
					blending: THREE.AdditiveBlending
				})
			);
			const glow = new THREE.Sprite(glowMat);
			glow.position.copy(sun.position);
			glow.scale.setScalar(34);
			this.group.add(glow);
			this.track(glowTex);
		}
	}

	// --- clouds ------------------------------------------------------------

	/**
	 * A dozen soft clouds drifting on their own slow circular paths. Each is a
	 * cluster of white spheres — no textures, no geometry work per frame, and
	 * they never cast shadows (a moving shadow over the play area reads as a
	 * glitch, not weather). One instanced mesh per lobe size, so the whole sky
	 * costs three draw calls.
	 */
	private buildClouds(): void {
		const cloudMat = this.track(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				roughness: 1,
				metalness: 0,
				flatShading: false,
				transparent: true,
				opacity: 0.9
			})
		);
		// Each cloud: one wide lobe plus two smaller ones for a puffy silhouette.
		const lobeGeos = [
			this.track(new THREE.SphereGeometry(3.2, 14, 10)),
			this.track(new THREE.SphereGeometry(2.2, 12, 8)),
			this.track(new THREE.SphereGeometry(1.6, 12, 8))
		];
		const count = 12;
		let seed = 7;
		const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
		for (let i = 0; i < count; i++) {
			this.cloudSeeds.push({
				angle: rand() * Math.PI * 2,
				radius: 46 + rand() * 26,
				height: 30 + rand() * 16,
				scale: 0.8 + rand() * 0.7,
				speed: 0.006 + rand() * 0.006
			});
		}
		for (const geo of lobeGeos) {
			const mesh = new THREE.InstancedMesh(geo, cloudMat, count);
			mesh.frustumCulled = false; // they circle the whole island
			this.clouds.push(mesh);
			this.group.add(mesh);
		}
		this.updateClouds(0);
	}

	private updateClouds(time: number): void {
		const d = this.cloudDummy;
		for (let i = 0; i < this.cloudSeeds.length; i++) {
			const seed = this.cloudSeeds[i];
			const a = seed.angle + time * seed.speed;
			const cx = Math.cos(a) * seed.radius;
			const cz = Math.sin(a) * seed.radius;
			for (let l = 0; l < CLOUD_LOBES.length; l++) {
				const lobe = CLOUD_LOBES[l];
				d.position.set(cx + lobe.x * seed.scale, seed.height + lobe.y * seed.scale, cz + lobe.z * seed.scale);
				d.rotation.set(0, 0, 0);
				d.scale.set(seed.scale, seed.scale * 0.8, seed.scale);
				d.updateMatrix();
				this.clouds[l].setMatrixAt(i, d.matrix);
			}
		}
		for (const mesh of this.clouds) mesh.instanceMatrix.needsUpdate = true;
	}

	// --- terrain ----------------------------------------------------------

	private buildTerrain(): void {
		const size = 120;
		const segs = 96;
		const geo = this.track(new THREE.PlaneGeometry(size, size, segs, segs));
		geo.rotateX(-Math.PI / 2);

		const pos = geo.attributes.position as THREE.BufferAttribute;
		const colors: number[] = [];
		const cGrass = new THREE.Color().setHex(COLORS.grass, THREE.SRGBColorSpace);
		const cLight = new THREE.Color().setHex(COLORS.grassLight, THREE.SRGBColorSpace);
		const cDark = new THREE.Color().setHex(COLORS.grassDark, THREE.SRGBColorSpace);

		for (let i = 0; i < pos.count; i++) {
			const x = pos.getX(i);
			const z = pos.getZ(i);
			pos.setY(i, terrainHeight(x, z));

			// Vertex colour mottling, so a flat-shaded plane does not read as
			// one solid slab of green.
			const n = Math.sin(x * 0.7) * Math.cos(z * 0.6) * 0.5 + 0.5;
			const c = cGrass.clone().lerp(n > 0.5 ? cLight : cDark, Math.abs(n - 0.5) * 0.55);
			colors.push(c.r, c.g, c.b);
		}
		geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
		geo.computeVertexNormals();

		const mat = this.mat(0xffffff);
		mat.vertexColors = true;
		mat.flatShading = true;
		// Grass detail: a faint procedural dapple multiplied into the vertex
		// colours, so the ground is not one flat slab of green.
		const grass = noiseTexture('#ffffff', '#dfe9c9');
		if (grass) {
			grass.repeat.set(24, 24);
			mat.map = grass;
			this.track(grass);
		}

		const terrain = new THREE.Mesh(geo, mat);
		terrain.receiveShadow = true;
		terrain.name = 'terrain';
		this.group.add(terrain);
	}

	/** A sandy path linking the spawn point to each area. */
	private buildPath(): void {
		const mat = this.mat(COLORS.path, { flat: false, roughness: 0.95 });
		const sand = noiseTexture('#e7d6a8', '#cdb98a');
		if (sand) {
			mat.map = sand;
			this.track(sand);
		}
		const points: THREE.Vector3[] = [new THREE.Vector3(0, 0, 4)];
		for (const id of AREA_ORDER) {
			const a = AREAS[id];
			points.push(new THREE.Vector3(a.position.x, 0, a.position.z));
		}
		// One instanced mesh for every blob on the path: ~90 draw calls become one.
		const blobGeo = this.track(new THREE.CircleGeometry(0.62, 10));
		blobGeo.rotateX(-Math.PI / 2);
		const spots: { x: number; y: number; z: number }[] = [];
		for (const p of points.slice(1)) {
			const from = new THREE.Vector3(0, 0, 4);
			const dist = from.distanceTo(p);
			const steps = Math.ceil(dist / 1.4);
			for (let i = 0; i < steps; i++) {
				const t = i / Math.max(1, steps - 1);
				const x = THREE.MathUtils.lerp(from.x, p.x, t);
				const z = THREE.MathUtils.lerp(from.z, p.z, t);
				spots.push({ x: x + Math.sin(i * 2.1) * 0.16, y: terrainHeight(x, z) + 0.03, z });
			}
		}
		if (spots.length === 0) return;
		const blobs = new THREE.InstancedMesh(blobGeo, mat, spots.length);
		const dummy = new THREE.Object3D();
		spots.forEach((s, i) => {
			dummy.position.set(s.x, s.y, s.z);
			dummy.rotation.set(0, 0, 0);
			dummy.scale.set(1, 1, 0.8);
			dummy.updateMatrix();
			blobs.setMatrixAt(i, dummy.matrix);
		});
		blobs.instanceMatrix.needsUpdate = true;
		blobs.receiveShadow = true;
		this.group.add(blobs);
	}

	// --- trees ------------------------------------------------------------

	private buildTrees(): void {
		// A deterministic scatter: a seeded LCG, so the island looks the same
		// on every visit (and tests could reproduce it).
		let seed = 1337;
		const rand = () => {
			seed = (seed * 1664525 + 1013904223) % 4294967296;
			return seed / 4294967296;
		};

		const trunkMat = this.mat(COLORS.trunk);
		const leafMats = [this.mat(COLORS.leafA), this.mat(COLORS.leafB), this.mat(COLORS.leafC)];
		// Leaves sway; the trunk stays rigid, which is what sells it.
		for (const leafMat of leafMats) windify(leafMat, 0.02);

		// Every tree is the same four meshes at different transforms, so the
		// whole forest is drawn with four instanced meshes instead of 184
		// meshes — the single biggest draw-call saving in the island.
		const trunks: THREE.Matrix4[] = [];
		const canopy: THREE.Matrix4[][] = [[], [], []];
		const base = new THREE.Object3D();
		const part = new THREE.Object3D();
		const blobParts = [0, 1, 2].map((i) => {
			const a = (i / 3) * Math.PI * 2;
			return {
				x: Math.cos(a) * 0.42,
				y: 1.75 + (i === 0 ? 0.3 : 0),
				z: Math.sin(a) * 0.42,
				scale: 0.8 + (i === 0 ? 0.25 : 0)
			};
		});

		let placed = 0;
		let guard = 0;
		while (placed < 46 && guard < 800) {
			guard++;
			const angle = rand() * Math.PI * 2;
			const radius = 9 + rand() * 24;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;

			if (this.tooCloseToArea(x, z, 4.2)) continue;
			if (Math.hypot(x, z - 4) < 6) continue; // keep the spawn clear

			const scale = 0.8 + rand() * 0.6;
			const leaf = Math.floor(rand() * leafMats.length);
			base.position.set(x, terrainHeight(x, z), z);
			base.rotation.set(0, rand() * Math.PI * 2, 0);
			base.scale.setScalar(scale);
			base.updateMatrix();

			part.position.set(0, 0.75, 0); // trunk, local to the tree
			part.rotation.set(0, 0, 0);
			part.scale.setScalar(1);
			part.updateMatrix();
			trunks.push(new THREE.Matrix4().multiplyMatrices(base.matrix, part.matrix));

			for (const b of blobParts) {
				part.position.set(b.x, b.y, b.z);
				part.scale.setScalar(b.scale);
				part.updateMatrix();
				canopy[leaf].push(new THREE.Matrix4().multiplyMatrices(base.matrix, part.matrix));
			}

			this.colliders.push({ x, z, radius: 0.45 * scale });
			placed++;
		}

		// The rim of the island rises into a ridge, so a ring of bigger trees out
		// there turns it into a forested horizon instead of a bare green wall.
		// No colliders and no occluders: the fence at ISLAND_RADIUS already stops
		// Bubu long before she could reach them.
		for (let i = 0; i < 140; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 38 + rand() * 16;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			const scale = 1.6 + rand() * 1.4;
			const leaf = Math.floor(rand() * leafMats.length);

			base.position.set(x, terrainHeight(x, z), z);
			base.rotation.set(0, rand() * Math.PI * 2, 0);
			base.scale.setScalar(scale);
			base.updateMatrix();

			part.position.set(0, 0.75, 0);
			part.rotation.set(0, 0, 0);
			part.scale.setScalar(1);
			part.updateMatrix();
			trunks.push(new THREE.Matrix4().multiplyMatrices(base.matrix, part.matrix));

			for (const b of blobParts) {
				part.position.set(b.x, b.y, b.z);
				part.scale.setScalar(b.scale);
				part.updateMatrix();
				canopy[leaf].push(new THREE.Matrix4().multiplyMatrices(base.matrix, part.matrix));
			}
		}

		const trunkGeo = this.track(new THREE.CylinderGeometry(0.16, 0.24, 1.5, 7));
		const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
		trunks.forEach((m, i) => trunkMesh.setMatrixAt(i, m));
		trunkMesh.instanceMatrix.needsUpdate = true;
		trunkMesh.castShadow = true;
		this.group.add(trunkMesh);
		this.occluders.push(trunkMesh);

		// Two or three overlapping blobs make a rounded canopy that reads as
		// "tree" from any angle, without a texture.
		const blobGeo = this.track(new THREE.IcosahedronGeometry(0.95, 1));
		const leafDepth = this.track(windDepth(0.02, 'bend'));
		canopy.forEach((list, k) => {
			if (list.length === 0) return;
			const mesh = new THREE.InstancedMesh(blobGeo, leafMats[k], list.length);
			list.forEach((m, i) => mesh.setMatrixAt(i, m));
			mesh.instanceMatrix.needsUpdate = true;
			mesh.castShadow = true;
			mesh.customDepthMaterial = leafDepth;
			this.group.add(mesh);
			this.occluders.push(mesh);
		});
	}

	private tooCloseToArea(x: number, z: number, pad: number): boolean {
		for (const id of AREA_ORDER) {
			const a = AREAS[id];
			if (Math.hypot(x - a.position.x, z - a.position.z) < pad + 3) return true;
		}
		return false;
	}

	// --- flowers & rocks --------------------------------------------------

	/**
	 * A ring of pines on the rim beyond the fence. The horizon there is a bare
	 * green wall of terrain, and forty-eight silhouettes in the haze give it
	 * depth. They are unreachable (the fence stops Bubu at 33 m) and never in the
	 * sun's shadow box, so they cast no shadows: two instanced meshes, two draws.
	 */
	private buildRimPines(): void {
		const count = 48;
		let seed = 9001;
		const rand = () => {
			seed = (seed * 1664525 + 1013904223) % 4294967296;
			return seed / 4294967296;
		};

		const trunkGeo = this.track(new THREE.CylinderGeometry(0.16, 0.24, 1.4, 6));
		const coneGeo = this.track(new THREE.ConeGeometry(1.05, 3.0, 8));
		const trunkMat = this.mat(COLORS.trunk);
		const pineMat = this.mat(COLORS.leafC);
		windify(pineMat, 0.015); // barely: they are 40 m away, movement would jitter

		const trunks: THREE.Matrix4[] = [];
		const cones: THREE.Matrix4[] = [];
		const dummy = new THREE.Object3D();
		for (let i = 0; i < count; i++) {
			// Evenly spaced plus a little jitter, so the ring never looks a fence.
			const angle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.12;
			const radius = 36 + rand() * 14;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			const y = terrainHeight(x, z);
			const scale = 0.9 + rand() * 0.7;

			dummy.position.set(x, y + 0.7 * scale, z);
			dummy.rotation.set(0, rand() * Math.PI * 2, 0);
			dummy.scale.setScalar(scale);
			dummy.updateMatrix();
			trunks.push(dummy.matrix.clone());

			dummy.position.set(x, y + 2.9 * scale, z);
			dummy.updateMatrix();
			cones.push(dummy.matrix.clone());
		}

		const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, trunks.length);
		const coneMesh = new THREE.InstancedMesh(coneGeo, pineMat, cones.length);
		trunkMesh.name = 'rim-pine-trunk';
		coneMesh.name = 'rim-pine-cone';
		trunks.forEach((m, i) => trunkMesh.setMatrixAt(i, m));
		cones.forEach((m, i) => coneMesh.setMatrixAt(i, m));
		trunkMesh.instanceMatrix.needsUpdate = true;
		coneMesh.instanceMatrix.needsUpdate = true;
		trunkMesh.frustumCulled = false;
		coneMesh.frustumCulled = false;
		this.group.add(trunkMesh, coneMesh);
	}

	private buildFlowersAndRocks(): void {
		let seed = 99;
		const rand = () => {
			seed = (seed * 1103515245 + 12345) % 2147483648;
			return seed / 2147483648;
		};

		const petalColors = [0xff7fa8, 0xffd93d, 0xffffff, 0xb07cff, 0xff9f43];
		const stemMat = this.mat(0x4c9a3f);
		const stemGeo = this.track(new THREE.CylinderGeometry(0.02, 0.025, 0.3, 5));
		const petalGeo = this.track(new THREE.SphereGeometry(0.075, 8, 6));
		const heartGeo = this.track(new THREE.SphereGeometry(0.05, 8, 6));
		const heartMat = this.mat(0xffd93d);
		const petalMats = petalColors.map((c) => this.mat(c, { flat: false }));

		// Flowers ride the same wind wave. A 0.3 m stem bends 0.15 * 0.3 m at its
		// top, and the rigid head is carried by that same 4.5 cm so it stays
		// attached. The phase comes from the instance position, so stem and head
		// (same x/z, different y) move in step.
		windify(stemMat, 0.3);
		windify(heartMat, 0.045, 'sway');
		for (const petalMat of petalMats) windify(petalMat, 0.045, 'sway');

		// Instanced per colour: 5 draw calls for ~200 flowers rather than 1200.
		const counts = petalColors.map(() => 0);
		const total = 200;
		const placements: { x: number; y: number; z: number; color: number; rot: number }[] = [];
		for (let i = 0; i < total; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 4 + rand() * 27;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			const colorIdx = Math.floor(rand() * petalColors.length);
			counts[colorIdx]++;
			placements.push({ x, y: terrainHeight(x, z), z, color: colorIdx, rot: rand() * Math.PI });
		}

		const dummy = new THREE.Object3D();
		for (let c = 0; c < petalColors.length; c++) {
			const inst = new THREE.InstancedMesh(petalGeo, petalMats[c], Math.max(1, counts[c]));
			inst.castShadow = false;
			let k = 0;
			for (const p of placements) {
				if (p.color !== c) continue;
				dummy.position.set(p.x, p.y + 0.32, p.z);
				dummy.rotation.set(0, p.rot, 0);
				dummy.scale.setScalar(1);
				dummy.updateMatrix();
				inst.setMatrixAt(k++, dummy.matrix);
			}
			inst.count = k;
			inst.instanceMatrix.needsUpdate = true;
			this.group.add(inst);
			this.disposables.push(inst);
		}

		// Stems: one instanced mesh for all of them.
		const stems = new THREE.InstancedMesh(stemGeo, stemMat, placements.length);
		placements.forEach((p, i) => {
			dummy.position.set(p.x, p.y + 0.15, p.z);
			dummy.rotation.set(0, 0, 0);
			dummy.scale.setScalar(1);
			dummy.updateMatrix();
			stems.setMatrixAt(i, dummy.matrix);
		});
		stems.instanceMatrix.needsUpdate = true;
		this.group.add(stems);
		this.disposables.push(stems);

		// Yellow flower hearts.
		const hearts = new THREE.InstancedMesh(heartGeo, heartMat, placements.length);
		placements.forEach((p, i) => {
			dummy.position.set(p.x, p.y + 0.35, p.z);
			dummy.rotation.set(0, 0, 0);
			dummy.scale.setScalar(1);
			dummy.updateMatrix();
			hearts.setMatrixAt(i, dummy.matrix);
		});
		hearts.instanceMatrix.needsUpdate = true;
		this.group.add(hearts);
		this.disposables.push(hearts);

		// A few rounded rocks, one instanced mesh for all of them.
		const rockGeo = this.track(new THREE.DodecahedronGeometry(0.55, 0));
		const rockMat = this.mat(COLORS.stone);
		const rocks: THREE.Matrix4[] = [];
		for (let i = 0; i < 12; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 12 + rand() * 18;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			if (this.tooCloseToArea(x, z, 3)) continue;
			dummy.position.set(x, terrainHeight(x, z) + 0.18, z);
			dummy.scale.set(1 + rand() * 0.6, 0.7 + rand() * 0.4, 1 + rand() * 0.6);
			dummy.rotation.set(rand(), rand() * Math.PI, rand());
			dummy.updateMatrix();
			rocks.push(dummy.matrix.clone());
			this.colliders.push({ x, z, radius: 0.6 });
		}
		if (rocks.length > 0) {
			const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rocks.length);
			rocks.forEach((m, i) => rockMesh.setMatrixAt(i, m));
			rockMesh.instanceMatrix.needsUpdate = true;
			rockMesh.castShadow = true;
			rockMesh.receiveShadow = true;
			this.group.add(rockMesh);
		}
	}

	// --- landmarks --------------------------------------------------------

	/**
	 * Tufts of grass, so the ground reads as a meadow rather than a painted
	 * plane. One instanced mesh of two crossed blades; no per-frame work, no
	 * texture, and one draw call for the whole island. Tufts are kept off the
	 * sand path and away from the landmarks, where they would poke through.
	 */
	private buildGrass(): void {
		const count = 520;
		const geo = this.track(new THREE.BufferGeometry());
		// Two crossed blades, so the tuft has some body from every angle.
		geo.setAttribute(
			'position',
			new THREE.Float32BufferAttribute(
				[
					-0.035, 0, 0, 0.035, 0, 0, 0, 0.26, 0, 0, 0, -0.035, 0, 0, 0.035, 0, 0.26, 0
				],
				3
			)
		);
		geo.computeVertexNormals();
		const mat = this.track(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				roughness: 0.95,
				metalness: 0,
				side: THREE.DoubleSide,
				flatShading: true
			})
		);
		windify(mat, 0.25); // blades are 0.26 m tall, so the tip drifts ~6 cm

		let seed = 777;
		const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
		const spots: { x: number; z: number; y: number; yaw: number; scale: number; tint: number }[] = [];
		for (let i = 0; i < count * 2 && spots.length < count; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 5 + rand() * 25;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			if (this.tooCloseToArea(x, z, 2.2)) continue;
			if (this.distanceToPath(x, z) < 1.4) continue;
			spots.push({
				x,
				z,
				y: terrainHeight(x, z),
				yaw: rand() * Math.PI,
				scale: 0.7 + rand() * 0.9,
				tint: rand()
			});
		}
		if (spots.length === 0) return;

		const grass = new THREE.InstancedMesh(geo, mat, spots.length);
		grass.frustumCulled = false; // instances cover the whole island
		const dummy = new THREE.Object3D();
		const light = new THREE.Color().setHex(COLORS.grassLight, THREE.SRGBColorSpace);
		const dark = new THREE.Color().setHex(COLORS.grassDark, THREE.SRGBColorSpace);
		const color = new THREE.Color();
		for (let i = 0; i < spots.length; i++) {
			const s = spots[i];
			dummy.position.set(s.x, s.y, s.z);
			dummy.rotation.set(0, s.yaw, 0);
			dummy.scale.setScalar(s.scale);
			dummy.updateMatrix();
			grass.setMatrixAt(i, dummy.matrix);
			grass.setColorAt(i, color.copy(light).lerp(dark, s.tint));
		}
		grass.instanceMatrix.needsUpdate = true;
		if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
		this.group.add(grass);
	}

	/**
	 * Distance from a point to the sand path, which runs from the spawn to each
	 * area in turn. Used to keep grass out of the sand.
	 */
	private distanceToPath(x: number, z: number): number {
		let best = Infinity;
		let px = 0;
		let pz = 4;
		for (const id of AREA_ORDER) {
			const a = AREAS[id].position;
			best = Math.min(best, distanceToSegment(x, z, px, pz, a.x, a.z));
			px = a.x;
			pz = a.z;
		}
		return best;
	}

	/**
	 * Mushrooms tucked under the trees: the kind of small thing a child points
	 * at. Two instanced meshes (caps and stems), so the whole colony is two draw
	 * calls, and the cap colours vary per instance instead of per material.
	 */
	/**
	 * Six glossy marbles in the colours the Kebun Warna missions teach, set in a
	 * ring around its stage. Decorative: they give the area a palette a child can
	 * walk up to, and each gets a collider so Bubu does not walk through it.
	 */
	private buildColorOrbs(): void {
		const center = AREAS.colors.position;
		const geo = this.track(new THREE.SphereGeometry(0.42, 20, 16));
		const radius = 4.6;
		COLOR_ENTRIES.forEach((entry, i) => {
			const angle = (i / COLOR_ENTRIES.length) * Math.PI * 2 + 0.35;
			const x = center.x + Math.cos(angle) * radius;
			const z = center.z + Math.sin(angle) * radius;
			const mat = this.track(
				new THREE.MeshStandardMaterial({
					color: new THREE.Color().setHex(entry.hex, THREE.SRGBColorSpace),
					emissive: new THREE.Color().setHex(entry.hex, THREE.SRGBColorSpace),
					emissiveIntensity: 0,
					roughness: 0.35,
					metalness: 0.05
				})
			);
			const orb = new THREE.Mesh(geo, mat);
			orb.position.set(x, terrainHeight(x, z) + 0.42, z);
			orb.castShadow = true;
			orb.receiveShadow = true;
			orb.userData.colorOrb = entry.id;
			this.group.add(orb);
			this.orbByHex.set(entry.hex, { mesh: orb, mat });
			this.colliders.push({ x, z, radius: 0.55 });
		});
	}

	private buildMushrooms(): void {
		const count = 26;
		const capGeo = this.track(new THREE.SphereGeometry(0.16, 12, 8));
		const stemGeo = this.track(new THREE.SphereGeometry(0.045, 8, 6));
		const capMat = this.track(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				roughness: 0.85,
				metalness: 0,
				flatShading: true
			})
		);
		const stemMat = this.track(
			new THREE.MeshStandardMaterial({
				color: 0xf4e7d3,
				roughness: 0.9,
				metalness: 0,
				flatShading: true
			})
		);

		let seed = 3131;
		const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
		const spots: { x: number; z: number; y: number; scale: number; tint: number }[] = [];
		for (let i = 0; i < count * 3 && spots.length < count; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 8 + rand() * 22;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			if (this.tooCloseToArea(x, z, 2)) continue;
			if (this.distanceToPath(x, z) < 1.2) continue;
			spots.push({ x, z, y: terrainHeight(x, z), scale: 0.7 + rand() * 0.6, tint: rand() });
		}
		if (spots.length === 0) return;

		const caps = new THREE.InstancedMesh(capGeo, capMat, spots.length);
		const stems = new THREE.InstancedMesh(stemGeo, stemMat, spots.length);
		caps.castShadow = true;
		// Instances are spread over the island, so culling the whole mesh is wrong.
		caps.frustumCulled = false;
		stems.frustumCulled = false;

		const dummy = new THREE.Object3D();
		const palette = [0xd9544e, 0xc9483f, 0xd9a24a].map((c) =>
			new THREE.Color().setHex(c, THREE.SRGBColorSpace)
		);
		const color = new THREE.Color();

		spots.forEach((s, i) => {
			dummy.position.set(s.x, s.y + 0.085 * s.scale, s.z);
			dummy.rotation.set(0, s.tint * Math.PI * 2, 0);
			dummy.scale.set(s.scale, s.scale * 1.9, s.scale);
			dummy.updateMatrix();
			stems.setMatrixAt(i, dummy.matrix);

			dummy.position.set(s.x, s.y + 0.21 * s.scale, s.z);
			dummy.scale.set(s.scale, s.scale * 0.55, s.scale);
			dummy.updateMatrix();
			caps.setMatrixAt(i, dummy.matrix);
			caps.setColorAt(i, color.copy(palette[i % palette.length]));
		});

		stems.instanceMatrix.needsUpdate = true;
		caps.instanceMatrix.needsUpdate = true;
		if (caps.instanceColor) caps.instanceColor.needsUpdate = true;
		this.group.add(stems);
		this.group.add(caps);
	}

	/**
	 * Sun motes: pale specks of pollen drifting over the meadow. The cheapest
	 * kind of magic — one instanced mesh, unlit, no shadows — and something for
	 * the eye to follow while the child stands still.
	 */
	private buildMotes(): void {
		const count = 18;
		const geo = this.track(new THREE.SphereGeometry(0.035, 6, 4));
		const mat = this.track(
			new THREE.MeshBasicMaterial({
				color: 0xfffbe6,
				transparent: true,
				opacity: 0.55,
				depthWrite: false
			})
		);
		let seed = 6161;
		const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
		for (let i = 0; i < count; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 5 + rand() * 20;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			this.moteSeeds.push({
				x,
				z,
				baseY: terrainHeight(x, z) + 0.6 + rand() * 1.1,
				phase: rand() * Math.PI * 2,
				speed: 0.15 + rand() * 0.25
			});
		}
		const motes = new THREE.InstancedMesh(geo, mat, count);
		motes.frustumCulled = false; // they drift across the whole island
		this.motes = motes;
		this.group.add(motes);
		this.updateMotes(0);
	}

	private updateMotes(time: number): void {
		const mesh = this.motes;
		if (!mesh) return;
		const d = this.moteDummy;
		for (let i = 0; i < this.moteSeeds.length; i++) {
			const s = this.moteSeeds[i];
			d.position.set(
				s.x + Math.sin(time * s.speed + s.phase) * 1.4,
				s.baseY + Math.sin(time * 0.5 + s.phase) * 0.35,
				s.z + Math.cos(time * s.speed * 0.8 + s.phase) * 1.4
			);
			// Fading in and out by scale: the material is shared by every mote.
			d.scale.setScalar(0.45 + Math.abs(Math.sin(time * 0.9 + s.phase)) * 0.75);
			d.updateMatrix();
			mesh.setMatrixAt(i, d.matrix);
		}
		mesh.instanceMatrix.needsUpdate = true;
	}

	/**
	 * A few butterflies wandering over the meadow: the cheapest way to make the
	 * island feel inhabited. Two triangles in one instanced mesh, so the whole
	 * flock is a single draw call, and the wing beat is the instance squashed on
	 * its wing axis — which reads as flapping from any angle without a shader.
	 */
	private buildButterflies(): void {
		const count = 24;
		const geo = this.track(new THREE.BufferGeometry());
		// A body at the origin with a wing either side, so both wings stay
		// visible as the butterfly turns.
		geo.setAttribute(
			'position',
			new THREE.Float32BufferAttribute(
				[
					-0.12, 0, 0.07, 0, 0, 0.015, -0.12, 0, -0.07, 0.12, 0, 0.07, 0, 0, 0.015, 0.12, 0,
					-0.07
				],
				3
			)
		);
		geo.computeVertexNormals();
		const mat = this.track(
			new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
		);

		let seed = 4242;
		const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
		const palette = [0xffd93d, 0xff7fa8, 0xb07cff, 0xffffff, 0xff9f43];
		for (let i = 0; i < count; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 8 + rand() * 20;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			this.butterflySeeds.push({
				x,
				y: terrainHeight(x, z) + 1.1 + rand() * 1.2,
				z,
				phase: rand() * Math.PI * 2,
				speed: 0.6 + rand() * 0.7,
				sway: 1.2 + rand() * 1.4
			});
		}

		const butterflies = new THREE.InstancedMesh(geo, mat, count);
		butterflies.frustumCulled = false; // instances spread over the island
		const color = new THREE.Color();
		for (let i = 0; i < count; i++) {
			color.setHex(palette[i % palette.length], THREE.SRGBColorSpace);
			butterflies.setColorAt(i, color);
		}
		if (butterflies.instanceColor) butterflies.instanceColor.needsUpdate = true;
		this.butterflies = butterflies;
		this.group.add(butterflies);
		this.updateButterflies(0);
	}

	private updateButterflies(time: number): void {
		const mesh = this.butterflies;
		if (!mesh) return;
		const d = this.butterflyDummy;
		for (let i = 0; i < this.butterflySeeds.length; i++) {
			const s = this.butterflySeeds[i];
			const t = time * s.speed + s.phase;
			d.position.set(
				s.x + Math.sin(t) * s.sway,
				s.y + Math.sin(t * 1.7) * 0.3,
				s.z + Math.cos(t * 0.8) * s.sway
			);
			// Turn along the flight path, then squash the wings on their axis.
			d.rotation.set(0, Math.atan2(Math.cos(t), -Math.sin(t * 0.8) * 0.8), 0);
			d.scale.set(0.35 + Math.abs(Math.cos(time * 9 + s.phase)) * 0.85, 1, 1);
			d.updateMatrix();
			mesh.setMatrixAt(i, d.matrix);
		}
		mesh.instanceMatrix.needsUpdate = true;
	}

	/**
	 * Birds, so the sky over the island is not empty. The wing beat is the same
	 * trick as the butterflies — the instance squashed on its wing axis — and
	 * the whole flock is one draw call, high enough that the child only ever
	 * sees silhouettes.
	 */
	private buildBirds(): void {
		const count = 9;
		const geo = this.track(new THREE.BufferGeometry());
		// A gull silhouette: a small tail notch in the middle, a wing either side.
		geo.setAttribute(
			'position',
			new THREE.Float32BufferAttribute(
				[
					-0.7, 0, 0.22, 0, 0, 0.03, -0.7, 0, -0.22, 0.7, 0, 0.22, 0, 0, 0.03, 0.7, 0, -0.22
				],
				3
			)
		);
		geo.computeVertexNormals();
		const mat = this.track(
			new THREE.MeshBasicMaterial({ color: 0xf4f8ff, side: THREE.DoubleSide })
		);

		let seed = 8181;
		const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
		for (let i = 0; i < count; i++) {
			this.birdSeeds.push({
				radius: 38 + (i % 3) * 4 + rand() * 2,
				angle: (i / count) * Math.PI * 2 + rand() * 0.3,
				height: 19 + (i % 4) * 2.5,
				phase: rand() * Math.PI * 2
			});
		}

		const birds = new THREE.InstancedMesh(geo, mat, count);
		birds.frustumCulled = false; // they circle the whole island
		this.birds = birds;
		this.group.add(birds);
		this.updateBirds(0);
	}

	private updateBirds(time: number): void {
		const mesh = this.birds;
		if (!mesh) return;
		const d = this.birdDummy;
		// Every bird shares one orbit speed, so the flock holds together instead
		// of scattering into randomly drifting dots.
		for (let i = 0; i < this.birdSeeds.length; i++) {
			const s = this.birdSeeds[i];
			const a = s.angle + time * 0.05;
			d.position.set(
				Math.cos(a) * s.radius,
				s.height + Math.sin(time * 0.9 + s.phase) * 0.4,
				Math.sin(a) * s.radius
			);
			// Face along the circle, with a slight bank into the turn.
			d.rotation.set(0, -a, 0.18);
			d.scale.set(0.45 + Math.abs(Math.cos(time * 7 + s.phase)) * 0.55, 1, 1);
			d.updateMatrix();
			mesh.setMatrixAt(i, d.matrix);
		}
		mesh.instanceMatrix.needsUpdate = true;
	}

	private buildFallingLeaves(): void {
		const count = 30;
		const geo = this.track(new THREE.PlaneGeometry(0.13, 0.08));
		const mat = this.track(
			new THREE.MeshStandardMaterial({
				color: 0xffffff,
				roughness: 0.9,
				metalness: 0,
				side: THREE.DoubleSide,
				flatShading: true
			})
		);
		const palette = [0x8fd06a, 0x7ecb5a, 0xe8c14a, 0x6fb84c].map((c) =>
			new THREE.Color().setHex(c, THREE.SRGBColorSpace)
		);
		let seed = 5151;
		const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
		for (let i = 0; i < count; i++) {
			const angle = rand() * Math.PI * 2;
			const radius = 6 + rand() * 24;
			const x = Math.cos(angle) * radius;
			const z = Math.sin(angle) * radius;
			this.leafSeeds.push({
				x,
				z,
				ground: terrainHeight(x, z),
				phase: rand() * 8,
				fall: 7 + rand() * 5
			});
		}
		const leaves = new THREE.InstancedMesh(geo, mat, count);
		leaves.frustumCulled = false; // they drift across the whole island
		for (let i = 0; i < count; i++) {
			leaves.setColorAt(i, palette[i % palette.length]);
		}
		if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
		this.leaves = leaves;
		this.group.add(leaves);
		this.updateLeaves(0);
	}

	private updateLeaves(time: number): void {
		const mesh = this.leaves;
		if (!mesh) return;
		const d = this.leafDummy;
		for (let i = 0; i < this.leafSeeds.length; i++) {
			const s = this.leafSeeds[i];
			// Each leaf loops from the canopy down to the grass and starts over.
			const t = ((time + s.phase) % s.fall) / s.fall;
			d.position.set(
				s.x + Math.sin(time * 0.7 + s.phase) * 0.55,
				s.ground + 0.1 + (1 - t) * 4.2,
				s.z + Math.cos(time * 0.6 + s.phase) * 0.55
			);
			d.rotation.set(time * 1.4 + s.phase, time * 0.9 + s.phase, time * 1.1);
			d.scale.setScalar(1);
			d.updateMatrix();
			mesh.setMatrixAt(i, d.matrix);
		}
		mesh.instanceMatrix.needsUpdate = true;
	}

	/**
	 * Light up the marble of a colour, or none. A colour mission paints its
	 * question as a flat swatch in the panel; this is the same answer in the
	 * world the child is standing in, so the question points at something real.
	 */
	highlightOrbHex(hex: number | null): void {
		if (this.litOrb) {
			this.litOrb.mat.emissiveIntensity = 0;
			this.litOrb.mesh.scale.setScalar(1);
			this.litOrb = null;
		}
		if (hex === null) return;
		this.litOrb = this.orbByHex.get(hex) ?? null;
	}

	private buildLandmarks(): void {
		const bannerDepth = this.track(windDepth(0.16, 'flag'));
		for (const id of AREA_ORDER) {
			const def = AREAS[id];
			const group = new THREE.Group();
			const y = terrainHeight(def.position.x, def.position.z);
			group.position.set(def.position.x, y, def.position.z);

			// A tinted ground patch hugging the terrain, so the six areas read
			// as six different places before the child can read the banner.
			group.add(this.makeAreaDisc(def.position.x, def.position.z, def.color));

			// A round stage, so each area reads as a distinct place.
			const stageGeo = this.track(new THREE.CylinderGeometry(3.0, 3.2, 0.3, 24));
			const stageMat = this.mat(id === 'counting' ? 0xd8a05a : 0xcbb89a, { flat: false });
			const stage = new THREE.Mesh(stageGeo, stageMat);
			stage.position.y = 0.15;
			stage.receiveShadow = true;
			group.add(stage);

			// Two posts and a banner in the area's colour.
			const postGeo = this.track(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 7));
			const postMat = this.mat(COLORS.fenceDark);
			for (const x of [-1.5, 1.5]) {
				const post = new THREE.Mesh(postGeo, postMat);
				post.position.set(x, 1.3, 0);
				post.castShadow = true;
				group.add(post);
			}

			// The banner is a segmented plane rather than a box, so the wind can
			// billow it out of its own plane between the two posts.
			const bannerGeo = this.track(new THREE.PlaneGeometry(3.1, 0.9, 12, 1));
			const bannerMat = this.mat(def.color, { flat: false });
			bannerMat.side = THREE.DoubleSide;
			windify(bannerMat, 0.16, 'flag');
			const banner = new THREE.Mesh(bannerGeo, bannerMat);
			banner.position.set(0, 2.35, 0);
			banner.castShadow = true;
			banner.customDepthMaterial = bannerDepth;
			group.add(banner);

			// A halo behind the banner in the area's own colour. A child who
			// cannot read yet still spots "the pink place" from across the
			// island, and the slow pulse keeps the skyline alive.
			const haloGeo = this.track(new THREE.RingGeometry(1.15, 1.5, 32));
			const haloMat = this.track(
				new THREE.MeshBasicMaterial({
					color: new THREE.Color().setHex(def.color, THREE.SRGBColorSpace),
					transparent: true,
					opacity: 0.3,
					depthWrite: false,
					side: THREE.DoubleSide
				})
			);
			const halo = new THREE.Mesh(haloGeo, haloMat);
			halo.position.set(0, 2.35, -0.07);
			group.add(halo);
			this.sculptureParts.push({ kind: 'pulse', object: halo, base: 1, amp: 0.06, phase: 0 });

			// Each area also gets a themed sculpture, so the five places look
			// like five places rather than five identical signposts.
			group.add(this.makeAreaSculpture(id));

			this.group.add(group);
			// The stage is walkable; the posts are not.
			this.colliders.push({ x: def.position.x - 1.5, z: def.position.z, radius: 0.2 });
			this.colliders.push({ x: def.position.x + 1.5, z: def.position.z, radius: 0.2 });

			this.landmarks.set(id, {
				area: id,
				group,
				position: new THREE.Vector3(def.position.x, y, def.position.z),
				banner
			});
		}
	}

	/**
	 * A soft disc of the area's own colour, laid on the ground. The terrain
	 * under a 6.5 m disc is not flat, so every vertex is pushed to the terrain
	 * height it sits on — a flat disc would sink into the hills.
	 */
	private makeAreaDisc(cx: number, cz: number, color: number): THREE.Mesh {
		const geo = this.track(new THREE.CircleGeometry(6.5, 28));
		geo.rotateX(-Math.PI / 2);
		const pos = geo.attributes.position as THREE.BufferAttribute;
		const base = terrainHeight(cx, cz);
		for (let i = 0; i < pos.count; i++) {
			pos.setY(i, terrainHeight(cx + pos.getX(i), cz + pos.getZ(i)) - base + 0.06);
		}
		geo.computeVertexNormals();

		const mat = this.track(
			new THREE.MeshStandardMaterial({
				color: new THREE.Color().setHex(color, THREE.SRGBColorSpace),
				roughness: 0.9,
				metalness: 0,
				transparent: true,
				opacity: 0.35,
				depthWrite: false
			})
		);
		const disc = new THREE.Mesh(geo, mat);
		disc.receiveShadow = true;
		return disc;
	}

	private makeAreaSculpture(id: AreaId): THREE.Object3D {
		const g = new THREE.Group();
		g.position.set(0, 1.2, -1.6);

		if (id === 'counting') {
			// A giant apple on a plinth.
			const appleGeo = this.track(new THREE.SphereGeometry(0.8, 20, 16));
			const apple = new THREE.Mesh(appleGeo, this.mat(COLORS.apple, { flat: false }));
			apple.scale.set(1, 0.92, 1);
			apple.castShadow = true;
			g.add(apple);
			const stemGeo = this.track(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 6));
			const stem = new THREE.Mesh(stemGeo, this.mat(COLORS.trunk));
			stem.position.y = 0.85;
			g.add(stem);
			const leafGeo = this.track(new THREE.SphereGeometry(0.2, 10, 8));
			const leaf = new THREE.Mesh(leafGeo, this.mat(COLORS.appleLeaf));
			leaf.position.set(0.18, 0.92, 0);
			leaf.scale.set(1, 0.4, 0.6);
			g.add(leaf);
			// The giant apple floats a hand's width above the stage.
			this.sculptureParts.push({ kind: 'bob', object: g, baseY: g.position.y, amp: 0.09, phase: 0 });
		} else if (id === 'alphabet') {
			// Floating letters that bob above the stage.
			const letters = ['A', 'B', 'C'];
			const mat = this.mat(AREAS.alphabet.color, { flat: false });
			letters.forEach((letter, i) => {
				const geo = this.track(new THREE.BoxGeometry(0.5, 0.7, 0.12));
				// A plaque with the letter on it, so the area reads as letters even
				// before a child can name them. Without a DOM (Node tests) the plain
				// colour block is kept.
				const tex = letterTexture(letter);
				if (tex) this.track(tex);
				const mesh = new THREE.Mesh(
					geo,
					tex
						? this.track(
								new THREE.MeshStandardMaterial({
									map: tex,
									roughness: 0.85,
									metalness: 0
								})
							)
						: mat
				);
				mesh.position.set((i - 1) * 0.9, i * 0.35, i * 0.2);
				mesh.castShadow = true;
				g.add(mesh);
				this.floaters.push({ mesh, baseY: mesh.position.y, phase: i * 1.3 });
			});
		} else if (id === 'reading') {
			// An open book: purple cover, cream pages with lines of text on top.
			const coverMat = this.mat(0xb98cff, { flat: false });
			const pageTex = pageTexture();
			if (pageTex) this.track(pageTex);
			const paperMat = pageTex
				? this.track(new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.86, metalness: 0 }))
				: coverMat;
			// BoxGeometry face order: +x, -x, +y, -y, +z, -z — text only on the top.
			const pageMats = [coverMat, coverMat, paperMat, coverMat, coverMat, coverMat];
			for (const side of [-1, 1]) {
				const pageGeo = this.track(new THREE.BoxGeometry(0.85, 0.06, 1.0));
				const page = new THREE.Mesh(pageGeo, pageMats);
				page.position.set(side * 0.44, 0, 0);
				page.rotation.z = side * 0.14;
				page.castShadow = true;
				g.add(page);
			}
			// The open book rocks gently, like a page being turned.
			this.sculptureParts.push({ kind: 'tilt', object: g, baseZ: 0, amp: 0.07, phase: 0.4 });
		} else if (id === 'colors') {
			// A stack of coloured blocks.
			const palette = [0xe8453c, 0xf7c948, 0x3d8bff, 0x47b85c];
			palette.forEach((hex, i) => {
				const geo = this.track(new THREE.BoxGeometry(0.6, 0.6, 0.6));
				const block = new THREE.Mesh(geo, this.mat(hex, { flat: false }));
				block.position.set((i % 2) * 0.5 - 0.25, i * 0.32, 0);
				block.castShadow = true;
				g.add(block);
				// Each block turns on its own axis, like a toy being spun.
				this.sculptureParts.push({ kind: 'spin', object: block, speed: 0.25 + i * 0.08 });
			});
		} else if (id === 'music') {
			// A xylophone: four bars rising in pitch. The sculpture doubles as a
			// picture of what the area teaches — low on the left, high on the
			// right — so a child who cannot read the banner still sees the idea.
			const barColors = [0xff9a3d, 0xffd34d, 0x4fc26b, 0x4aa8ff];
			barColors.forEach((hex, i) => {
				const geo = this.track(new THREE.BoxGeometry(1.5, 0.12, 0.34));
				const bar = new THREE.Mesh(geo, this.mat(hex, { flat: false }));
				bar.position.set(0, i * 0.17, (i - 1.5) * 0.34);
				bar.castShadow = true;
				g.add(bar);
				// The bars bob in sequence, as if a tune were running up them.
				this.sculptureParts.push({
					kind: 'bob',
					object: bar,
					baseY: i * 0.17,
					amp: 0.05,
					phase: i * 0.7
				});
			});
			// The two rails the bars rest on, so it reads as an instrument.
			const railMat = this.mat(COLORS.fenceDark);
			for (const side of [-1, 1]) {
				const railGeo = this.track(new THREE.BoxGeometry(0.1, 0.1, 1.6));
				const rail = new THREE.Mesh(railGeo, railMat);
				rail.position.set(side * 0.72, -0.12, 0);
				rail.castShadow = true;
				g.add(rail);
			}
		} else {
			// Animal forest: a big friendly elephant silhouette in blocks.
			const bodyMat = this.mat(0x4ed18a, { flat: false });
			const bodyGeo = this.track(new THREE.SphereGeometry(0.75, 18, 14));
			const body = new THREE.Mesh(bodyGeo, bodyMat);
			body.scale.set(1.2, 0.95, 0.9);
			body.castShadow = true;
			g.add(body);
			const earGeo = this.track(new THREE.SphereGeometry(0.42, 14, 10));
			for (const side of [-1, 1]) {
				const ear = new THREE.Mesh(earGeo, bodyMat);
				ear.position.set(side * 0.72, 0.12, 0.1);
				ear.scale.set(0.35, 1, 0.9);
				ear.castShadow = true;
				g.add(ear);
				// Ears flap a little, out of phase so they do not move as one.
				this.sculptureParts.push({ kind: 'tilt', object: ear, baseZ: 0, amp: 0.18, phase: side > 0 ? 0 : 1.6 });
			}
			// A face: without eyes and a trunk the silhouette is just a green blob.
			const eyeGeo = this.track(new THREE.SphereGeometry(0.09, 10, 8));
			const eyeMat = this.mat(0x2b2230, { flat: false });
			for (const side of [-1, 1]) {
				const eye = new THREE.Mesh(eyeGeo, eyeMat);
				eye.position.set(side * 0.28, 0.3, 0.61);
				g.add(eye);
			}
			const trunkGeo = this.track(new THREE.CylinderGeometry(0.06, 0.14, 0.55, 8));
			const trunk = new THREE.Mesh(trunkGeo, this.mat(0x3fae72, { flat: false }));
			trunk.position.set(0, -0.16, 0.6);
			trunk.rotation.x = 2.2; // hangs down and forward from the face
			trunk.castShadow = true;
			g.add(trunk);
		}
		return g;
	}

	/** A low fence around the lip of the island, so nobody walks off the map. */
	private buildBoundsFence(): void {
		const postGeo = this.track(new THREE.BoxGeometry(0.16, 0.9, 0.16));
		const postMat = this.mat(COLORS.fence);
		const railGeo = this.track(new THREE.BoxGeometry(1.0, 0.1, 0.08));
		const railMat = this.mat(COLORS.fenceDark);

		const segments = 64;
		const radius = ISLAND_RADIUS - 1;
		const posts: THREE.Matrix4[] = [];
		const rails: THREE.Matrix4[] = [];
		const dummy = new THREE.Object3D();
		for (let i = 0; i < segments; i++) {
			const a = (i / segments) * Math.PI * 2;
			const x = Math.cos(a) * radius;
			const z = Math.sin(a) * radius;
			const y = terrainHeight(x, z);
			dummy.position.set(x, y + 0.45, z);
			dummy.rotation.set(0, -a, 0);
			dummy.scale.setScalar(1);
			dummy.updateMatrix();
			posts.push(dummy.matrix.clone());

			if (i % 2 === 0) {
				const a2 = ((i + 2) / segments) * Math.PI * 2;
				const x2 = Math.cos(a2) * radius;
				const z2 = Math.sin(a2) * radius;
				dummy.position.set(
					(x + x2) / 2,
					(y + terrainHeight(x2, z2)) / 2 + 0.55,
					(z + z2) / 2
				);
				dummy.rotation.set(0, -a + Math.PI / 2, 0);
				dummy.scale.set(1.6, 1, 1);
				dummy.updateMatrix();
				rails.push(dummy.matrix.clone());
			}
		}

		// 96 fence meshes become two instanced ones.
		const postMesh = new THREE.InstancedMesh(postGeo, postMat, posts.length);
		posts.forEach((m, i) => postMesh.setMatrixAt(i, m));
		postMesh.instanceMatrix.needsUpdate = true;
		postMesh.castShadow = true;
		this.group.add(postMesh);

		const railMesh = new THREE.InstancedMesh(railGeo, railMat, rails.length);
		rails.forEach((m, i) => railMesh.setMatrixAt(i, m));
		railMesh.instanceMatrix.needsUpdate = true;
		this.group.add(railMesh);
	}

	// --- per-frame --------------------------------------------------------

	animate(time: number): void {
		windTime.value = time;
		if (this.litOrb) {
			const pulse = Math.sin(time * 4);
			this.litOrb.mat.emissiveIntensity = 0.45 + pulse * 0.25;
			this.litOrb.mesh.scale.setScalar(1 + pulse * 0.04);
		}
		for (const f of this.floaters) {
			f.mesh.position.y = f.baseY + Math.sin(time * 1.4 + f.phase) * 0.18;
			f.mesh.rotation.y = Math.sin(time * 0.7 + f.phase) * 0.3;
		}
		// The area sculptures: a gentle bob, a tilt or a slow spin each.
		for (const p of this.sculptureParts) {
			if (p.kind === 'bob') {
				p.object.position.y = p.baseY + Math.sin(time * 1.5 + p.phase) * p.amp;
			} else if (p.kind === 'tilt') {
				p.object.rotation.z = p.baseZ + Math.sin(time * 1.8 + p.phase) * p.amp;
			} else if (p.kind === 'pulse') {
				p.object.scale.setScalar(p.base + Math.sin(time * 1.3 + p.phase) * p.amp);
			} else {
				p.object.rotation.y = time * p.speed;
			}
		}
		this.updateButterflies(time);
		this.updateBirds(time);
		this.updateLeaves(time);
		this.updateMotes(time);
		// Clouds drift on their own very slow circular paths around the island.
		this.updateClouds(time);
	}

	/** Nearest area landmark within `radius`, or null. */
	nearestArea(position: THREE.Vector3, radius = 4): AreaId | null {
		let best: AreaId | null = null;
		let bestDist = radius;
		for (const [id, lm] of this.landmarks) {
			const d = Math.hypot(position.x - lm.position.x, position.z - lm.position.z);
			if (d < bestDist) {
				bestDist = d;
				best = id;
			}
		}
		return best;
	}

	dispose(): void {
		for (const d of this.disposables) d.dispose();
		this.disposables = [];
		this.group.clear();
		this.colliders.length = 0;
		this.occluders.length = 0;
		this.landmarks.clear();
		this.floaters = [];
		this.sculptureParts = [];
		this.orbByHex.clear();
		this.litOrb = null;
	}
}
