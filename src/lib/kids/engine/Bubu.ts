import * as THREE from 'three';
import { softShadowTexture } from './softShadow';

/**
 * Bubu — a baby bunny built from primitives.
 *
 * There is no `Bubu.glb` in this repository, so this rig *is* the character.
 * It is shaped to read at gameplay distance (camera ~5 m back, 3 m up): an
 * oversized head, a round body, straight-up ears and big eyes. Anatomy is
 * deliberately cartoon, because a true-to-life rabbit at this scale is a
 * smudge.
 *
 * All parts hang off named groups so `CharacterController` can pose them
 * without knowing the geometry, and so a future GLTF model can replace this
 * class behind the same interface.
 */
export interface BubuRig {
	root: THREE.Group;
	/** Whole body, for bob and lean. */
	body: THREE.Group;
	head: THREE.Group;
	leftEar: THREE.Group;
	rightEar: THREE.Group;
	leftArm: THREE.Group;
	rightArm: THREE.Group;
	leftLeg: THREE.Group;
	rightLeg: THREE.Group;
	/**
	 * Each eye is a group holding the pupil and its highlight, so scaling the
	 * group closes the eye in a blink and moving it makes the gaze drift.
	 */
	leftEye: THREE.Group;
	rightEye: THREE.Group;
	/** Pivots at the tail's root, for the wag. */
	tail: THREE.Group;
	/** The smile; scaling it opens the mouth for a cheer. */
	mouth: THREE.Mesh;
	/** A puff of dust, hidden until Bubu lands from a hop. */
	dust: THREE.Mesh;
	/** A smaller puff kicked up behind her feet while she runs. */
	footDust: THREE.Mesh;
	/** Twelve little stars that fly out and fade when she cheers. */
	sparkles: THREE.InstancedMesh;
	/** Shadows the bunny on the ground, independent of the shadow map. */
	shadow: THREE.Mesh;
}

/** Bunny palette. Soft, high-value colours that read on green grass. */
const C = {
	fur: 0xfdf6ee,
	furShade: 0xefe2d2,
	innerEar: 0xffb3c7,
	belly: 0xfff9f2,
	eye: 0x2b2230,
	eyeShine: 0xffffff,
	nose: 0xff8fa8,
	cheek: 0xffc2cf,
	foot: 0xf3d8c4
};

/** Height of the standing rig at the top of the head, used by the camera aim. */
export const BUBU_HEIGHT = 1.15;

function mat(hex: number, opts: { roughness?: number; emissive?: number } = {}): THREE.MeshStandardMaterial {
	return new THREE.MeshStandardMaterial({
		color: new THREE.Color().setHex(hex, THREE.SRGBColorSpace),
		roughness: opts.roughness ?? 0.9,
		metalness: 0,
		flatShading: false,
		...(opts.emissive ? { emissive: new THREE.Color().setHex(opts.emissive, THREE.SRGBColorSpace) } : {})
	});
}

