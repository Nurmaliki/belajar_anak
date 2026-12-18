import * as THREE from 'three';
import { createBimo, type BimoRig } from './Bimo';
import { terrainHeight } from './WorldManager';

/**
 * Bimo's behaviour: stand on his stump, watch Bubu, greet, cheer.
 *
 * Deliberately tiny and self-contained. Bimo has no mechanics — he cannot be
 * failed, cannot block the child, and never asks for anything. He is company:
 * something to recognise, tap, and be proud in front of.
 *
 * The rules, all of which are visible to a child:
 *  - **He turns to look at Bubu** as she walks around the plaza. A character
 *    that stares straight ahead reads as scenery; one that tracks her reads as
 *    alive, and it costs one `lookAt` per frame.
 *  - **Tapping him makes him hop and says hello.** Tapping anything should do
 *    *something*, or a child concludes the game is broken.
 *  - **He cheers when Bubu wins**, but never scolds. There is no sad animation
 *    anywhere in this class.
 *
 * Kept out of `GameEngine` so the timing logic is testable without a canvas:
 * the engine owns the clock, this class owns the pose.
 */

/** How long a hop lasts, in seconds. */
const HOP_SECONDS = 0.75;
/** How long the celebrate pose holds. */
const CHEER_SECONDS = 1.6;
/** Beyond this distance Bimo stops tracking Bubu, to avoid snapping. */
const WATCH_RANGE = 18;

export type BimoState = 'idle' | 'hop' | 'cheer';

export interface BimoOptions {
	/** Where Bimo stands. The y comes from the terrain. */
	position: { x: number; z: number };
	/** Which way he faces when not watching anyone, in radians. */
	facing?: number;
}

export class BimoController {
	readonly rig: BimoRig;
	private readonly disposeRig: () => void;
	private readonly home: THREE.Vector3;
	private readonly baseFacing: number;

	private state: BimoState = 'idle';
	/** Counts down while a pose plays. */
	private timer = 0;
	/** Seconds since the actor was created, drives the idle breathing. */
	private elapsed = 0;
	/** Height of the current hop above the stump. */
	private hopY = 0;
	/** Current yaw of the body, eased towards the target. */
	private yaw = 0;
	/** Seconds until the next blink, and how far through one he is. */
	private blinkCooldown = 2.2;
	private blinkPhase = 0;
	/** A tail flick with the ears pricked up, every few seconds. */
	private flickCooldown = 2.5;
	private flickT = 0;
	/** How far the mouth is open: 1 for a cheer, 0 for a resting smile. */
	private mouthOpen = 0;
	/** Landing squash and dust after a hop, mirroring Bubu. */
	private landing = 0;
	private dustT = 0;
	/** Seconds until Bubu walking up can earn another hop of welcome. */
	private greetCooldown = 1;
	/** Progress through the cheer sparkle burst, 0 when idle. */
	private sparkT = 0;
	private sparkDummy = new THREE.Object3D();
	/** The stump the docs always promised he stands on; it is drawn here. */
	private readonly stump: THREE.Mesh;

