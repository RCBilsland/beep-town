// The rear view mirror in the driver's view. The road behind is drawn in a corner of the canvas and copied
// on to the glass, before the main picture is drawn over it. This way every material is used just as it is,
// with nothing new to prepare, which would freeze the picture for a moment.

import * as THREE from 'three';

/** The glass in the saloon's model: half its width, half its height, and just in front of its middle. */
const GLASS = { half: [0.0108, 0.0022], at: [0, 0.141, 0.0216] };
const SHAPE = GLASS.half[0] / GLASS.half[1];
const FOV = 14;                          // from top to bottom, in degrees. It is about 62 across
/** How far down a mirror at this height looks, so that the road shows but the horizon does too. */
const tip = (height) => Math.min(0.11, Math.atan(height / 1.1) - 0.078);
const SEE = 9;                           // as far as it shows, in squares

/** Where its casing is in the model, and how far that is in front of the driver's eye. */
const CASING = { half: 0.012, low: 0.1375, back: 0.0215, front: 0.0247, away: 0.0388 };

/** Takes the mirror out of the model's interior, so that it can move. */
export function takeMirror(mesh) {
  const at = mesh.geometry.attributes.position;
  const inCasing = (i) => at.getY(i) > CASING.low && Math.abs(at.getX(i)) < CASING.half + 0.0005 && at.getZ(i) > CASING.back && at.getZ(i) < CASING.front;
  const rest = [];
  const casing = [];
  const { array } = mesh.geometry.index;
  for (let i = 0; i < array.length; i += 3) (inCasing(array[i]) ? casing : rest).push(array[i], array[i + 1], array[i + 2]);
  return [rest, casing].map((index) => {
    const geometry = mesh.geometry.clone();
    geometry.setIndex(index);
    return new THREE.Mesh(geometry, mesh.material);
  });
}

export class Mirror {
  constructor(better) {
    this.width = better ? 512 : 256;
    this.height = Math.round(this.width / SHAPE);
    this.texture = new THREE.FramebufferTexture(this.width, this.height);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.camera = new THREE.PerspectiveCamera(FOV, SHAPE, 0.02, SEE);
    this.camera.rotation.order = 'YXZ';
    this.fog = new THREE.Fog(0, SEE * 0.5, SEE * 0.95);
    // the colours are copied from the screen, so they are shown as they are
    this.glass = new THREE.Mesh(new THREE.PlaneGeometry(GLASS.half[0] * 2, GLASS.half[1] * 2), new THREE.ShaderMaterial({
      uniforms: { picture: { value: this.texture }, flip: { value: 1 }, part: { value: 1 } },
      vertexShader: `uniform float flip; varying vec2 at;
        void main() { at = vec2(0.5 + (uv.x - 0.5) * flip, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D picture; uniform float part; varying vec2 at;
        void main() { gl_FragColor = vec4(texture2D(picture, at * part).rgb, 1.0); }`,
      side: THREE.DoubleSide,
    }));
    this.glass.position.set(...GLASS.at);
    this.odd = false;
  }

  /** Moves a car's mirror towards the driver if the picture is too narrow to show it in the middle of the car. */
  place(casing, eye, view) {
    const across = Math.tan(THREE.MathUtils.degToRad(view.fov / 2)) * view.aspect * CASING.away;
    const reach = Math.max(0, across - CASING.half - 0.001);
    casing.position.x = eye.x + THREE.MathUtils.clamp(-eye.x, -reach, reach);
  }

  /** Draws what is behind a car. root is the whole car, and casing is its mirror. */
  draw(renderer, scene, root, casing, flip) {
    if (this.glass.parent !== casing) {
      casing.add(this.glass);
      this.odd = false;
    }
    this.odd = !this.odd;
    if (!this.odd) return;               // every second picture is enough
    const { camera } = this;
    const { uniforms } = this.glass.material;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const part = Math.min(1, size.x / this.width, size.y / this.height);   // less on a very small canvas
    const [width, height] = [this.width * part, this.height * part];
    uniforms.part.value = part;

    root.updateMatrixWorld(true);
    // left and right swap, as in a real mirror. The world is mirrored already when driving on the right
    uniforms.flip.value = flip;
    this.glass.getWorldPosition(camera.position);
    camera.rotation.set(root.rotation.x - tip(camera.position.y - root.position.y), root.rotation.y * flip, 0);

    const ratio = renderer.getPixelRatio();
    const { fog } = scene;
    const { autoUpdate } = renderer.shadowMap;
    this.fog.color.copy(fog.color);
    scene.fog = this.fog;
    root.visible = false;                // or the seats and roof would hide the road
    renderer.shadowMap.autoUpdate = false;
    renderer.setViewport(0, 0, width / ratio, height / ratio);
    renderer.setScissor(0, 0, width / ratio, height / ratio);
    renderer.setScissorTest(true);
    renderer.render(scene, camera);
    renderer.copyFramebufferToTexture(this.texture);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x / ratio, size.y / ratio);
    renderer.shadowMap.autoUpdate = autoUpdate;
    root.visible = true;
    scene.fog = fog;
  }
}
