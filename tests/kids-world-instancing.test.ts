import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { WorldManager } from '../src/lib/kids/engine/WorldManager';
import { AREAS } from '../src/lib/kids/data/areas';

// The island is built from primitives, so it can be constructed without a
// WebGL context — good enough to check that the forest is still a forest after
// the move to instanced meshes.
describe('WorldManager instancing', () => {
	const scene = new THREE.Scene();
	const world = new WorldManager(scene);

	it('scatters the near trees and keeps their colliders', () => {
		const instanced = world.group.children.filter((c) => c instanceof THREE.InstancedMesh);
		const trunk = instanced.find((m) => m.geometry.type === 'CylinderGeometry');
		expect(trunk).toBeDefined();
		// Every trunk that can be walked into is solid — the distant rim trees
		// are decoration, so there are fewer colliders than trunks.
		expect(world.colliders.length).toBeGreaterThanOrEqual(46);
		expect(world.colliders.length).toBeLessThan((trunk as THREE.InstancedMesh).count);
	});

	it('adds a ring of bigger trees on the rim for depth', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];
		const trunk = instanced.find((m) => m.geometry.type === 'CylinderGeometry')!;
		// 46 near trees plus 140 on the rim, all in the same four draw calls.
		expect(trunk.count).toBe(186);
	});

	it('draws the forest with a handful of meshes, not one per tree', () => {
		const trees = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh && c.count >= 40
		);
		// trunk + at least one canopy colour bucket
		expect(trees.length).toBeGreaterThanOrEqual(2);
		// and no per-tree groups left behind
		const plainTrees = world.group.children.filter((c) => c.type === 'Group' && c.children.length === 4);
		expect(plainTrees.length).toBe(0);
	});

	it('keeps the butterflies in one instanced mesh that actually moves', () => {
		const flock = world.group.children.find(
			(c) => c instanceof THREE.InstancedMesh && c.count === 24
		) as THREE.InstancedMesh | undefined;
		expect(flock).toBeDefined();
		const before = new THREE.Matrix4();
		flock!.getMatrixAt(0, before);
		world.animate(1.5);
		const after = new THREE.Matrix4();
		flock!.getMatrixAt(0, after);
		expect(after.equals(before)).toBe(false);
	});

	it('covers the meadow with one instanced grass mesh', () => {
		const grass = world.group.children.find(
			(c) => c instanceof THREE.InstancedMesh && c.count > 300
		) as THREE.InstancedMesh | undefined;
		expect(grass).toBeDefined();
		// Two crossed blades per tuft, so it has body from every angle.
		expect(grass!.geometry.getAttribute('position').count).toBe(6);
		expect(grass!.instanceColor).not.toBeNull();
	});

	it('bends the grass and the leaves, but keeps the trunks rigid', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];

		// A material that carries the wind patch says so in its cache key.
		const cacheKey = (mesh: THREE.InstancedMesh) =>
			(mesh.material as THREE.MeshStandardMaterial).customProgramCacheKey();

		const trunk = instanced.find((m) => m.geometry.type === 'CylinderGeometry')!;
		expect(cacheKey(trunk).startsWith('wind-')).toBe(false);

		const windified = instanced.filter((m) => cacheKey(m).startsWith('wind-'));
		// the meadow plus one bucket per leaf colour
		expect(windified.length).toBeGreaterThanOrEqual(4);
		expect(windified).not.toContain(trunk);

		// The patch has to actually reach the vertex shader, and share one clock.
		const grass = instanced.find((m) => m.count > 300)!;
		const shader = {
			uniforms: {} as Record<string, { value: unknown }>,
			vertexShader: 'void main() {\n#include <common>\n#include <begin_vertex>\n}',
			fragmentShader: ''
		};
		const patch = (grass.material as THREE.MeshStandardMaterial).onBeforeCompile as unknown as (
			s: typeof shader
		) => void;
		patch(shader);
		expect(shader.vertexShader).toContain('uWindTime');
		expect(shader.vertexShader).toContain('transformed.x');

		world.animate(2);
		expect(shader.uniforms.uWindTime.value).toBe(2);
	});

	it('sways the whole flower with the same wind as the grass', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];
		const key = (m: THREE.InstancedMesh) =>
			(m.material as THREE.MeshStandardMaterial).customProgramCacheKey();

		// Five petal colour buckets and the hearts ride rigidly on the wave.
		const heads = instanced.filter(
			(m) =>
				m.geometry.type === 'SphereGeometry' &&
				(m.geometry as THREE.SphereGeometry).parameters.radius === 0.075
		);
		expect(heads.length).toBe(5);
		for (const h of heads) expect(key(h)).toMatch(/^wind-sway-/);

		// Stems bend at the top, with the same phase as their head.
		const stems = instanced.filter(
			(m) =>
				m.geometry.type === 'CylinderGeometry' &&
				(m.geometry as THREE.CylinderGeometry).parameters.height === 0.3
		);
		expect(stems.length).toBe(1);
		expect(key(stems[0])).toMatch(/^wind-bend-/);

		const shader = {
			uniforms: {} as Record<string, { value: unknown }>,
			vertexShader: 'void main() {\n#include <common>\n#include <begin_vertex>\n}',
			fragmentShader: ''
		};
		const patch = (heads[0].material as THREE.MeshStandardMaterial)
			.onBeforeCompile as unknown as (s: typeof shader) => void;
		patch(shader);
		expect(shader.vertexShader).toContain('uWindStrength');
		expect(shader.vertexShader).not.toContain('max(transformed.y');
	});

	it('hangs the area banners as planes and billows them', () => {
		for (const [, lm] of world.landmarks) {
			expect(lm.banner.geometry.type).toBe('PlaneGeometry');
			expect((lm.banner.material as THREE.MeshStandardMaterial).side).toBe(THREE.DoubleSide);
			expect(
				(lm.banner.material as THREE.MeshStandardMaterial).customProgramCacheKey()
			).toMatch(/^wind-flag-/);
		}

		const banner = world.landmarks.get('counting')!.banner;
		const shader = {
			uniforms: {} as Record<string, { value: unknown }>,
			vertexShader: 'void main() {\n#include <common>\n#include <begin_vertex>\n}',
			fragmentShader: ''
		};
		const patch = (banner.material as THREE.MeshStandardMaterial).onBeforeCompile as unknown as (
			s: typeof shader
		) => void;
		patch(shader);
		// The flag bends out of its own plane instead of along its height.
		expect(shader.vertexShader).toContain('wSpan');
		expect(shader.vertexShader).toContain('transformed.z');
		expect(shader.vertexShader).not.toContain('transformed.x');
	});

	it('sways the shadows of the wind-blown casters too', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];

		// Canopies cast swaying shadows through a patched depth material.
		const canopies = instanced.filter((m) => m.geometry.type === 'IcosahedronGeometry');
		expect(canopies.length).toBeGreaterThanOrEqual(1);
		for (const c of canopies) {
			const depth = c.customDepthMaterial as THREE.MeshDepthMaterial;
			expect(depth).toBeDefined();
			expect(depth.customProgramCacheKey()).toMatch(/^wind-depth-bend-/);
		}

		// Banners billow in the shadow pass as well.
		for (const [, lm] of world.landmarks) {
			const depth = lm.banner.customDepthMaterial as THREE.MeshDepthMaterial;
			expect(depth).toBeDefined();
			expect(depth.customProgramCacheKey()).toMatch(/^wind-depth-flag-/);
		}
	});

	it('flies a single instanced flock of birds that actually moves', () => {
		const flock = world.group.children.find(
			(c) => c instanceof THREE.InstancedMesh && c.count === 9
		) as THREE.InstancedMesh | undefined;
		expect(flock).toBeDefined();

		const before = new THREE.Matrix4();
		flock!.getMatrixAt(0, before);
		world.animate(4);
		const after = new THREE.Matrix4();
		flock!.getMatrixAt(0, after);
		// Circling, so the bird has moved on since the frame before.
		expect(after.equals(before)).toBe(false);
		// And it stays up in the sky, well above Bubu's head.
		const p = new THREE.Vector3().setFromMatrixPosition(after);
		expect(p.y).toBeGreaterThan(15);
	});

	it('drifts thirty falling leaves in one instanced mesh', () => {
		const leaves = world.group.children.find(
			(c) =>
				c instanceof THREE.InstancedMesh &&
				c.geometry.type === 'PlaneGeometry' &&
				c.count === 30
		) as THREE.InstancedMesh | undefined;
		expect(leaves).toBeDefined();
		expect(leaves!.instanceColor).not.toBeNull();

		const before = new THREE.Matrix4();
		leaves!.getMatrixAt(0, before);
		world.animate(1);
		const after = new THREE.Matrix4();
		leaves!.getMatrixAt(0, after);
		expect(after.equals(before)).toBe(false);
	});

	it('drifts the clouds as three instanced meshes that actually move', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];
		const lobeRadius = (m: THREE.InstancedMesh) =>
			m.geometry.type === 'SphereGeometry'
				? (m.geometry as THREE.SphereGeometry).parameters.radius
				: -1;

		// One mesh per lobe size, twelve clouds each.
		const clouds = instanced.filter((m) => m.count === 12 && lobeRadius(m) > 1);
		expect(clouds.length).toBe(3);
		expect(clouds.map(lobeRadius).sort((a, b) => a - b)).toEqual([1.6, 2.2, 3.2]);

		const before = new THREE.Matrix4();
		clouds[0].getMatrixAt(0, before);
		world.animate(3);
		const after = new THREE.Matrix4();
		clouds[0].getMatrixAt(0, after);
		expect(after.equals(before)).toBe(false);
	});

	it('gives the area sculptures a little life of their own', () => {
		const sculpture = (area: 'music' | 'colors') => {
			const lm = world.landmarks.get(area)!;
			return lm.group.children.find((c) => c instanceof THREE.Group) as THREE.Group;
		};

		// The music bars bob in sequence.
		const bars = sculpture('music').children as THREE.Mesh[];
		world.animate(0);
		const heights = bars.map((b) => b.position.y);
		world.animate(1);
		expect(bars.some((b, i) => Math.abs(b.position.y - heights[i]) > 0.01)).toBe(true);

		// The colour blocks turn on their own axes.
		const blocks = sculpture('colors').children as THREE.Mesh[];
		world.animate(0);
		expect(blocks.every((b) => b.rotation.y === 0)).toBe(true);
		world.animate(1);
		expect(blocks.some((b) => b.rotation.y > 0.05)).toBe(true);
	});

	it('hangs a pulsing halo in every area colour', () => {
		const halo = (area: 'counting' | 'music') => {
			const lm = world.landmarks.get(area)!;
			return lm.group.children.find(
				(c) => c instanceof THREE.Mesh && c.geometry.type === 'RingGeometry'
			) as THREE.Mesh | undefined;
		};

		// One halo per area, in that area's own colour.
		expect(world.landmarks.size).toBe(6);
		for (const [id, lm] of world.landmarks) {
			const ring = lm.group.children.find(
				(c) => c instanceof THREE.Mesh && c.geometry.type === 'RingGeometry'
			) as THREE.Mesh | undefined;
			expect(ring).toBeDefined();
			expect((ring!.material as THREE.MeshBasicMaterial).color.getHex()).toBe(
				AREAS[id].color
			);
		}

		// And it breathes.
		const ring = halo('counting')!;
		world.animate(0);
		const before = ring.scale.x;
		world.animate(1);
		expect(Math.abs(ring.scale.x - before)).toBeGreaterThan(0.01);
	});

	it('scatters a colony of mushrooms in two instanced meshes', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];
		const round = (radius: number) =>
			instanced.filter(
				(m) =>
					m.geometry.type === 'SphereGeometry' &&
					(m.geometry as THREE.SphereGeometry).parameters.radius === radius
			);

		// Caps carry the colour, stems do not.
		const caps = round(0.16);
		const stems = round(0.045);
		expect(caps.length).toBe(1);
		expect(stems.length).toBe(1);
		expect(caps[0].count).toBe(stems[0].count);
		expect(caps[0].count).toBeGreaterThan(0);
		expect(caps[0].instanceColor).not.toBeNull();
		expect(stems[0].instanceColor).toBeNull();
	});

	it('drifts eighteen sun motes in one instanced mesh', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];
		const motes = instanced.find(
			(m) =>
				m.geometry.type === 'SphereGeometry' &&
				(m.geometry as THREE.SphereGeometry).parameters.radius === 0.035
		);
		expect(motes).toBeDefined();
		expect(motes!.count).toBe(18);

		const before = new THREE.Matrix4();
		motes!.getMatrixAt(0, before);
		world.animate(2);
		const after = new THREE.Matrix4();
		motes!.getMatrixAt(0, after);
		expect(after.equals(before)).toBe(false);
	});

	it('draws the rocks as one instanced mesh and keeps them solid', () => {
		const instanced = world.group.children.filter(
			(c) => c instanceof THREE.InstancedMesh
		) as THREE.InstancedMesh[];
		const rocks = instanced.filter((m) => m.geometry.type === 'DodecahedronGeometry');
		expect(rocks.length).toBe(1);
		expect(rocks[0].count).toBeGreaterThan(0);
		expect(rocks[0].castShadow).toBe(true);
		// Every rock that made it onto the island is walk-into-able.
		expect(world.colliders.filter((c) => c.radius === 0.6).length).toBe(rocks[0].count);
	});

	it('carries three letter plaques in the alphabet sculpture', () => {
		const lm = world.landmarks.get('alphabet')!;
		const sculpture = lm.group.children.find((c) => c instanceof THREE.Group) as THREE.Group;
		const plaques = sculpture.children.filter(
			(c): c is THREE.Mesh =>
				c instanceof THREE.Mesh && c.geometry.type === 'BoxGeometry'
		);
		expect(plaques).toHaveLength(3);
		// Headless (no DOM) the letters keep the plain block material.
		for (const plaque of plaques) expect(plaque.material).toBeInstanceOf(THREE.Material);
	});

	it('gives the open book two pages with a paper top face', () => {
		const lm = world.landmarks.get('reading')!;
		const sculpture = lm.group.children.find((c) => c instanceof THREE.Group) as THREE.Group;
		const pages = sculpture.children.filter(
			(c): c is THREE.Mesh =>
				c instanceof THREE.Mesh && c.geometry.type === 'BoxGeometry'
		);
		expect(pages).toHaveLength(2);
		// One material per box face: +x, -x, +y, -y, +z, -z (top is the page).
		for (const page of pages) {
			expect(Array.isArray(page.material)).toBe(true);
			expect((page.material as THREE.Material[]).length).toBe(6);
		}
		// Both pages share the same top material, so they match.
		expect((pages[0].material as THREE.Material[])[2]).toBe(
			(pages[1].material as THREE.Material[])[2]
		);
	});

	it('gives the animal sculpture a face with eyes and a trunk', () => {
		const lm = world.landmarks.get('animals')!;
		const sculpture = lm.group.children.find((c) => c instanceof THREE.Group) as THREE.Group;
		const meshes = sculpture.children.filter((c): c is THREE.Mesh => c instanceof THREE.Mesh);

		const eyes = meshes.filter(
			(m) =>
				m.geometry instanceof THREE.SphereGeometry &&
				m.geometry.parameters.radius === 0.09
		);
		expect(eyes).toHaveLength(2);

		const trunks = meshes.filter((m) => m.geometry.type === 'CylinderGeometry');
		expect(trunks).toHaveLength(1);
	});
});
describe('Kebun Warna colour marbles', () => {
	it('places one orb per taught colour, each with a collider', () => {
		const world = new WorldManager(new THREE.Scene());
		const orbs: THREE.Object3D[] = [];
		world.group.traverse((o) => {
			if (o.userData.colorOrb) orbs.push(o);
		});
		expect(orbs.length).toBe(6);
		// 46 trees + 6 orbs at minimum.
		expect(world.colliders.length).toBeGreaterThanOrEqual(52);
	});
});

