// Takes small pictures of vehicles, like Kenney's own previews, for those a child has painted.

import * as THREE from 'three';

const SIZE = 128;                        // twice as sharp as it is shown

export class Studio {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(SIZE, SIZE, false);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c0d8, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-1, 3, 2);
    this.scene.add(sun);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 4);
    this.camera.position.set(1, 1, 1);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
  }

  /** Takes a picture that these shapes just fill, then forgets them. Returns its address. */
  take(shapes) {
    const { camera } = this;
    const corner = new THREE.Vector3();
    const box = new THREE.Box3();
    for (const { geometry: { attributes: { position } } } of shapes) {
      for (let i = 0; i < position.count; i++) box.expandByPoint(corner.fromBufferAttribute(position, i).applyMatrix4(camera.matrixWorldInverse));
    }
    const middle = box.getCenter(new THREE.Vector3());
    const reach = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) * 0.52;
    Object.assign(camera, { left: middle.x - reach, right: middle.x + reach, bottom: middle.y - reach, top: middle.y + reach });
    camera.updateProjectionMatrix();
    this.scene.add(...shapes);
    this.renderer.render(this.scene, camera);
    const address = this.renderer.domElement.toDataURL();   // straight away, as the canvas is soon cleared
    for (const shape of shapes) {
      this.scene.remove(shape);
      shape.geometry.dispose();
      shape.material.dispose();
    }
    return address;
  }
}