export function createBubu(): { rig: BubuRig; dispose: () => void } {
	const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
	const track = (g: THREE.BufferGeometry) => disposables.push(g);
	const trackMat = (m: THREE.Material) => disposables.push(m);

	const root = new THREE.Group();
	root.name = 'bubu';

	const body = new THREE.Group();
	root.add(body);

	const fur = mat(C.fur);
	const furShade = mat(C.furShade);
	const bellyMat = mat(C.belly);
	const innerEar = mat(C.innerEar);
	const eyeMat = mat(C.eye, { roughness: 0.35, emissive: 0x1a1420 });
	const shineMat = new THREE.MeshBasicMaterial({ color: C.eyeShine });
	const noseMat = mat(C.nose);
	const cheekMat = mat(C.cheek);
	const footMat = mat(C.foot);
	const mouthMat = mat(0x8a4a55);
	[fur, furShade, bellyMat, innerEar, eyeMat, shineMat, noseMat, cheekMat, footMat, mouthMat].forEach(
		trackMat
	);

	// --- Torso ------------------------------------------------------------
	// An egg, wider at the hips: a sphere scaled in Y reads as a body rather
	// than as a ball with things stuck to it.
	const torsoGeo = new THREE.SphereGeometry(0.34, 24, 18);
	const torso = new THREE.Mesh(torsoGeo, fur);
	torso.position.y = 0.44;
	torso.scale.set(1, 1.08, 0.92);
	torso.castShadow = true;
	body.add(torso);
	track(torsoGeo);

	// Pale belly patch, slightly proud of the torso so it never z-fights.
	const bellyGeo = new THREE.SphereGeometry(0.26, 20, 14);
	const belly = new THREE.Mesh(bellyGeo, bellyMat);
	belly.position.set(0, 0.42, 0.16);
	belly.scale.set(0.86, 1.0, 0.72);
	body.add(belly);
	track(bellyGeo);

	// --- Head -------------------------------------------------------------
	// Bigger than the torso is wide: the single strongest "cute" proportion.
	const head = new THREE.Group();
	head.position.y = 0.86;
	body.add(head);

	const skullGeo = new THREE.SphereGeometry(0.33, 26, 20);
	const skull = new THREE.Mesh(skullGeo, fur);
	skull.scale.set(1, 0.94, 0.96);
	skull.castShadow = true;
	head.add(skull);
	track(skullGeo);

	// Muzzle: a small warm bump carrying the nose.
	const muzzleGeo = new THREE.SphereGeometry(0.15, 18, 14);
	const muzzle = new THREE.Mesh(muzzleGeo, bellyMat);
	muzzle.position.set(0, -0.06, 0.255);
	muzzle.scale.set(1.0, 0.78, 0.72);
	head.add(muzzle);
	track(muzzleGeo);

	const noseGeo = new THREE.SphereGeometry(0.043, 14, 10);
	const nose = new THREE.Mesh(noseGeo, noseMat);
	nose.position.set(0, 0.0, 0.36);
	nose.scale.set(1.25, 0.9, 0.9);
	head.add(nose);
	track(noseGeo);

	// Mouth: a half-torus turned into a smile. A character for a
	// three-year-old is read almost entirely by the mouth, and a fixed smile
	// still reads as friendly on the frames where nothing else moves.
	const mouthGeo = new THREE.TorusGeometry(0.06, 0.016, 8, 16, Math.PI);
	const mouth = new THREE.Mesh(mouthGeo, mouthMat);
	mouth.position.set(0, -0.1, 0.338);
	mouth.rotation.set(-0.35, 0, Math.PI);
	head.add(mouth);
	track(mouthGeo);

	// Eyes: large, wide-set, with a highlight. The highlight is what makes
	// them look *alive* rather than painted on. Each eye hangs off its own
	// group so the controller can blink (scale) and glance (offset).
	const eyeGeo = new THREE.SphereGeometry(0.072, 18, 14);
	const shineGeo = new THREE.SphereGeometry(0.022, 10, 8);
	const eyes: THREE.Group[] = [];
	for (const x of [-0.135, 0.135]) {
		const eyeGroup = new THREE.Group();
		eyeGroup.position.set(x, 0.055, 0.265);
		const eye = new THREE.Mesh(eyeGeo, eyeMat);
		eye.scale.set(0.92, 1.08, 0.8);
		eyeGroup.add(eye);
		const shine = new THREE.Mesh(shineGeo, shineMat);
		shine.position.set(0.022, 0.03, 0.045);
		eyeGroup.add(shine);
		head.add(eyeGroup);
		eyes.push(eyeGroup);
	}
	track(eyeGeo);
	track(shineGeo);

	// Cheeks: two soft pink discs that give the face its friendliness.
	const cheekGeo = new THREE.SphereGeometry(0.06, 14, 10);
	for (const x of [-0.21, 0.21]) {
		const cheek = new THREE.Mesh(cheekGeo, cheekMat);
		cheek.position.set(x, -0.035, 0.215);
		cheek.scale.set(1, 0.7, 0.45);
		head.add(cheek);
	}
	track(cheekGeo);

	// --- Ears -------------------------------------------------------------
	// Pivot groups at the base of each ear, so the controller can flop them.
	const leftEar = makeEar(-1, fur, innerEar, track, trackMat);
	const rightEar = makeEar(1, fur, innerEar, track, trackMat);
	head.add(leftEar);
	head.add(rightEar);

	// --- Arms -------------------------------------------------------------
	const leftArm = makeArm(-1, fur, track, trackMat);
	const rightArm = makeArm(1, fur, track, trackMat);
	body.add(leftArm);
	body.add(rightArm);

	// --- Legs / feet ------------------------------------------------------
	// Short stubby legs with a rounded foot: the hop's contact points.
	const leftLeg = makeLeg(-1, furShade, footMat, track, trackMat);
	const rightLeg = makeLeg(1, furShade, footMat, track, trackMat);
	body.add(leftLeg);
	body.add(rightLeg);

	// --- Tail -------------------------------------------------------------
	// On a pivot so the controller can wag it.
	const tail = new THREE.Group();
	tail.position.set(0, 0.34, -0.31);
	const tailGeo = new THREE.SphereGeometry(0.1, 14, 10);
	const tailMesh = new THREE.Mesh(tailGeo, bellyMat);
	// A fluffy tail this size is part of her silhouette, so it throws a shadow too.
	tailMesh.castShadow = true;
	tail.add(tailMesh);
	body.add(tail);
	track(tailGeo);

	// --- Landing dust -----------------------------------------------------
	// A flat ring that is invisible until a hop lands. Cheap: one tiny mesh.
	const dustGeo = new THREE.RingGeometry(0.18, 0.32, 20);
	dustGeo.rotateX(-Math.PI / 2);
	const dustMat = new THREE.MeshBasicMaterial({
		color: 0xffffff,
		transparent: true,
		opacity: 0,
		depthWrite: false
	});
	const dust = new THREE.Mesh(dustGeo, dustMat);
	dust.position.y = 0.02;
	dust.visible = false;
	root.add(dust);
	track(dustGeo);
	trackMat(dustMat);

	// --- Footstep dust ----------------------------------------------------
	// A smaller ring for the puffs behind her feet while running.
	const footDustGeo = new THREE.RingGeometry(0.1, 0.2, 16);
	footDustGeo.rotateX(-Math.PI / 2);
	const footDustMat = new THREE.MeshBasicMaterial({
		color: 0xffffff,
		transparent: true,
		opacity: 0,
		depthWrite: false
	});
	const footDust = new THREE.Mesh(footDustGeo, footDustMat);
	footDust.position.y = 0.018;
	footDust.visible = false;
	root.add(footDust);
	track(footDustGeo);
	trackMat(footDustMat);

	// --- Celebration sparkles ---------------------------------------------
	// Twelve tiny octahedra in one instanced mesh: a burst of stars that flies
	// out and fades while she celebrates. No texture, no per-star draw call.
	const sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
	const sparkleMat = new THREE.MeshBasicMaterial({
		color: 0xfff2a8,
		transparent: true,
		opacity: 0,
		depthWrite: false
	});
	const sparkles = new THREE.InstancedMesh(sparkleGeo, sparkleMat, 12);
	sparkles.frustumCulled = false;
	sparkles.visible = false;
	root.add(sparkles);
	track(sparkleGeo);
	trackMat(sparkleMat);

	// --- Ground shadow ----------------------------------------------------
	// A soft disc under the bunny, kept even when real shadows are off, so
	// Bubu never floats.
	const shadowGeo = new THREE.CircleGeometry(0.42, 24);
	shadowGeo.rotateX(-Math.PI / 2);
	// Feathered, not a flat coin: see `softShadow.ts`.
	const shadowTex = softShadowTexture();
	const shadowMat = new THREE.MeshBasicMaterial({
		map: shadowTex,
		color: 0x000000,
		transparent: true,
		opacity: 0.16,
		depthWrite: false
	});
	const shadow = new THREE.Mesh(shadowGeo, shadowMat);
	shadow.position.y = 0.015;
	root.add(shadow);
	track(shadowGeo);
	trackMat(shadowMat);
	if (shadowTex) disposables.push(shadowTex);

	return {
		rig: {
			root,
			body,
			head,
			leftEar,
			rightEar,
			leftArm,
			rightArm,
			leftLeg,
			rightLeg,
			leftEye: eyes[0],
			rightEye: eyes[1],
			tail,
			mouth,
			dust,
			footDust,
			sparkles,
			shadow
		},
		dispose: () => {
			for (const d of disposables) d.dispose();
			root.clear();
		}
	};
}