describe('rim pines', () => {
	it('puts a ring of pines on the horizon, as two instanced meshes', () => {
		const world = new WorldManager(new THREE.Scene());
		const found: string[] = [];
		world.group.traverse((o) => {
			if (o.name.startsWith('rim-pine-')) found.push(o.name);
		});
		expect(found.sort()).toEqual(['rim-pine-cone', 'rim-pine-trunk']);
		const cone = world.group.getObjectByName('rim-pine-cone') as THREE.InstancedMesh;
		expect(cone.count).toBe(48);
	});
});

describe('Kebun Warna colour orb highlight', () => {
	it('lights only the highlighted colour and clears it again', () => {
		const world = new WorldManager(new THREE.Scene());
		let red: THREE.Mesh | null = null;
		world.group.traverse((o) => {
			if (o.userData.colorOrb === 'merah') red = o as THREE.Mesh;
		});
		expect(red).not.toBeNull();
		const mat = () => (red as THREE.Mesh).material as THREE.MeshStandardMaterial;
		expect(mat().emissiveIntensity).toBe(0);

		world.highlightOrbHex(0xe8453c); // merah
		world.animate(0.4);
		expect(mat().emissiveIntensity).toBeGreaterThan(0.1);

		world.highlightOrbHex(null);
		expect(mat().emissiveIntensity).toBe(0);
	});
});
