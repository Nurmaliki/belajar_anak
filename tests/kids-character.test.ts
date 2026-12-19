import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CharacterController } from '../src/lib/kids/engine/CharacterController';
import { attachAccessory } from '../src/lib/kids/engine/AccessoryRenderer';
import { getAccessory } from '../src/lib/kids/data/accessories';

/** Basis as the engine supplies it: forward -Z, right +X. */
const BASIS = {
	forward: new THREE.Vector3(0, 0, -1),
	right: new THREE.Vector3(1, 0, 0)
};

function step(c: CharacterController, frames: number, axes: { x: number; y: number }, allow = true) {
	for (let i = 0; i < frames; i++) c.update(1 / 60, axes, BASIS, false, allow);
}

describe('CharacterController movement', () => {
	it('moves forward (-Z) when pushed up', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		const before = c.position.clone();
		step(c, 60, { x: 0, y: 1 });
		expect(c.position.z).toBeLessThan(before.z - 0.5);
	});

	it('moves right (+X) when pushed right', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		step(c, 60, { x: 1, y: 0 });
		expect(c.position.x).toBeGreaterThan(0.5);
	});

	it('does not move when movement is disallowed', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		const before = c.position.clone();
		step(c, 60, { x: 0, y: 1 }, false);
		expect(Math.hypot(c.position.x - before.x, c.position.z - before.z)).toBeLessThan(0.01);
	});

	it('reports a walking state while moving', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		step(c, 40, { x: 0, y: 1 });
		expect(['walk', 'run']).toContain(c.currentState);
	});

	it('is blocked by a collider placed in its path', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		// A trunk directly ahead at z = 2.
		c.setColliders([{ x: 0, z: 2, radius: 0.6 }]);
		step(c, 120, { x: 0, y: 1 });
		// It should stop in front of the trunk, not pass through it.
		expect(c.position.z).toBeGreaterThan(2 - 1.2);
	});
});

describe('CharacterController signs of life', () => {
	it('puffs dust and squashes on landing, and blinks on its own', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		expect(c.rig.dust.visible).toBe(false);

		c.requestJump();
		// Fly the whole hop out: jump, apex, land.
		let sawDust = false;
		for (let i = 0; i < 180; i++) {
			c.update(1 / 60, { x: 0, y: 0 }, BASIS, false, true);
			if (c.rig.dust.visible) sawDust = true;
		}
		expect(sawDust).toBe(true);
		// The puff has finished and hidden itself again.
		expect(c.rig.dust.visible).toBe(false);

		// A blink closes the eyes (scale.y < 1) at some point in the next few
		// seconds; over 12 s of frames it must happen at least once.
		let blinked = false;
		let reopened = false;
		for (let i = 0; i < 720; i++) {
			c.update(1 / 60, { x: 0, y: 0 }, BASIS, false, true);
			if (c.rig.leftEye.scale.y < 0.9) blinked = true;
			// A blink lasts ~0.16 s, so the eye must be seen open again.
			if (blinked && c.rig.leftEye.scale.y === 1) reopened = true;
		}
		expect(blinked).toBe(true);
		expect(reopened).toBe(true);
	});

	it('waves at the child after standing still for a while', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);

		// Seven seconds of standing still, then the wave (idle arms only ever
		// drift ±0.05, so anything past -0.5 is the wave).
		let waved = false;
		for (let i = 0; i < 60 * 9; i++) {
			c.update(1 / 60, { x: 0, y: 0 }, BASIS, false, true);
			if (c.rig.leftArm.rotation.x < -0.5) waved = true;
		}
		expect(waved).toBe(true);

		// The wave lasts 1.4 s, so by now the arm is back at its rest angle.
		step(c, 120, { x: 0, y: 0 });
		expect(Math.abs(c.rig.leftArm.rotation.x)).toBeLessThan(0.1);
		expect(c.rig.leftArm.rotation.z).toBeCloseTo(-0.28, 5);
	});

	it('kicks up small puffs of dust while running', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		expect(c.rig.footDust.visible).toBe(false);

		let sawPuff = false;
		for (let i = 0; i < 120; i++) {
			c.update(1 / 60, { x: 0, y: 1 }, BASIS, true, true);
			if (c.rig.footDust.visible) sawPuff = true;
		}
		expect(sawPuff).toBe(true);
		expect(c.currentState).toBe('run');

		// Stop moving: the last puff finishes and hides itself.
		step(c, 90, { x: 0, y: 0 });
		expect(c.rig.footDust.visible).toBe(false);
	});

	it('throws a burst of sparkles when it celebrates', () => {
		const c = new CharacterController();
		expect(c.rig.sparkles.visible).toBe(false);

		c.celebrate();
		step(c, 20, { x: 0, y: 0 });
		expect(c.rig.sparkles.visible).toBe(true);
		expect((c.rig.sparkles.material as { opacity: number }).opacity).toBeGreaterThan(0.1);

		// 0.9 s later the burst has faded and hidden itself.
		step(c, 70, { x: 0, y: 0 });
		expect(c.rig.sparkles.visible).toBe(false);
		c.dispose();
	});

	it('dips its ears on landing and lets them settle again', () => {
		const c = new CharacterController();
		c.teleport(0, 4, 0);
		step(c, 5, { x: 0, y: 0 });
		expect(c.rig.leftEar.rotation.x).toBe(0);

		c.requestJump();
		let lowest = 0;
		for (let i = 0; i < 180; i++) {
			c.update(1 / 60, { x: 0, y: 0 }, BASIS, false, true);
			lowest = Math.min(lowest, c.rig.leftEar.rotation.x);
		}
		expect(lowest).toBeLessThan(-0.2);
		// Settled upright (an occasional ear twitch may still be in progress,
		// and it never exceeds 0.22 rad).
		expect(Math.abs(c.rig.leftEar.rotation.x)).toBeLessThanOrEqual(0.23);
		c.dispose();
	});
});

describe('CharacterController wardrobe life', () => {
	it('flaps the fairy wings while they are worn', () => {
		const c = new CharacterController();
		const attached = attachAccessory(c.rig, getAccessory('sayap-peri'));
		expect(attached).not.toBeNull();

		const wings: THREE.Object3D[] = [];
		c.rig.body.traverse((o) => {
			if (o.userData.flap) wings.push(o);
		});
		expect(wings.length).toBe(2);

		const before = wings[0].rotation.y;
		step(c, 6, { x: 0, y: 0 });
		expect(wings[0].rotation.y).not.toBe(before);
		// A flap, not a spin: the sweep stays close to the rest pose.
		expect(Math.abs(wings[0].rotation.y)).toBeLessThan(1);

		attached?.dispose();
		c.dispose();
	});
});

describe('CharacterController ground shadow', () => {
	it('keeps a plain blob shadow in Node, where there is no canvas', () => {
		const c = new CharacterController();
		// `softShadowTexture()` returns null outside the browser, so the disc
		// keeps the flat-colour fallback instead of a broken material.
		expect((c.rig.shadow.material as THREE.MeshBasicMaterial).map).toBeNull();
		c.dispose();
	});
});
