import * as THREE from 'three';

/**
 * The blob shadow under a character.
 *
 * A real shadow map covers the character when shadows are on, but this disc is
 * what keeps them grounded on a small phone or a software renderer, where the
 * shadow map is switched off. It is drawn here rather than downloaded: a flat
 * black circle reads as a hole cut in the grass, a feathered one reads as
 * contact. Returns `null` outside the browser, where the tests build the rig in
 * Node and the plain disc is good enough.
 */
export function softShadowTexture(): THREE.CanvasTexture | null {
	if (typeof document === 'undefined') return null;
	const size = 128;
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const r = size / 2;
	const grad = ctx.createRadialGradient(r, r, 0, r, r, r);
	grad.addColorStop(0, 'rgba(0,0,0,1)');
	grad.addColorStop(0.45, 'rgba(0,0,0,0.55)');
	grad.addColorStop(1, 'rgba(0,0,0,0)');
	ctx.fillStyle = grad;
	ctx.fillRect(0, 0, size, size);
	const tex = new THREE.CanvasTexture(canvas);
	tex.colorSpace = THREE.SRGBColorSpace;
	return tex;
}