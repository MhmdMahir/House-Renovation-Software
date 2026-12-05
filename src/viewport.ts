import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { center, degree, isArchitecture, point, rooms, spawn, type Entity, type Vector } from './scene';
import { disposeMesh, makeMesh } from './meshes';

export type View = '3d' | '2d' | 'walk';
export type Tool = 'select' | 'move' | 'rotate' | 'scale' | 'measure';
export type CameraPose = { view: View; position: Vector; target: Vector; zoom: number; rotation: Vector };
export type RenderSettings = {
  selection: string[];
  tool: Tool;
  grid: boolean;
  snap: boolean;
  snapToWall: boolean;
  collision: boolean;
  surface: boolean;
  cutaway: boolean;
  labels: boolean;
  night: boolean;
  roomMode: boolean;
  compare: 'slider' | 'side' | null;
  split: number;
};
type Callbacks = {
  select: (id: string | null, extend: boolean) => void;
  room: (id: string) => void;
  transform: (updates: Record<string, Partial<Entity>>) => void;
  measure: (distance: number | null) => void;
  locked: (locked: boolean) => void;
  message: (value: string) => void;
};

function world(environment: T.Texture) {
  const scene = new T.Scene();
  scene.environment = environment;
  const building = new T.Group();
  scene.add(building);
  const fill = new T.HemisphereLight('#fffcf4', '#b8a2ab', 2.4);
  const sun = new T.DirectionalLight('#fff2de', 2.35);
  sun.position.set(3.0, 13, 4.0);
  sun.target.position.set(...center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 });
  sun.shadow.normalBias = .027;
  sun.shadow.bias = -.00022;
  sun.shadow.radius = 3;
  const side = new T.DirectionalLight('#e3e7ff', .48);
  side.position.set(8, 6, -13);
  const windowBounce = new T.PointLight('#f7f0df', 14, 8, 2);
  windowBounce.position.set(8.84, 1.82, -8.31);
  scene.add(fill, sun, sun.target, side, windowBounce);
  const ground = new T.Mesh(new T.PlaneGeometry(160, 160), new T.ShadowMaterial({ opacity: .22, depthWrite: false }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.154;
  ground.receiveShadow = true;
  ground.renderOrder = -1;
  scene.add(ground);
  return { scene, building, ground, sun, fill, side, windowBounce, planes: new Map<string, T.Plane>(), entries: new Map<string, { mesh: T.Group; signature: string }>() };
}

type World = ReturnType<typeof world>;
const setPose = (object: T.Object3D, item: Entity) => {
  object.position.set(...item.position);
  object.rotation.set(...item.rotation.map(value => value * degree) as Vector);
  object.scale.setScalar(1);
  object.visible = !item.hidden;
  for (const child of object.children) {
    if (child.userData.visualOnly) child.visible = Math.abs(item.position[1]) < .02 && Math.abs(item.rotation[0]) + Math.abs(item.rotation[2]) < .1;
  }
};

export function createViewport(host: HTMLDivElement, labelHost: HTMLDivElement, stage: HTMLElement, callbacks: Callbacks) {
  const scaleBar = stage.style;
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.localClippingEnabled = true;
  renderer.domElement.setAttribute('aria-label', 'Interactive apartment model');
  host.appendChild(renderer.domElement);
  const pmrem = new T.PMREMGenerator(renderer);
  const roomEnvironment = new RoomEnvironment();
  const environment = pmrem.fromScene(roomEnvironment, .03);
  roomEnvironment.dispose();
  pmrem.dispose();
  const current = world(environment.texture);
  let baseline: World | null = null;
  let originals: readonly Entity[] = [];
  let comparisonEntities: readonly Entity[] = [];
  let comparisonNight = false;
  const ortho = new T.OrthographicCamera(-9, 9, 7, -7, .025, 130);
  const firstPerson = new T.PerspectiveCamera(63, 1, .03, 120);
  let view: View = '3d';
  const orbit = new OrbitControls(ortho, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = .16;
  orbit.maxPolarAngle = Math.PI / 2 - .015;
  orbit.minZoom = .34;
  orbit.maxZoom = 7;
  orbit.zoomToCursor = true;
  orbit.panSpeed = .85;
  const walk = new PointerLockControls(firstPerson, renderer.domElement);
  walk.pointerSpeed = .8;
  const transform = new TransformControls(ortho, renderer.domElement);
  transform.setSize(.73);
  transform.getHelper().traverse(obj => { obj.renderOrder = 20; });
  current.scene.add(transform.getHelper());
  const frame = new T.Box3();
  const selectionBox = new T.Box3Helper(frame, '#e77948');
  selectionBox.visible = false;
  (selectionBox.material as T.LineBasicMaterial).depthTest = false;
  selectionBox.renderOrder = 19;
  current.scene.add(selectionBox);
  const measuring = new T.Group();
  current.scene.add(measuring);
  const tags = rooms.map(room => {
    const tag = document.createElement('span');
    tag.className = 'room-tag';
    tag.textContent = room.short;
    tag.dataset.room = room.id;
    labelHost.appendChild(tag);
    return { tag, anchor: new T.Vector3(...point(...room.anchor)) };
  });
  let settings: RenderSettings = {
    selection: [], tool: 'select', grid: true, snap: true, snapToWall: false, collision: false, surface: false, cutaway: true,
    labels: true, night: false, roomMode: false, compare: null, split: .5,
  };
  let entities: readonly Entity[] = [];
  let byId = new Map<string, Entity>();
  const keys = new Set<string>();
  let width = 0, height = 0, dirty = true;
  let draggingStarting = false;
  let startMatrix: T.Matrix4 | null = null;
  let captured: [string, T.Matrix4][] = [];
  let measured: T.Vector3[] = [];
  let disposed = false;
  const request = () => { dirty = true; };

  function sync(world: World, items: readonly Entity[]) {
    const lookup = new Map(items.map(item => [item.id, item]));
    for (const [id, entry] of world.entries) {
      if (lookup.has(id)) continue;
      entry.mesh.removeFromParent();
      entry.mesh.userData.disposed = true;
      disposeMesh(entry.mesh);
      world.entries.delete(id);
    }
    for (const item of items) {
      const children = item.kind === 'wall' ? items.filter(child => child.parent === item.id && !child.hidden) : [];
      const { name, room, position, rotation, group, source, hidden, locked, parent, ...geometry } = item;
      const signature = JSON.stringify([geometry, children.map(child => [child.position, child.size, child.variant])]);
      const existing = world.entries.get(item.id);
      if (!existing || existing.signature !== signature) {
        const object = makeMesh(item, children, request);
        object.userData.entity = item.id;
        if (existing) {
          for (const child of [...existing.mesh.children]) {
            if (child.userData.entity) world.building.attach(child);
          }
          if (transform.object === existing.mesh) transform.detach();
          existing.mesh.removeFromParent();
          existing.mesh.userData.disposed = true;
          disposeMesh(existing.mesh);
        }
        world.entries.set(item.id, { mesh: object, signature });
      }
      setPose(world.entries.get(item.id)!.mesh, item);
    }
    for (const item of items) {
      const object = world.entries.get(item.id)!.mesh;
      const parent = (item.parent ? world.entries.get(item.parent)?.mesh : null) ?? world.building;
      if (object.parent !== parent) parent.add(object);
    }
    request();
  }

  function setCutaway(world: World, items: readonly Entity[]) {
    for (const item of items) {
      const entry = world.entries.get(item.id);
      if (!entry) continue;
      const object = entry.mesh;
      object.visible = !item.hidden && (item.kind !== 'ceiling' || view === 'walk' || (view === '3d' && !settings.cutaway)) &&
        (item.kind !== 'fan' || view === 'walk' || (!settings.cutaway && view !== '2d'));
      if (item.kind !== 'wall' && item.kind !== 'door' && item.kind !== 'window') continue;
      const parent = item.parent ? items.find(candidate => candidate.id === item.parent) : undefined;
      const wall = parent ?? item;
      const [x, , z] = wall.position;
      const rear = z < -8.05 || x < .1;
      const isPerimeter = z > -1.73 || x > 10.96;
      const cutHeight = view === '2d' ? .18 : rear ? 2.20 : isPerimeter ? .35 : wall.id === 'wall-bed1_east' ? 1.48 : .68;
      const cut = view === '2d' || (view === '3d' && settings.cutaway);
      const plane = world.planes.get(wall.id) ?? new T.Plane(new T.Vector3(0, -1, 0), cutHeight);
      world.planes.set(wall.id, plane);
      plane.constant = cutHeight;
      const capKey = cut && item.kind === 'wall' ? cutHeight + ':' + view : '';
      if (object.userData.capKey !== capKey) {
        object.userData.capKey = capKey;
        for (const cap of object.children.filter(child => child.userData.cutCap)) {
          object.remove(cap);
          disposeMesh(cap);
        }
        if (capKey) {
          for (const wallPart of [...object.children]) {
            if (!(wallPart instanceof T.Mesh) || wallPart.geometry.type !== 'BoxGeometry') continue;
            const localLevel = cutHeight - object.position.y;
            const { x, y, z } = wallPart.position;
            const size = wallPart.scale;
            if (localLevel <= y - size.y / 2 || localLevel >= y + size.y / 2) continue;
            const color = view === '2d' ? new T.Color('#77637e') : new T.Color(item.color).lerp(new T.Color('#fff4ec'), .38);
            const cap = new T.Mesh(new T.PlaneGeometry(size.x, size.z), new T.MeshBasicMaterial({ color, side: T.DoubleSide }));
            cap.rotation.x = -Math.PI / 2;
            cap.position.set(x, localLevel + .0005, z);
            cap.userData.cutCap = true;
            object.add(cap);
          }
        }
      }
      object.children.forEach(child => {
        if (!(child instanceof T.Mesh) || child.userData.cutCap) return;
        for (const mat of Array.isArray(child.material) ? child.material : [child.material]) {
          const enabling = !!mat.clippingPlanes?.length !== cut;
          mat.clippingPlanes = cut ? [plane] : null;
          mat.clipShadows = cut;
          if (enabling) mat.needsUpdate = true;
        }
      });
    }
  }

  function updatePresentation() {
    const apply = (world: World, items: readonly Entity[], night: boolean) => {
      const interior = view === 'walk';
      world.fill.intensity = night ? .26 : interior ? .78 : 1.48;
      world.sun.intensity = night ? .14 : interior ? 1.15 : 2.15;
      world.side.intensity = night ? .09 : interior ? .25 : .50;
      world.scene.environmentIntensity = night ? .06 : interior ? .26 : .40;
      world.windowBounce.intensity = night || view === '2d' ? 0 : interior ? 6 : 3;
      world.sun.castShadow = view !== '2d';
      world.ground.visible = view !== '2d';
      setCutaway(world, items);
    };
    apply(current, entities, settings.night);
    if (baseline) apply(baseline, comparisonEntities, comparisonNight);
    labelHost.hidden = !settings.labels || view === 'walk' || !!settings.compare;
    request();
  }

  function visibleBox(mesh: T.Object3D) {
    const box = new T.Box3();
    mesh.updateWorldMatrix(true, true);
    mesh.traverseVisible(child => {
      if (!(child instanceof T.Mesh) || child.userData.visualOnly) return;
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      const bounds = child.geometry.boundingBox!.clone().applyMatrix4(child.matrixWorld);
      const plane = (Array.isArray(child.material) ? child.material[0] : child.material).clippingPlanes?.[0];
      if (plane) bounds.max.y = Math.min(bounds.max.y, plane.constant);
      if (!bounds.isEmpty()) box.union(bounds);
    });
    return box;
  }

  function updateSelection() {
    if (transform.dragging) return;
    frame.makeEmpty();
    if (view !== 'walk' && !settings.compare) {
      for (const id of settings.selection) {
        const object = current.entries.get(id)?.mesh;
        if (object) frame.union(visibleBox(object));
      }
    }
    selectionBox.visible = !frame.isEmpty() && settings.tool !== 'measure';
    if (selectionBox.visible) frame.expandByScalar(.018);
    const main = byId.get(settings.selection[0]);
    const target = main ? current.entries.get(main.id)?.mesh : undefined;
    if (target && target.visible && !main?.locked && !settings.compare && view !== 'walk' && ['move', 'rotate', 'scale'].includes(settings.tool)) {
      transform.setMode(settings.tool === 'move' ? 'translate' : settings.tool === 'rotate' ? 'rotate' : 'scale');
      transform.setTranslationSnap(settings.snap ? .10 : null);
      transform.setRotationSnap(settings.snap ? 15 * degree : null);
      transform.setScaleSnap(settings.snap ? .1 : null);
      transform.showX = view !== '2d' || settings.tool !== 'rotate';
      transform.showY = view !== '2d' || settings.tool === 'rotate';
      transform.showZ = view !== '2d' || settings.tool !== 'rotate';
      if (transform.object !== target) transform.attach(target);
    } else transform.detach();
    request();
  }

  function resize() {
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height);
    const aspect = width / height;
    const vertical = Math.max(10.25, 14.05 / aspect);
    ortho.left = -vertical * aspect / 2;
    ortho.right = vertical * aspect / 2;
    ortho.top = vertical / 2;
    ortho.bottom = -vertical / 2;
    ortho.updateProjectionMatrix();
    firstPerson.aspect = aspect;
    firstPerson.updateProjectionMatrix();
    request();
  }
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(host);

  function clearMeasure() {
    measured = [];
    for (const object of [...measuring.children]) {
      const stroke = object as T.Mesh | T.Line;
      stroke.geometry.dispose();
      (stroke.material as T.Material).dispose();
      measuring.remove(object);
    }
    callbacks.measure(null);
    request();
  }

  function reset() {
    if (view === 'walk') {
      firstPerson.position.set(...spawn);
      firstPerson.lookAt(spawn[0] - .38, spawn[1] - .07, spawn[2] - 4);
    } else {
      orbit.target.set(...center);
      if (view === '3d') orbit.target.add(new T.Vector3(.25, .67, -.2));
      const offset = view === '2d' ? new T.Vector3(0, 19, .0002) : new T.Vector3(8.10, 12.8, 12.85);
      ortho.position.copy(orbit.target).add(offset);
      ortho.zoom = view === '2d' ? 1.03 : .925;
      ortho.updateProjectionMatrix();
      orbit.update();
    }
    request();
  }
  function setView(next: View) {
    if (next === view) return;
    if (walk.isLocked) walk.unlock();
    keys.clear();
    view = next;
    orbit.enabled = view !== 'walk';
    orbit.enableRotate = view === '3d';
    renderer.domElement.style.cursor = view === 'walk' ? 'crosshair' : '';
    updatePresentation();
    updateSelection();
    clearMeasure();
    reset();
  }

  function setEntities(items: readonly Entity[], original: readonly Entity[]) {
    entities = items;
    originals = original;
    byId = new Map(items.map(item => [item.id, item]));
    sync(current, items);
    updatePresentation();
    updateSelection();
  }

  function setSettings(next: RenderSettings) {
    if (settings.tool === 'measure' && next.tool !== 'measure') clearMeasure();
    settings = next;
    if (settings.compare && !baseline) {
      baseline = world(environment.texture);
      comparisonEntities = originals;
      sync(baseline, comparisonEntities);
    }
    updatePresentation();
    updateSelection();
  }

  function setComparison(items: readonly Entity[] = originals, night = false) {
    comparisonEntities = items;
    comparisonNight = night;
    if (baseline) sync(baseline, items);
    updatePresentation();
  }

  function focus(room: string) {
    const area = rooms.find(item => item.id === room);
    if (!area) {
      reset();
      return;
    }
    const anchor = new T.Vector3(...point(...area.anchor));
    if (view === 'walk') {
      firstPerson.position.set(anchor.x, 1.62, anchor.z);
      firstPerson.lookAt(anchor.x, 1.54, anchor.z - 2);
    } else {
      ortho.position.add(anchor.clone().sub(orbit.target));
      orbit.target.copy(anchor);
      ortho.zoom = view === '3d' ? 2.05 : 1.65;
      ortho.updateProjectionMatrix();
      orbit.update();
    }
    request();
  }

  const raycaster = new T.Raycaster();
  const mouse = new T.Vector2();
  const floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  let press: [number, number] | null = null;
  const onDown = (event: PointerEvent) => {
    press = event.button === 0 && !transform.axis ? [event.clientX, event.clientY] : null;
  };
  function onUp(event: PointerEvent) {
    if (!press || Math.hypot(event.clientX - press[0], event.clientY - press[1]) > 5 || view === 'walk' || settings.compare || draggingStarting) return;
    press = null;
    const rect = renderer.domElement.getBoundingClientRect();
    mouse.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    raycaster.setFromCamera(mouse, ortho);
    const hits = raycaster.intersectObject(current.building, true);
    let chosen: { id: string; point: T.Vector3 } | undefined;
    for (const hit of hits) {
      if (!(hit.object instanceof T.Mesh) || hit.object.userData.visualOnly) continue;
      const materials = Array.isArray(hit.object.material) ? hit.object.material : [hit.object.material];
      if (materials[0].clippingPlanes?.some((plane: T.Plane) => plane.distanceToPoint(hit.point) < -.001)) continue;
      let node: T.Object3D | null = hit.object;
      while (node && node.visible && !node.userData.entity) node = node.parent;
      if (!node?.userData.entity || !node.visible) continue;
      let parent = node.parent;
      while (parent && parent.visible) parent = parent.parent;
      if (parent) continue;
      chosen = { id: node.userData.entity, point: hit.point };
      break;
    }
    if (settings.tool === 'measure') {
      const at = view === '2d' ? raycaster.ray.intersectPlane(floorPlane, new T.Vector3()) : chosen?.point;
      if (!at) return;
      if (measured.length === 2) clearMeasure();
      measured.push(at.clone());
      const pin = new T.Mesh(new T.SphereGeometry(.062, 12, 8), new T.MeshBasicMaterial({ color: '#da6535', depthTest: false }));
      pin.position.copy(at);
      pin.renderOrder = 30;
      measuring.add(pin);
      if (measured.length === 2) {
        const line = new T.Line(new T.BufferGeometry().setFromPoints(measured), new T.LineBasicMaterial({ color: '#da6535', depthTest: false }));
        line.renderOrder = 30;
        measuring.add(line);
        callbacks.measure(measured[0].distanceTo(measured[1]));
      } else callbacks.measure(null);
      request();
      return;
    }
    if (settings.roomMode && chosen) {
      const item = byId.get(chosen.id);
      if (item?.room) callbacks.room(item.room);
    } else callbacks.select(chosen?.id ?? null, event.shiftKey);
  }

  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);
  const axes = new T.Vector3();
  const scratch = new T.Quaternion();
  const factor = new T.Vector3();
  function serialize(object: T.Object3D, matrix?: T.Matrix4): Partial<Entity> {
    const item = byId.get(object.userData.entity)!;
    if (matrix) matrix.decompose(axes, scratch, factor);
    else { axes.copy(object.position); scratch.copy(object.quaternion); factor.copy(object.scale); }
    const euler = new T.Euler().setFromQuaternion(scratch);
    const round = (number: number) => Math.round(number * 1000) / 1000;
    return {
      position: axes.toArray().map(round) as Vector,
      rotation: [round(euler.x / degree), round(euler.y / degree), round(euler.z / degree)],
      size: item.size.map((size, index) => Math.max(.01, round(size * factor.getComponent(index)))) as Vector,
    };
  }

  function checkCollision(objects: T.Object3D[]) {
    const selected = new Set(objects.map(obj => obj.userData.entity));
    const otherItems = entities.filter(item => !item.hidden && !selected.has(item.id) && !['floor', 'ceiling', 'window', 'door', 'rug', 'fan', 'light'].includes(item.kind));
    for (const object of objects) {
      const item = byId.get(object.userData.entity);
      if (!item || isArchitecture(item) || item.kind === 'rug') continue;
      const bounds = visibleBox(object).expandByScalar(-.027);
      if (otherItems.some(other => {
        const candidate = current.entries.get(other.id)?.mesh;
        if (!candidate?.visible) return false;
        if (other.kind === 'wall') return candidate.children.some(piece => piece instanceof T.Mesh && new T.Box3().setFromObject(piece).intersectsBox(bounds));
        return visibleBox(candidate).intersectsBox(bounds);
      })) return true;
    }
    return false;
  }

  function applySnapping(object: T.Object3D) {
    const selected = byId.get(object.userData.entity);
    if (!selected || isArchitecture(selected) || transform.getMode() !== 'translate') return;
    if (settings.surface && Math.abs(object.position.y) < .28) object.position.y = 0;
    if (!settings.snapToWall) return;
    const bounds = new T.Box3().setFromObject(object);
    const half = bounds.getSize(new T.Vector3()).multiplyScalar(.5);
    let best = .31;
    let next: ['x' | 'z', number] | null = null;
    for (const wall of entities) {
      if (wall.kind !== 'wall' || wall.hidden) continue;
      const alongX = Math.abs(Math.cos(wall.rotation[1] * degree)) > .95;
      const alongZ = Math.abs(Math.sin(wall.rotation[1] * degree)) > .95;
      if (!alongX && !alongZ) continue;
      const cross = alongX ? 'z' : 'x';
      const along = alongX ? 'x' : 'z';
      if (Math.abs(object.position[along] - wall.position[alongX ? 0 : 2]) > wall.size[0] / 2) continue;
      const axis = alongX ? 2 : 0;
      const dist = object.position[cross] - wall.position[axis];
      const target = wall.position[axis] + Math.sign(dist || 1) * (wall.size[2] / 2 + half[cross]);
      const gap = Math.abs(object.position[cross] - target);
      if (gap < best) {
        next = [cross, target];
        best = gap;
      }
    }
    if (next) object.position[next[0]] = next[1];
  }

  transform.addEventListener('mouseDown', () => {
    if (!transform.object) return;
    draggingStarting = true;
    const root = transform.object;
    root.updateWorldMatrix(true, false);
    startMatrix = root.matrixWorld.clone();
    captured = [];
    for (const id of settings.selection.slice(1)) {
      const item = byId.get(id);
      if (!item || item.locked || (item.parent && settings.selection.includes(item.parent))) continue;
      const other = current.entries.get(id)?.mesh;
      if (other) {
        other.updateWorldMatrix(true, false);
        captured.push([id, other.matrixWorld.clone()]);
      }
    }
  });
  transform.addEventListener('dragging-changed', event => {
    orbit.enabled = !event.value && view !== 'walk';
  });
  transform.addEventListener('objectChange', () => {
    const object = transform.object;
    if (!object || !draggingStarting) return;
    const item = byId.get(object.userData.entity);
    if (!item) return;
    object.scale.set(Math.max(.01 / item.size[0], object.scale.x), Math.max(.01 / item.size[1], object.scale.y), Math.max(.01 / item.size[2], object.scale.z));
    request();
  });
  transform.addEventListener('mouseUp', () => {
    queueMicrotask(() => {
      const object = transform.object;
      const previous = startMatrix;
      startMatrix = null;
      if (!object || !previous) { draggingStarting = false; return; }
      applySnapping(object);
      object.updateWorldMatrix(true, false);
      const delta = object.matrixWorld.clone().multiply(previous.clone().invert());
      const updates: Record<string, Partial<Entity>> = { [object.userData.entity]: serialize(object) };
      const changed = [object];
      for (const [id, start] of captured) {
        const other = current.entries.get(id)?.mesh;
        if (!other?.parent) continue;
        const local = other.parent.matrixWorld.clone().invert().multiply(delta).multiply(start);
        updates[id] = serialize(other, local);
        local.decompose(other.position, other.quaternion, other.scale);
        changed.push(other);
      }
      captured = [];
      draggingStarting = false;
      if (settings.collision && checkCollision(changed)) {
        for (const node of changed) setPose(node, byId.get(node.userData.entity)!);
        callbacks.message('Move blocked by another object. Turn off collision checks to override.');
        updateSelection();
      } else callbacks.transform(updates);
      request();
    });
  });

  const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const keydown = (event: KeyboardEvent) => {
    if (view !== 'walk' || !walk.isLocked || !movementKeys.includes(event.code)) return;
    event.preventDefault();
    keys.add(event.code);
  };
  const keyup = (event: KeyboardEvent) => keys.delete(event.code);
  const blur = () => keys.clear();
  window.addEventListener('keydown', keydown);
  window.addEventListener('keyup', keyup);
  window.addEventListener('blur', blur);
  walk.addEventListener('lock', () => callbacks.locked(true));
  walk.addEventListener('unlock', () => { callbacks.locked(false); keys.clear(); });
  walk.addEventListener('change', request);
  orbit.addEventListener('change', request);

  function allowed(x: number, z: number) {
    const footprint = rooms.some(room => room.rects.some(([a, b, c, d]) => {
      const [x1, , z1] = point(a, b);
      const [x2, , z2] = point(c, d);
      return x >= x1 && x <= x2 && z >= z1 && z <= z2;
    }));
    if (!footprint) return false;
    for (const item of entities) {
      if (item.hidden || (item.kind !== 'wall' && item.kind !== 'window')) continue;
      const mesh = current.entries.get(item.id)?.mesh;
      if (!mesh?.visible) continue;
      for (const part of mesh.children) {
        if (!(part instanceof T.Mesh)) continue;
        const bounds = new T.Box3().setFromObject(part);
        if (bounds.max.y < .12 || bounds.min.y > 1.58) continue;
        if (x > bounds.min.x - .11 && x < bounds.max.x + .11 && z > bounds.min.z - .11 && z < bounds.max.z + .11) return false;
      }
    }
    return true;
  }
  let lastTime = performance.now();
  const movement = new T.Vector3(), forward = new T.Vector3(), right = new T.Vector3();
  const tagPoint = new T.Vector3();
  const up = new T.Vector3(0, 1, 0);
  function draw() {
    if (!width || !height) return;
    const camera = view === 'walk' ? firstPerson : ortho;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, width, height);
    if (baseline && settings.compare) {
      renderer.setScissorTest(true);
      if (settings.compare === 'side') {
        const half = Math.floor(width / 2);
        const previous = ortho.zoom;
        const previousLeft = ortho.left;
        const previousRight = ortho.right;
        ortho.zoom = previous * .485;
        ortho.left *= .5;
        ortho.right *= .5;
        ortho.updateProjectionMatrix();
        renderer.setViewport(0, 0, half, height);
        renderer.setScissor(0, 0, half, height);
        renderer.render(baseline.scene, ortho);
        renderer.setViewport(half, 0, width - half, height);
        renderer.setScissor(half, 0, width - half, height);
        renderer.render(current.scene, ortho);
        ortho.zoom = previous;
        ortho.left = previousLeft;
        ortho.right = previousRight;
        ortho.updateProjectionMatrix();
        renderer.setViewport(0, 0, width, height);
      } else {
        const at = Math.floor(width * settings.split);
        renderer.setScissor(0, 0, at, height);
        renderer.render(baseline.scene, camera);
        renderer.setScissor(at, 0, width - at, height);
        renderer.render(current.scene, camera);
      }
      renderer.setScissorTest(false);
    } else renderer.render(current.scene, camera);
    if (view !== 'walk') {
      const metres = width * ortho.zoom / (ortho.right - ortho.left);
      const unit = metres < 25 ? 2 : metres > 150 ? .25 : metres > 90 ? .5 : 1;
      scaleBar.setProperty('--scale-width', (metres * unit).toFixed(2) + 'px');
      scaleBar.setProperty('--scale-label', JSON.stringify(unit + ' m'));
      const origin = new T.Vector3(...center).project(ortho);
      const north = new T.Vector3(center[0], center[1], center[2] - 1).project(ortho);
      const heading = Math.atan2((north.x - origin.x) * width, (north.y - origin.y) * height);
      scaleBar.setProperty('--north', (heading - Math.PI / 4) / degree + 'deg');
    }
    if (!labelHost.hidden) {
      for (const { tag, anchor } of tags) {
        tagPoint.copy(anchor);
        tagPoint.y = view === '2d' ? .2 : 1.16;
        tagPoint.project(camera);
        tag.hidden = Math.abs(tagPoint.x) > .92 || Math.abs(tagPoint.y) > .87 || (view === '3d' && ['passage', 'entry'].includes(tag.dataset.room ?? ''));
        tag.style.left = (tagPoint.x + 1) * width / 2 + 'px';
        tag.style.top = (1 - tagPoint.y) * height / 2 + 'px';
      }
    }
  }
  let frameId = 0;
  function animate(time: number) {
    if (disposed) return;
    frameId = requestAnimationFrame(animate);
    const dt = Math.min((time - lastTime) / 1000, .05);
    lastTime = time;
    if (view === 'walk' && walk.isLocked && keys.size) {
      firstPerson.getWorldDirection(forward);
      forward.y = 0;
      forward.normalize();
      right.crossVectors(forward, up).normalize();
      movement.set(0, 0, 0);
      if (keys.has('KeyW') || keys.has('ArrowUp')) movement.add(forward);
      if (keys.has('KeyS') || keys.has('ArrowDown')) movement.sub(forward);
      if (keys.has('KeyD') || keys.has('ArrowRight')) movement.add(right);
      if (keys.has('KeyA') || keys.has('ArrowLeft')) movement.sub(right);
      movement.normalize().multiplyScalar(dt * 2.05);
      const pos = firstPerson.position;
      if (allowed(pos.x + movement.x, pos.z)) pos.x += movement.x;
      if (allowed(pos.x, pos.z + movement.z)) pos.z += movement.z;
      dirty = true;
    } else if (view !== 'walk' && !transform.dragging) orbit.update();
    if (dirty) {
      dirty = false;
      draw();
    }
  }

  resize();
  reset();
  animate(performance.now());

  return {
    setEntities, setSettings, setComparison, setView, reset, focus, clearMeasure,
    livingCamera() {
      setView('walk');
      firstPerson.position.set(9.48, 1.58, -4.34);
      firstPerson.lookAt(8.48, 1.26, -7.42);
      request();
    },
    zoom: (factor: number) => {
      if (view === 'walk') {
        firstPerson.zoom = T.MathUtils.clamp(firstPerson.zoom * factor, .65, 3);
        firstPerson.updateProjectionMatrix();
      } else {
        ortho.zoom = T.MathUtils.clamp(ortho.zoom * factor, orbit.minZoom, orbit.maxZoom);
        ortho.updateProjectionMatrix();
      }
      request();
    },
    enter: () => {
      try { walk.lock(); } catch { callbacks.message('Pointer lock is unavailable in this browser.'); }
    },
    getCamera: (): CameraPose => {
      const camera = view === 'walk' ? firstPerson : ortho;
      return { view, position: camera.position.toArray(), target: orbit.target.toArray(), zoom: camera.zoom, rotation: [camera.rotation.x, camera.rotation.y, camera.rotation.z] };
    },
    setCamera(pose: CameraPose) {
      setView(pose.view);
      const camera = view === 'walk' ? firstPerson : ortho;
      camera.position.set(...pose.position);
      camera.rotation.set(...pose.rotation, view === 'walk' ? 'YXZ' : 'XYZ');
      camera.zoom = pose.zoom;
      camera.updateProjectionMatrix();
      orbit.target.set(...pose.target);
      if (view !== 'walk') orbit.update();
      request();
    },
    screenshot: () => {
      draw();
      const canvas = document.createElement('canvas');
      canvas.width = renderer.domElement.width;
      canvas.height = renderer.domElement.height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = settings.night ? '#2b2b36' : '#f1ede6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(renderer.domElement, 0, 0);
      return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      if (walk.isLocked) walk.unlock();
      walk.dispose();
      orbit.dispose();
      transform.dispose();
      selectionBox.geometry.dispose();
      (selectionBox.material as T.Material).dispose();
      for (const world of [current, baseline]) {
        if (!world) continue;
        for (const entry of world.entries.values()) entry.mesh.userData.disposed = true;
        disposeMesh(world.building);
        world.ground.geometry.dispose();
        world.ground.material.dispose();
        world.sun.shadow.dispose();
      }
      environment.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      labelHost.replaceChildren();
    },
  };
}
export type ViewportAPI = ReturnType<typeof createViewport>;
