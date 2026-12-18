import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Bloom is the one post effect that pays for itself here: the sun disc, the
 * white clouds and the sparkles on the apple halo are the only things the
 * child's eye should squint at. Strength is deliberately weak so the pastel
 * palette keeps its flat, printed-picture look.
 */
const BLOOM = { strength: 0.25, radius: 0.35, threshold: 0.9 };

/**
 * Owns the renderer, scene and camera resize policy.
 *
 * The renderer is created defensively: a device without WebGL gets a typed
 * error the loader can show as a friendly message instead of a blank canvas.
 */
export class SceneManager {
	readonly renderer: THREE.WebGLRenderer;
	readonly scene: THREE.Scene;
	private canvas: HTMLCanvasElement;
	/** Built lazily on the first render, once a camera exists. */
	private composer: EffectComposer | null = null;
	private composerTried = false;

	constructor(canvas: HTMLCanvasElement) {
		this.canvas = canvas;

		let renderer: THREE.WebGLRenderer;
		try {
			renderer = new THREE.WebGLRenderer({
				canvas,
				antialias: true,
				alpha: false,
				powerPreference: 'high-performance'
			});
		} catch (err) {
			const detail = err instanceof Error ? err.message : String(err);
			throw new Error(`WebGL tidak tersedia di browser ini. (${detail})`);
		}

		// Adaptive pixel ratio: full DPR on desktop, capped harder on small
		// screens where the fill rate is the thing that costs frames.
		renderer.setPixelRatio(this.targetPixelRatio());
		renderer.outputColorSpace = THREE.SRGBColorSpace;
		renderer.toneMapping = THREE.ACESFilmicToneMapping;
		renderer.toneMappingExposure = 1.12;
		renderer.shadowMap.enabled = this.shadowsAllowed();
		// r186 removed PCFSoftShadowMap (it warned and fell back to this); use the
		// remaining PCF filter explicitly so no console warning is logged.
		renderer.shadowMap.type = THREE.PCFShadowMap;

		this.renderer = renderer;

		this.scene = new THREE.Scene();
		// A soft sky-blue fog ties the far edge of the island into the sky
		// instead of leaving a hard line where the ground plane stops.
		this.scene.fog = new THREE.Fog(0xcfe9ff, 40, 110);

		// Image-based lighting. `RoomEnvironment` ships inside three, so nothing
		// is downloaded: it is baked once into a PMREM cube and used as
		// `scene.environment`, which gives the matte pastel materials a soft
		// ambient reflection instead of one flat blue from the hemisphere light.
		// The intensity stays low so the cartoon look survives.
		const pmrem = new THREE.PMREMGenerator(renderer);
		const room = new RoomEnvironment();
		this.scene.environment = pmrem.fromScene(room).texture;
		this.scene.environmentIntensity = 0.45;
		room.dispose();
		// The generator's own memory goes now; the cube it produced is used
		// until dispose() below.
		pmrem.dispose();

		this.resize();
	}

	/** Cap the device pixel ratio by screen size, to protect frame rate. */
	private targetPixelRatio(): number {
		if (typeof window === 'undefined') return 1;
		const dpr = window.devicePixelRatio || 1;
		const small = Math.min(window.innerWidth, window.innerHeight) < 700;
		return Math.min(dpr, small ? 1.5 : 2);
	}

	/** Shadows are skipped on very small screens, where they are the most expensive. */
	private shadowsAllowed(): boolean {
		if (typeof window === 'undefined') return false;
		return Math.min(window.innerWidth, window.innerHeight) >= 420;
	}

	resize(): void {
		const width = this.canvas.clientWidth || window.innerWidth;
		const height = this.canvas.clientHeight || window.innerHeight;
		this.renderer.setPixelRatio(this.targetPixelRatio());
		this.renderer.setSize(width, height, false);
		if (this.composer) {
			this.composer.setPixelRatio(this.targetPixelRatio());
			this.composer.setSize(width, height);
		}
	}

	/**
	 * Software rasterisers (SwiftShader, llvmpipe, Microsoft Basic Render) run
	 * the bloom chain at a couple of frames per second; they get the plain
	 * forward render instead.
	 */
	private isSoftwareRenderer(): boolean {
		const gl = this.renderer.getContext();
		const ext = gl.getExtension('WEBGL_debug_renderer_info');
		const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
		return /swiftshader|llvmpipe|software|basic render/i.test(name);
	}

	/**
	 * The render composer is created on the first frame, because a RenderPass
	 * needs the camera the game builds after the scene. Only large screens get
	 * it: on a phone the extra full-screen passes cost more frames than the
	 * glow is worth.
	 */
	private makeComposer(camera: THREE.Camera): EffectComposer | null {
		if (typeof window === 'undefined') return null;
		if (Math.min(window.innerWidth, window.innerHeight) < 700) return null;
		if (this.isSoftwareRenderer()) return null;

		const width = this.canvas.clientWidth || window.innerWidth;
		const height = this.canvas.clientHeight || window.innerHeight;
		// Half-float keeps the highlights above 1.0 that the bloom pass needs;
		// the multisampled target keeps the edges as clean as `antialias` did.
		const target = new THREE.WebGLRenderTarget(width, height, {
			type: THREE.HalfFloatType,
			samples: 4
		});
		const composer = new EffectComposer(this.renderer, target);
		composer.setPixelRatio(this.targetPixelRatio());
		composer.setSize(width, height);
		composer.addPass(new RenderPass(this.scene, camera));
		composer.addPass(
			new UnrealBloomPass(
				new THREE.Vector2(width, height),
				BLOOM.strength,
				BLOOM.radius,
				BLOOM.threshold
			)
		);
		// OutputPass applies the renderer's own tone mapping and colour space,
		// so the picture matches what the direct path produced.
		composer.addPass(new OutputPass());
		return composer;
	}

	/** Current drawable aspect ratio. */
	get aspect(): number {
		const w = this.canvas.clientWidth || window.innerWidth;
		const h = this.canvas.clientHeight || window.innerHeight;
		return w / Math.max(1, h);
	}

	render(camera: THREE.Camera): void {
		if (!this.composer && !this.composerTried) {
			this.composerTried = true;
			this.composer = this.makeComposer(camera);
		}
		if (this.composer) {
			this.composer.render();
			return;
		}
		this.renderer.render(this.scene, camera);
	}

	dispose(): void {
		this.composer?.dispose();
		this.composer = null;
		this.renderer.dispose();
		// Release the GL context explicitly: on mobile, leaking contexts across
		// navigations eventually stops new ones from being created.
		this.renderer.forceContextLoss();
		// The PMREM cube belongs to us, so we free it too.
		this.scene.environment?.dispose();
		this.scene.environment = null;
		this.scene.clear();
	}
}
