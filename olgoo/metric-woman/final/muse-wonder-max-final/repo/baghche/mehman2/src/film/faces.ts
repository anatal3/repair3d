import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Soft, friendly faces for the rigged cast.
//
// The source rigs (Quaternius modular characters, CC0) only have tiny flat
// eye blobs, so every face read as a plain geometric dummy. At spawn time we
// measure the real eye vertices, ray-cast onto the skin surface and attach
// rounded eyes (sclera / iris / pupil / catch-light / lash line), brows,
// nose, cheeks and a gentle smile to the Head bone. They follow every
// animation clip, blink, and are only built for close-up (non-crowd) actors.
// ---------------------------------------------------------------------------

export interface FaceRig {
  eyes: THREE.Object3D[];
  mouth: THREE.Object3D;
}

const _ray = new THREE.Raycaster();
const _tmp = new THREE.Vector3();

const sphere = (mat: THREE.Material, sx: number, sy: number, sz: number, seg = 14) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.max(8, seg - 4)), mat);
  m.scale.set(sx, sy, sz);
  return m;
};

export function buildFace(
  body: THREE.Object3D,
  head: THREE.Object3D,
  o: { skin: string; iris: string; hair: string; female: boolean; child: boolean; hasBrows: boolean },
): FaceRig | null {
  body.updateWorldMatrix(true, false);
  body.updateMatrixWorld(true); // SkinnedMesh must refresh its bindMatrixInverse after any scaling
  const eyeMeshes: THREE.SkinnedMesh[] = [];
  const skinMeshes: THREE.Mesh[] = [];
  body.traverse((n) => {
    const m = n as THREE.SkinnedMesh;
    if (!m.isMesh) return;
    const name = (m.material as THREE.Material).name;
    if (name === 'Eyes') eyeMeshes.push(m);
    else if (name === 'Skin') skinMeshes.push(m);
  });
  if (!eyeMeshes.length || !skinMeshes.length) return null;
  for (const m of [...eyeMeshes, ...skinMeshes]) {
    (m as THREE.SkinnedMesh).skeleton?.update();
    m.geometry.computeBoundingSphere();
  }

  // --- world-space eye vertices -------------------------------------------
  const pts: THREE.Vector3[] = [];
  for (const m of eyeMeshes) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      _tmp.set(p.getX(i), p.getY(i), p.getZ(i));
      if (m.isSkinnedMesh) m.applyBoneTransform(i, _tmp);
      pts.push(_tmp.clone().applyMatrix4(m.matrixWorld));
    }
  }
  if (pts.length < 4) return null;

  const bq = body.getWorldQuaternion(new THREE.Quaternion());
  let fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(bq);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(bq);
  let right = new THREE.Vector3().crossVectors(up, fwd).normalize();

  const centre = pts.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
  const cast = (from: THREE.Vector3, dir: THREE.Vector3, far: number) => {
    _ray.set(from, dir.clone().normalize());
    _ray.near = 0;
    _ray.far = far;
    const hit = _ray.intersectObjects(skinMeshes, false)[0];
    return hit ? hit.point.clone() : null;
  };

  // Work out which way the face looks: the eyes sit in front of the centroid of the surrounding head skin.
  const near = new THREE.Vector3();
  let nCount = 0;
  for (const m of skinMeshes as THREE.SkinnedMesh[]) {
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      _tmp.set(p.getX(i), p.getY(i), p.getZ(i));
      if (m.isSkinnedMesh) m.applyBoneTransform(i, _tmp);
      _tmp.applyMatrix4(m.matrixWorld);
      if (_tmp.distanceToSquared(centre) < 0.14 * 0.14) {
        near.add(_tmp);
        nCount++;
      }
    }
  }
  const reach = 0.5;
  if (nCount > 10) {
    near.multiplyScalar(1 / nCount);
    if (centre.clone().sub(near).dot(fwd) < 0) {
      fwd = fwd.negate();
      right = right.negate();
    }
  }

  // --- split the two eyes --------------------------------------------------
  const sides: THREE.Vector3[][] = [[], []];
  for (const p of pts) sides[p.clone().sub(centre).dot(right) > 0 ? 0 : 1].push(p);
  if (!sides[0].length || !sides[1].length) return null;
  const eyeInfo = sides.map((list) => {
    const c = list.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / list.length);
    let minR = Infinity;
    let maxR = -Infinity;
    for (const p of list) {
      const r = p.clone().sub(c).dot(right);
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
    }
    return { c, halfW: (maxR - minR) / 2 };
  });
  const u = eyeInfo[0].c.distanceTo(eyeInfo[1].c); // inter-eye distance = unit of the face
  if (u < 1e-4) return null;
  const a = THREE.MathUtils.clamp(eyeInfo[0].halfW * 1.5, u * 0.15, u * 0.25) * (o.child ? 1.12 : 0.88);

  // --- helpers to move world-space layout into the head bone -------------
  const hs = head.getWorldScale(new THREE.Vector3()).x || 1;
  const hq = head.getWorldQuaternion(new THREE.Quaternion()).invert();
  const dir = (v: THREE.Vector3) => v.clone().applyQuaternion(hq).normalize();
  const basis = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir(right), dir(up), dir(fwd)));
  const pos = (p: THREE.Vector3) => head.worldToLocal(p.clone()).multiplyScalar(hs);

  const face = new THREE.Group();
  face.name = 'FaceRig';
  face.scale.setScalar(1 / hs);
  head.add(face);

  const place = (obj: THREE.Object3D, p: THREE.Vector3) => {
    const g = new THREE.Group();
    g.position.copy(pos(p));
    g.quaternion.copy(basis);
    g.add(obj);
    face.add(g);
    return g;
  };

  const skinCol = new THREE.Color(o.skin);
  const surf = (p: THREE.Vector3) => cast(p.clone().addScaledVector(fwd, reach), fwd.clone().negate(), reach * 3) ?? p;

  const mScl = new THREE.MeshStandardMaterial({ color: '#f7f4ee', roughness: 0.22 });
  const mIris = new THREE.MeshStandardMaterial({ color: o.iris, roughness: 0.28 });
  const mPupil = new THREE.MeshStandardMaterial({ color: '#0a0807', roughness: 0.2 });
  const mShine = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const mLash = new THREE.MeshStandardMaterial({ color: o.female ? '#17100c' : '#21170f', roughness: 0.7 });
  const mBrow = new THREE.MeshStandardMaterial({ color: o.hair, roughness: 0.8 });
  const mNose = new THREE.MeshStandardMaterial({ color: skinCol.clone().lerp(new THREE.Color('#c9706a'), 0.12), roughness: 0.55 });
  const mMouth = new THREE.MeshStandardMaterial({ color: '#a24b55', roughness: 0.5 });
  const mCheek = new THREE.MeshBasicMaterial({
    color: '#f08a7c', transparent: true, opacity: o.child ? 0.34 : 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  });

  const eyes: THREE.Object3D[] = [];

  for (const e of eyeInfo) {
    const P = surf(e.c);
    const g = new THREE.Group();
    const sc = sphere(mScl, a, a * 1.04, a * 0.42, 18);
    sc.position.z = -a * 0.14;
    const iris = sphere(mIris, a * 0.64, a * 0.64, a * 0.4, 16);
    iris.position.z = a * 0.1;
    const pupil = sphere(mPupil, a * 0.3, a * 0.3, a * 0.2, 12);
    pupil.position.z = a * 0.36;
    const shine = sphere(mShine, a * 0.12, a * 0.12, a * 0.08, 8);
    shine.position.set(a * 0.2, a * 0.22, a * 0.5);
    const shine2 = sphere(mShine, a * 0.06, a * 0.06, a * 0.05, 6);
    shine2.position.set(-a * 0.18, -a * 0.2, a * 0.46);
    // Soft upper lash line
    const lash = new THREE.Mesh(new THREE.TorusGeometry(a * 1.0, a * (o.female ? 0.13 : 0.1), 6, 18, Math.PI), mLash);
    lash.position.set(0, a * 0.12, a * 0.12);
    lash.scale.set(1, 0.82, 0.6);
    g.add(sc, iris, pupil, shine, shine2, lash);
    eyes.push(place(g, P));

    if (!o.hasBrows) {
      const brow = new THREE.Mesh(new THREE.TorusGeometry(a * 1.05, a * 0.14, 5, 12, Math.PI * 0.62), mBrow);
      brow.rotation.z = Math.PI * 0.19;
      brow.position.set(0, a * 1.35, a * 0.05);
      brow.scale.set(1, 0.35, 0.8);
      place(brow, P);
    }
  }

  const mid = eyeInfo[0].c.clone().add(eyeInfo[1].c).multiplyScalar(0.5);

  // Nose
  const nose = sphere(mNose, u * 0.12, u * 0.1, u * 0.12, 12);
  nose.position.z = u * 0.04;
  place(nose, surf(mid.clone().addScaledVector(up, -u * 0.48)));

  // Cheeks
  for (const e of eyeInfo) {
    const side = e.c.clone().sub(mid).dot(right) > 0 ? 1 : -1;
    const cP = surf(e.c.clone().addScaledVector(up, -u * 0.66).addScaledVector(right, side * u * 0.1));
    const cheek = new THREE.Mesh(new THREE.CircleGeometry(u * 0.2, 16), mCheek);
    cheek.position.z = u * 0.012;
    cheek.scale.set(1, 0.72, 1);
    place(cheek, cP);
  }

  // Gentle smile
  const mouthG = new THREE.Group();
  const arcLen = Math.PI * (o.child ? 0.82 : 0.7);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(u * 0.2, u * 0.03, 6, 18, arcLen), mMouth);
  smile.rotation.z = Math.PI + (Math.PI - arcLen) / 2;
  smile.position.set(0, u * 0.1, u * 0.015);
  smile.scale.set(1, 0.7, 0.7);
  mouthG.add(smile);
  const mouth = place(mouthG, surf(mid.clone().addScaledVector(up, -u * 1.0)));

  return { eyes, mouth };
}

/** Called once per frame per actor: natural blinking and a breathing smile. */
export function animateFace(rig: FaceRig, t: number, phase: number) {
  const cycle = 3.6 + (phase % 1.9);
  const k = (t + phase) % cycle;
  const blinkDur = 0.17;
  const open = k < blinkDur ? Math.abs(k / blinkDur - 0.5) * 2 : 1;
  for (const e of rig.eyes) e.scale.y = Math.max(0.08, open);
  rig.mouth.scale.set(1, 1 + Math.sin(t * 0.8 + phase) * 0.07, 1);
}