	constructor(scene: THREE.Scene, options: BimoOptions) {
		const { rig, dispose } = createBimo();
		this.rig = rig;
		this.disposeRig = dispose;
		this.baseFacing = options.facing ?? 0;
		this.yaw = this.baseFacing;
		this.home = new THREE.Vector3(
			options.position.x,
			terrainHeight(options.position.x, options.position.z),
			options.position.z
		);
		rig.root.position.copy(this.home);
		rig.root.rotation.y = this.baseFacing;
		scene.add(rig.root);

		// He is described as standing on a stump in three places, so give him one:
		// a bark cylinder whose cut face is level with the ground he was put on.
		// CylinderGeometry already groups its sides and caps, so the top needs no
		// second mesh.
		const bark = new THREE.MeshStandardMaterial({
			color: new THREE.Color().setHex(0x8b5a35, THREE.SRGBColorSpace),
			roughness: 0.92,
			metalness: 0,
			flatShading: true
		});
		const cut = new THREE.MeshStandardMaterial({
			color: new THREE.Color().setHex(0xa9784f, THREE.SRGBColorSpace),
			roughness: 0.9,
			metalness: 0,
			flatShading: true
		});
		this.stump = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.36, 12), [
			bark,
			cut,
			bark
		]);
		this.stump.position.set(this.home.x, this.home.y - 0.18, this.home.z);
		this.stump.rotation.y = this.baseFacing;
		this.stump.castShadow = true;
		this.stump.receiveShadow = true;
		scene.add(this.stump);
	}

	get root(): THREE.Object3D {
		return this.rig.root;
	}

	/** World position, for hit-testing and tests. */
	get position(): THREE.Vector3 {
		return this.rig.root.position;
	}

	get currentState(): BimoState {
		return this.state;
	}

	/** True while a hop is in the air, used by tests and hit tests. */
	get isHopping(): boolean {
		return this.state === 'hop';
	}

	/** Height of the current hop above the stump, in metres. */
	get hopHeight(): number {
		return this.hopY;
	}

	/** The child tapped Bimo: hop and greet. Re-tapping restarts the hop. */
	greet(): void {
		this.state = 'hop';
		this.timer = HOP_SECONDS;
	}

	/** Bubu finished a mission: wave, and bounce once. Never on failure. */
	cheer(): void {
		this.state = 'cheer';
		this.timer = CHEER_SECONDS;
		this.sparkT = 0.0001;
		this.rig.sparkles.visible = true;
	}

	/**
	 * Advance one frame.
	 *
	 * @param dt        seconds since the last frame, clamped by the caller
	 * @param lookAt    Bubu's position, or null when she is not in the world
	 */
	update(dt: number, lookAt: THREE.Vector3 | null): void {
		this.elapsed += dt;

		// --- state timer -------------------------------------------------
		if (this.timer > 0) {
			this.timer -= dt;
			if (this.timer <= 0) {
				this.timer = 0;
				// Touching down from a hop gets the same puff Bubu gets, so a
				// hop reads as landing on something rather than just stopping.
				if (this.state === 'hop') {
					this.dustT = 0.35;
					this.landing = 1;
					this.rig.dust.visible = true;
				}
				this.state = 'idle';
			}
		}

		// Bubu walking up gets a little hop of welcome — with a cooldown so he
		// does not bounce nonstop while she stands next to him.
		this.greetCooldown -= dt;
		if (this.state === 'idle' && lookAt && this.greetCooldown <= 0) {
			const dx = lookAt.x - this.home.x;
			const dz = lookAt.z - this.home.z;
			if (Math.hypot(dx, dz) < 3.5) {
				this.greetCooldown = 7;
				this.greet();
			}
		}

		// --- body tracks Bubu --------------------------------------------
		const target = this.desiredYaw(lookAt);
		// Ease, so he turns rather than snapping — a snapped neck reads as a bug.
		const blend = 1 - Math.exp(-6 * dt);
		this.yaw += shortestAngle(this.yaw, target) * blend;
		this.rig.root.rotation.y = this.yaw;

		// --- pose --------------------------------------------------------
		const { body, head, leftArm, rightArm, tail, leftEar, rightEar, leftEye, rightEye } =
			this.rig;

		// ---- eyes follow Bubu -------------------------------------------
		// The eye groups hold the pupil and its highlight, so shifting them a
		// couple of centimetres reads as a glance without a second texture.
		let glanceX = 0;
		let glanceY = 0;
		if (lookAt) {
			const dx = lookAt.x - this.home.x;
			const dz = lookAt.z - this.home.z;
			const cos = Math.cos(this.yaw);
			const sin = Math.sin(this.yaw);
			const lx = dx * cos - dz * sin; // into Bimo's own frame
			const dist = Math.max(0.5, Math.hypot(dx, dz));
			glanceX = Math.max(-1, Math.min(1, lx / dist)) * 0.018;
			glanceY =
				Math.max(-1, Math.min(1, (lookAt.y - this.home.y) / Math.max(1, dist))) * 0.01;
		}
		leftEye.position.x = -0.105 + glanceX;
		rightEye.position.x = 0.105 + glanceX;
		leftEye.position.y = 0.045 + glanceY;
		rightEye.position.y = 0.045 + glanceY;

		// Idle breathing: a slow, tiny vertical swell. Kept small on purpose;
		// a big idle motion competes with the mission panel for attention.
		const breathe = Math.sin(this.elapsed * 2.1) * 0.012;

		this.hopY = 0;
		body.rotation.z = 0;
		head.rotation.z = 0;
		head.rotation.x = 0;
		leftArm.rotation.x = 0;
		rightArm.rotation.x = 0;
		tail.rotation.z = Math.sin(this.elapsed * 1.6) * 0.06;
		leftEar.rotation.x = 0;
		rightEar.rotation.x = 0;
		// The squash below multiplies into this, so it must start at 1.
		body.scale.set(1, 1, 1);

		if (this.state === 'hop') {
			// A single arc: sin gives a smooth up-and-down with no bounce.
			const t = 1 - this.timer / HOP_SECONDS;
			this.hopY = Math.sin(t * Math.PI) * 0.3;
			leftArm.rotation.x = -0.9 * Math.sin(t * Math.PI);
			rightArm.rotation.x = -0.9 * Math.sin(t * Math.PI);
			head.rotation.x = -0.15 * Math.sin(t * Math.PI);
		} else if (this.state === 'cheer') {
			// Arms up, bouncing on the toes, ears flicking.
			const t = 1 - this.timer / CHEER_SECONDS;
			const bounce = Math.abs(Math.sin(t * Math.PI * 3)) * 0.14;
			this.hopY = bounce;
			leftArm.rotation.x = -2.2;
			rightArm.rotation.x = -2.2;
			body.rotation.z = Math.sin(t * Math.PI * 6) * 0.08;
			head.rotation.z = Math.sin(t * Math.PI * 6) * 0.1;
			leftEar.rotation.x = Math.sin(t * Math.PI * 5) * 0.2;
			rightEar.rotation.x = Math.sin(t * Math.PI * 5 + 1) * 0.2;
		}

		body.position.y = breathe + this.hopY;
		this.rig.shadow.scale.setScalar(1 - this.hopY * 0.9);
		(this.rig.shadow.material as THREE.MeshBasicMaterial).opacity =
			0.16 * Math.max(0.3, 1 - this.hopY * 2.2);

		// Landing squash, decaying over about a quarter of a second.
		if (this.landing > 0) {
			this.landing = Math.max(0, this.landing - dt * 4.5);
			const q = this.landing;
			body.scale.y *= 1 - 0.2 * q * q;
			body.scale.x *= 1 + 0.1 * q * q;
			body.scale.z *= 1 + 0.1 * q * q;
			body.position.y -= 0.06 * q * q;
			// Ears dip with the squash, like Bubu's.
			leftEar.rotation.x -= 0.3 * q;
			rightEar.rotation.x -= 0.3 * q;
		}

		// The ring of dust spreads and fades from where he landed.
		if (this.dustT > 0) {
			this.dustT = Math.max(0, this.dustT - dt);
			const t = 1 - this.dustT / 0.35;
			this.rig.dust.scale.setScalar(0.7 + t * 1.4);
			(this.rig.dust.material as THREE.MeshBasicMaterial).opacity = 0.3 * (1 - t);
			if (this.dustT === 0) this.rig.dust.visible = false;
		}

		// Mouth: opens for a cheer, half-open mid-hop, closed when idle.
		const wantMouth =
			this.state === 'cheer' ? 1 : this.state === 'hop' ? 0.5 : 0;
		this.mouthOpen += (wantMouth - this.mouthOpen) * Math.min(1, dt * 10);
		this.rig.mouth.scale.set(1 + this.mouthOpen * 0.12, 1 + this.mouthOpen * 1.5, 1);

		// --- signs of life ------------------------------------------------
		// A blink, and now and then a tail flick with the ears pricked up.
		// On a character who mostly stands still, these are the difference
		// between a squirrel and a statue.
		this.blinkCooldown -= dt;
		if (this.blinkCooldown <= 0) {
			this.blinkCooldown = 2.2 + Math.random() * 2.4;
			this.blinkPhase = 0.0001;
		}
		let lid = 1;
		if (this.blinkPhase > 0) {
			this.blinkPhase += dt / 0.15;
			if (this.blinkPhase >= 1) this.blinkPhase = 0;
			else lid = Math.abs(Math.cos(this.blinkPhase * Math.PI));
		}
		leftEye.scale.y = lid;
		rightEye.scale.y = lid;

		this.flickCooldown -= dt;
		if (this.flickCooldown <= 0) {
			this.flickCooldown = 2.5 + Math.random() * 3.5;
			this.flickT = 0.0001;
		}
		if (this.flickT > 0) {
			this.flickT += dt / 0.5;
			if (this.flickT >= 1) this.flickT = 0;
			else {
				const k = Math.sin(this.flickT * Math.PI);
				tail.rotation.z += k * 0.22;
				leftEar.rotation.x -= k * 0.18;
				rightEar.rotation.x -= k * 0.28;
				head.rotation.z += k * 0.06;
			}
		}

		// A burst of little stars when he cheers, shrinking and fading out.
		if (this.sparkT > 0) {
			this.sparkT += dt / 0.9;
			if (this.sparkT >= 1) {
				this.sparkT = 0;
				this.rig.sparkles.visible = false;
			} else {
				const t = this.sparkT;
				(this.rig.sparkles.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - t);
				const d = this.sparkDummy;
				for (let i = 0; i < 10; i++) {
					const a = (i / 10) * Math.PI * 2 + i * 0.7;
					const radius = 0.22 + t * 0.8;
					d.position.set(
						Math.cos(a) * radius,
						0.35 + t * 0.7 + Math.sin(i * 1.7) * 0.08,
						Math.sin(a) * radius
					);
					d.rotation.set(0, a, 0);
					d.scale.setScalar(1 - t * 0.6);
					d.updateMatrix();
					this.rig.sparkles.setMatrixAt(i, d.matrix);
				}
				this.rig.sparkles.instanceMatrix.needsUpdate = true;
			}
		}
	}

	/**
	 * The yaw Bimo should hold.
	 *
	 * Faces Bubu while she is close, otherwise returns to his resting facing.
	 * Exposed for tests: the interesting part is *when* he turns, not how the
	 * transform is written.
	 */
	desiredYaw(lookAt: THREE.Vector3 | null): number {
		if (!lookAt) return this.baseFacing;
		const dx = lookAt.x - this.home.x;
		const dz = lookAt.z - this.home.z;
		const distance = Math.hypot(dx, dz);
		if (distance > WATCH_RANGE) return this.baseFacing;
		// Too close to have a meaningful direction; keep the current facing
		// rather than dividing by ~zero and spinning.
		if (distance < 0.35) return this.yaw;
		// The rig faces +Z, so the yaw that looks along (dx, dz) is atan2(dx, dz).
		return Math.atan2(dx, dz);
	}

	/** How far away Bubu can be and still be watched. */
	static readonly WATCH_RANGE = WATCH_RANGE;

	dispose(): void {
		this.stump.parent?.remove(this.stump);
		this.stump.geometry.dispose();
		for (const material of this.stump.material as THREE.Material[]) material.dispose();
		this.rig.root.parent?.remove(this.rig.root);
		this.disposeRig();
	}
}

/** The signed shortest rotation from `from` to `to`, in (-π, π]. */
export function shortestAngle(from: number, to: number): number {
	let d = (to - from) % (Math.PI * 2);
	if (d > Math.PI) d -= Math.PI * 2;
	if (d <= -Math.PI) d += Math.PI * 2;
	return d;
}