function makeEar(
	side: 1 | -1,
	fur: THREE.Material,
	inner: THREE.Material,
	track: (g: THREE.BufferGeometry) => void,
	_trackMat: (m: THREE.Material) => void
): THREE.Group {
	const pivot = new THREE.Group();
	// Ears rise from the top of the skull, tilted slightly outwards.
	pivot.position.set(side * 0.13, 0.22, -0.02);
	pivot.rotation.z = side * 0.16;

	// Outer ear: a capsule stretched long and flattened front-to-back.
	const outerGeo = new THREE.CapsuleGeometry(0.085, 0.34, 8, 14);
	const outer = new THREE.Mesh(outerGeo, fur);
	outer.position.y = 0.22;
	outer.scale.set(1, 1, 0.62);
	outer.castShadow = true;
	pivot.add(outer);
	track(outerGeo);

	// Inner ear: inset and pushed forward so it is visible from the front.
	const innerGeo = new THREE.CapsuleGeometry(0.052, 0.3, 8, 12);
	const innerMesh = new THREE.Mesh(innerGeo, inner);
	innerMesh.position.set(0, 0.23, 0.038);
	innerMesh.scale.set(1, 1, 0.35);
	pivot.add(innerMesh);
	track(innerGeo);

	return pivot;
}

function makeArm(
	side: 1 | -1,
	fur: THREE.Material,
	track: (g: THREE.BufferGeometry) => void,
	_trackMat: (m: THREE.Material) => void
): THREE.Group {
	const pivot = new THREE.Group();
	pivot.position.set(side * 0.3, 0.55, 0.02);
	pivot.rotation.z = side * 0.28;

	const armGeo = new THREE.CapsuleGeometry(0.075, 0.2, 8, 12);
	const arm = new THREE.Mesh(armGeo, fur);
	arm.position.y = -0.12;
	arm.scale.set(1, 1, 0.9);
	arm.castShadow = true;
	pivot.add(arm);
	track(armGeo);

	// Paw.
	const pawGeo = new THREE.SphereGeometry(0.078, 14, 10);
	const paw = new THREE.Mesh(pawGeo, fur);
	paw.position.y = -0.235;
	pivot.add(paw);
	track(pawGeo);

	return pivot;
}

function makeLeg(
	side: 1 | -1,
	legMat: THREE.Material,
	footMat: THREE.Material,
	track: (g: THREE.BufferGeometry) => void,
	_trackMat: (m: THREE.Material) => void
): THREE.Group {
	const pivot = new THREE.Group();
	pivot.position.set(side * 0.15, 0.26, 0);

	const legGeo = new THREE.CapsuleGeometry(0.088, 0.1, 8, 12);
	const leg = new THREE.Mesh(legGeo, legMat);
	leg.position.y = -0.08;
	leg.castShadow = true;
	pivot.add(leg);
	track(legGeo);

	// Foot: a flattened sphere reaching forward, which is what a hop lands on.
	const footGeo = new THREE.SphereGeometry(0.105, 16, 12);
	const foot = new THREE.Mesh(footGeo, footMat);
	foot.position.set(0, -0.16, 0.06);
	foot.scale.set(1.0, 0.6, 1.38);
	foot.castShadow = true;
	pivot.add(foot);
	track(footGeo);

	return pivot;
}
