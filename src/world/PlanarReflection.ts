import * as THREE from 'three';

/**
 * A mirror image of the scene in the plane y = 0, rendered to a texture each frame so the
 * plaza floor can show the Nexus, the skyline and the lights standing in it.
 *
 * The texture keeps mipmaps: a rougher patch of floor samples a blurrier level, which reads
 * as a honed stone surface rather than a mirror. Nothing here is baked; it follows whatever
 * the world is doing.
 */
export class PlanarReflection {
  readonly target: THREE.WebGLRenderTarget;
  /** Projects a world position into the reflection texture. */
  readonly textureMatrix = new THREE.Matrix4();
  /** 0 disables the pass entirely; otherwise the fraction of the screen resolution to render at. */
  scale = 0.5;

  private camera = new THREE.PerspectiveCamera();
  private plane = new THREE.Plane();
  private readonly normal = new THREE.Vector3(0, 1, 0);
  private readonly origin = new THREE.Vector3(0, 0, 0);
  private camPos = new THREE.Vector3();
  private rotation = new THREE.Matrix4();
  private lookAt = new THREE.Vector3();
  private view = new THREE.Vector3();
  private targetPos = new THREE.Vector3();
  private clipPlane = new THREE.Vector4();
  private q = new THREE.Vector4();
  private size = new THREE.Vector2();

  constructor() {
    this.target = new THREE.WebGLRenderTarget(256, 256, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
  }

  /**
   * Renders the mirrored view. `hidden` are objects that must not appear in it
   * (the reflecting floor itself, above all). Returns false when nothing was drawn.
   */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, hidden: THREE.Object3D[]): boolean {
    if (this.scale <= 0) return false;
    this.camPos.setFromMatrixPosition(camera.matrixWorld);
    // Below the floor there is nothing to reflect.
    if (this.camPos.y <= 0.01) return false;

    renderer.getDrawingBufferSize(this.size);
    const w = Math.max(64, Math.round(this.size.x * this.scale));
    const h = Math.max(64, Math.round(this.size.y * this.scale));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);

    // A camera mirrored in the floor, looking at the mirrored point of interest.
    this.view.subVectors(this.origin, this.camPos).reflect(this.normal).negate().add(this.origin);
    this.rotation.extractRotation(camera.matrixWorld);
    this.lookAt.set(0, 0, -1).applyMatrix4(this.rotation).add(this.camPos);
    this.targetPos.subVectors(this.origin, this.lookAt).reflect(this.normal).negate().add(this.origin);
    const v = this.camera;
    v.position.copy(this.view);
    v.up.set(0, 1, 0).applyMatrix4(this.rotation).reflect(this.normal);
    v.lookAt(this.targetPos);
    v.near = camera.near;
    v.far = camera.far;
    v.updateMatrixWorld();
    v.projectionMatrix.copy(camera.projectionMatrix);

    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.textureMatrix.multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);

    // Oblique near plane, so nothing below the floor leaks into the mirror image.
    this.plane.setFromNormalAndCoplanarPoint(this.normal, this.origin).applyMatrix4(v.matrixWorldInverse);
    this.clipPlane.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const e = v.projectionMatrix.elements;
    this.q.x = (Math.sign(this.clipPlane.x) + e[8]) / e[0];
    this.q.y = (Math.sign(this.clipPlane.y) + e[9]) / e[5];
    this.q.z = -1;
    this.q.w = (1 + e[10]) / e[14];
    this.clipPlane.multiplyScalar(2 / this.clipPlane.dot(this.q));
    e[2] = this.clipPlane.x;
    e[6] = this.clipPlane.y;
    e[10] = this.clipPlane.z + 1 - 0.003;
    e[14] = this.clipPlane.w;

    const wasVisible = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, v);
    renderer.setRenderTarget(previous);
    hidden.forEach((o, i) => (o.visible = wasVisible[i]));
    return true;
  }

  dispose(): void {
    this.target.dispose();
  }
}
