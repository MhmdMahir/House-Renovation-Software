import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import type { Entity, Vector } from './scene';

const textureCache = new Map<string, { texture: T.Texture; uses: number }>();
const models = new Map<string, Promise<T.Object3D>>();
const boxGeometry = new T.BoxGeometry(1, 1, 1);
let contactMap: T.CanvasTexture | undefined;

function contactTexture() {
  if (contactMap) return contactMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const fade = ctx.createRadialGradient(64, 64, 14, 64, 64, 63);
  fade.addColorStop(0, '#231b19d9');
  fade.addColorStop(.63, '#231b1966');
  fade.addColorStop(1, '#231b1900');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 128, 128);
  contactMap = new T.CanvasTexture(canvas);
  contactMap.colorSpace = T.SRGBColorSpace;
  return contactMap;
}

export async function parseAsset(asset: NonNullable<Entity['asset']>): Promise<T.Object3D> {
  if (asset.format === 'obj') return new OBJLoader().parse(asset.data);
  const loader = new GLTFLoader();
  const buffer = asset.format === 'glb' ? await (await fetch(asset.data)).arrayBuffer() : asset.data;
  if (typeof buffer === 'string') {
    const json = JSON.parse(buffer);
    const hasExternal = [...(json.images ?? []), ...(json.buffers ?? [])].some(entry => entry.uri && !entry.uri.startsWith('data:'));
    if (hasExternal) throw new Error('Export this glTF as GLB or embed its buffers and images.');
  }
  return (await loader.parseAsync(buffer, '')).scene;
}

function textureFor(item: Entity, width: number, depth: number) {
  if (!item.texture && item.pattern === 'Solid') return null;
  const key = [item.texture, item.pattern, item.color, width, depth, item.tileSize, item.tileAngle].join('|');
  const cached = textureCache.get(key);
  if (cached) {
    cached.uses++;
    return cached.texture;
  }
  let texture: T.Texture;
  if (item.texture) {
    texture = new T.TextureLoader().load(item.texture);
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const base = new T.Color(item.color);
    const shade = (factor: number) => '#' + base.clone().multiplyScalar(factor).getHexString();
    let seed = 57;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    ctx.fillStyle = shade(1);
    ctx.fillRect(0, 0, 256, 256);
    if (item.pattern === 'Fabric') {
      for (let y = 0; y < 256; y += 3) {
        for (let x = 0; x < 256; x += 3) {
          ctx.fillStyle = shade(.81 + random() * .35);
          ctx.fillRect(x, y, 2, 2);
        }
      }
    } else if (['Wood', 'SPC', 'Vinyl', 'Laminate'].includes(item.pattern)) {
      for (let lane = 0; lane < 4; lane++) {
        ctx.fillStyle = shade(.82 + random() * .34);
        ctx.fillRect(0, lane * 64, 256, 64);
        ctx.fillStyle = shade(.67);
        ctx.fillRect(0, lane * 64, 256, 2);
        ctx.fillRect((lane * 73) % 256, lane * 64, 2, 64);
      }
      for (let i = 0; i < 130; i++) {
        ctx.strokeStyle = i % 2 ? '#1b0d0c28' : '#fff4e832';
        ctx.beginPath();
        const y = random() * 256;
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(70, y + random() * 9, 155, y - random() * 9, 256, y);
        ctx.stroke();
      }
    } else {
      if (item.pattern === 'Ceramic' || item.pattern === 'Porcelain') {
        const glaze = ctx.createRadialGradient(83, 111, 4, 116, 120, 188);
        glaze.addColorStop(0, '#fff9e820');
        glaze.addColorStop(.7, '#ffffff00');
        glaze.addColorStop(1, '#54483620');
        ctx.fillStyle = glaze;
        ctx.fillRect(0, 0, 256, 256);
      }
      for (let i = 0; i < 4700; i++) {
        ctx.fillStyle = i % 2 ? '#423d3310' : '#ffffff23';
        const side = 1 + random() * 4;
        ctx.fillRect(random() * 256, random() * 256, side, side);
      }
      if (item.pattern === 'Marble') {
        for (let i = 0; i < 36; i++) {
          ctx.strokeStyle = i % 3 ? '#fbdeb137' : '#362c1c38';
          ctx.lineWidth = 1 + random() * 4;
          const y = random() * 395 - 100;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.bezierCurveTo(98, y + 65, 115, y + 8, 256, y + 105);
          ctx.stroke();
        }
      }
      if (['Ceramic', 'Porcelain', 'Marble', 'Mosaic'].includes(item.pattern)) {
        const cells = item.pattern === 'Mosaic' ? 5 : 1;
        ctx.strokeStyle = shade(.68);
        ctx.lineWidth = cells === 1 ? 3.8 : 3;
        for (let i = 0; i < cells; i++) {
          ctx.strokeRect(i * 256 / cells, 0, 256 / cells, 256);
          ctx.strokeRect(0, i * 256 / cells, 256, 256 / cells);
        }
      }
      if (item.pattern === 'Terrazzo') {
        for (let i = 0; i < 310; i++) {
          ctx.fillStyle = i % 2 ? '#a17a6270' : '#fff5eaa0';
          ctx.fillRect(random() * 256, random() * 256, 1 + random() * 8, 2 + random() * 5);
        }
      }
    }
    texture = new T.CanvasTexture(canvas);
  }
  const tile = Math.max(.04, item.tileSize ?? .45);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(width / tile, depth / tile);
  texture.rotation = (item.tileAngle ?? 0) * Math.PI / 180;
  texture.center.set(.5, .5);
  texture.anisotropy = 4;
  texture.userData.studioKey = key;
  textureCache.set(key, { texture, uses: 1 });
  return texture;
}

const finishes = { Matte: .88, Satin: .56, Gloss: .20, Textured: 1, Metal: .33 };

export function disposeMesh(root: T.Object3D) {
  const materials = new Set<T.Material>();
  root.traverse(node => {
    if (!(node instanceof T.Mesh)) return;
    if (node.geometry !== boxGeometry && !node.userData.sharedGeometry) node.geometry.dispose();
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material);
  });
  for (const material of materials) {
    const map = (material as T.MeshStandardMaterial).map;
    const key = map?.userData.studioKey;
    const cached = key ? textureCache.get(key) : undefined;
    if (map?.userData.ownedByMaterial) map.dispose();
    if (cached && --cached.uses === 0) {
      cached.texture.dispose();
      textureCache.delete(key);
    }
    material.dispose();
  }
}

const colorTemperature = (temperature: number) => {
  const t = temperature / 100;
  return new T.Color().setRGB(
    Math.min(255, t < 66 ? 255 : 329.6987 * Math.pow(t - 60, -.1332)) / 255,
    Math.max(0, Math.min(255, t < 66 ? 99.4708 * Math.log(t) - 161.1196 : 288.1222 * Math.pow(t - 60, -.0755))) / 255,
    Math.max(0, Math.min(255, t > 66 ? 255 : t < 19 ? 0 : 138.5177 * Math.log(t - 10) - 305.0448)) / 255,
    T.SRGBColorSpace,
  );
};

export function makeMesh(item: Entity, holes: Entity[], onAssetReady: () => void) {
  const group = new T.Group();
  const [w, h, d] = item.size;
  const standard = (color: T.ColorRepresentation, settings?: T.MeshStandardMaterialParameters) => new T.MeshStandardMaterial({ color, roughness: .78, ...settings });
  const surfaces = new Map<string, T.MeshStandardMaterial>();
  const material = (color: string) => {
    let result = surfaces.get(color);
    if (!result) {
      result = standard(color, color === item.color ? { roughness: finishes[item.finish], metalness: item.finish === 'Metal' ? .68 : 0 } : {});
      surfaces.set(color, result);
    }
    return result;
  };
  const tone = (n: number) => '#' + new T.Color(item.color).multiplyScalar(n).getHexString();
  function mesh(geometry: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number): T.Mesh {
    const object = new T.Mesh(geometry, mat);
    object.position.set(x, y, z);
    object.castShadow = true;
    object.receiveShadow = true;
    group.add(object);
    return object;
  }
  function box(x: number, y: number, z: number, width: number, height: number, depth: number, color = item.color, radius = 0, mat?: T.Material) {
    const object = mesh(radius ? new RoundedBoxGeometry(width, height, depth, 2, Math.min(radius, width * .45, height * .45, depth * .45)) : boxGeometry,
      mat ?? material(color), x, y, z);
    if (!radius) object.scale.set(width, height, depth);
    return object;
  }
  function simple(x: number, y: number, z: number, width: number, height: number, depth: number, color = item.color, radius = 0) {
    return box(x * w, y * h, z * d, width * w, height * h, depth * d, color, radius);
  }
  const cylinder = (x: number, y: number, z: number, radius: number, height: number, color: string, top = radius) =>
    mesh(new T.CylinderGeometry(top, radius, height, 24), material(color), x, y, z);
  function rod(a: Vector, b: Vector, radius: number, color: string) {
    const first = new T.Vector3(...a);
    const last = new T.Vector3(...b);
    const mid = first.clone().lerp(last, .5);
    const object = cylinder(mid.x, mid.y, mid.z, radius, first.distanceTo(last), color);
    object.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), last.sub(first).normalize());
  }

  if (item.kind === 'floor' || item.kind === 'ceiling') {
    for (const [x, z, rw, rd] of item.pieces ?? [[0, 0, 1, 1]]) {
      const map = textureFor(item, w * rw, d * rd);
      const tile = standard(map && !item.texture ? '#ffffff' : item.color, { map, roughness: finishes[item.finish] });
      const edge = material(tone(.66));
      if (['Ceramic', 'Porcelain'].includes(item.pattern) && !item.texture) tile.roughness = Math.max(.19, tile.roughness * .66);
      const mesh = box(x, h / 2, z, w * rw, h, d * rd, item.color, 0, tile);
      mesh.material = [edge, edge, tile, tile, edge, edge];
      mesh.castShadow = item.kind === 'ceiling';
    }
  } else if (item.kind === 'wall') {
    const map = textureFor(item, w, h);
    const face = standard(map && !item.texture ? '#fff' : item.color, { map, roughness: finishes[item.finish] });
    const normalized = holes.map(opening => ({
      left: Math.max(-w / 2, opening.position[0] - opening.size[0] / 2),
      right: Math.min(w / 2, opening.position[0] + opening.size[0] / 2),
      low: Math.max(0, opening.position[1]),
      high: Math.min(h, opening.position[1] + opening.size[1]),
      arch: opening.variant === 'arch',
    })).filter(hole => hole.left < hole.right && hole.low < hole.high);
    const columns = [...new Set([-w / 2, w / 2, ...normalized.flatMap(hole => [hole.left, hole.right])])].sort((a, b) => a - b);
    for (let i = 1; i < columns.length; i++) {
      const start = columns[i - 1], end = columns[i], mid = (start + end) / 2;
      const openings = normalized.filter(hole => mid > hole.left && mid < hole.right).sort((a, b) => a.low - b.low);
      let y = 0;
      for (const hole of openings) {
        if (hole.low > y) box(mid, (hole.low + y) / 2, 0, end - start, hole.low - y, d, item.color, 0, face);
        y = Math.max(y, hole.high);
        if (hole.arch) {
          const rise = Math.min(.37, (hole.right - hole.left) / 2, (hole.high - hole.low) / 2);
          const spring = hole.high - rise;
          const radius = (hole.right - hole.left) / 2;
          const arcMid = hole.left + radius;
          const limit = (x: number) => spring + rise * Math.sqrt(Math.max(0, 1 - ((x - arcMid) / radius) ** 2));
          const shape = new T.Shape();
          shape.moveTo(start, hole.high);
          for (let step = 0; step <= 12; step++) {
            const x = start + (end - start) * step / 12;
            shape.lineTo(x, limit(x));
          }
          shape.lineTo(end, hole.high);
          shape.closePath();
          mesh(new T.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }), face, 0, 0, -d / 2);
        }
      }
      if (y < h) box(mid, (h + y) / 2, 0, end - start, h - y, d, item.color, 0, face);
      if (!openings.some(hole => hole.low < .075)) {
        for (const side of [-1, 1]) {
          const skirting = box(mid, .034, side * (d / 2 + .003), end - start, .068, .008, '#b8ad9f');
          skirting.castShadow = false;
        }
      }
    }
  } else if (item.kind === 'door' || item.kind === 'window') {
    const frame = Math.min(.047, w / 7, h / 7);
    if (item.variant === 'arch') {
      const rise = Math.min(.37, w / 2, h / 2);
      const spring = h - rise;
      const points = [new T.Vector3(-w / 2 + frame / 2, 0, 0)];
      for (let i = 0; i <= 24; i++) {
        const angle = Math.PI - Math.PI * i / 24;
        points.push(new T.Vector3((w / 2 - frame / 2) * Math.cos(angle), spring + (rise - frame / 2) * Math.sin(angle), 0));
      }
      points.push(new T.Vector3(w / 2 - frame / 2, 0, 0));
      mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points, false, 'centripetal'), 40, frame / 2, 6), material('#4a456b'), 0, 0, 0);
    } else {
      for (const side of [-1, 1]) box(side * (w - frame) / 2, h / 2, 0, frame, h, d);
      box(0, h - frame / 2, 0, w, frame, d);
      if (item.kind === 'window') {
        box(0, frame / 2, 0, w, frame, d);
        box(0, h / 2, 0, frame * .65, h, d);
        const glass = standard('#acced7', { transparent: true, opacity: .38, roughness: .1, depthWrite: false });
        box(0, h / 2, 0, w - frame, h - frame, .013, item.color, 0, glass).castShadow = false;
      }
      if (item.variant === 'hinged' || item.variant === 'sliding') {
        const sliding = item.variant === 'sliding';
        const leafWidth = (w - frame * 2) * (sliding ? .52 : 1);
        const angle = sliding ? 0 : -Math.PI * 5 / 12;
        const hinge = -w / 2 + frame;
        const leafHeight = h - frame - .014;
        const leaf = box(hinge + Math.cos(angle) * leafWidth / 2, leafHeight / 2 + .014, -Math.sin(angle) * leafWidth / 2,
          leafWidth, leafHeight, Math.min(d, .045), tone(.87), .006);
        leaf.rotation.y = angle;
        const handleOffset = leafWidth * .39;
        box(leaf.position.x + Math.cos(angle) * handleOffset, leafHeight * .52, leaf.position.z - Math.sin(angle) * handleOffset, .05, .023, .05, '#c5b5a4', .006);
      }
    }
  } else if (item.kind === 'sofa') {
    simple(0, .21, 0, .98, .34, .96, tone(.84), .065);
    simple(0, .69, -.355, .96, .57, .26, tone(.79), .095);
    for (const side of [-1, 1]) {
      simple(side * .431, .46, 0, .135, .54, .95, item.color, .07);
      simple(side * .193, .452, .08, .372, .17, .70, tone(1.09), .061);
      const seam = [new T.Vector3(w * (side * .193 - .164), h * .467, d * .418),
        new T.Vector3(w * (side * .193 + .164), h * .467, d * .418)];
      mesh(new T.TubeGeometry(new T.LineCurve3(...seam as [T.Vector3, T.Vector3]), 1, .003, 5), material(tone(.82)), 0, 0, 0);
      simple(side * .192, .726, -.257, .369, .37, .22, tone(1.12), .067).rotation.x = -.13;
      simple(side * .36, .04, .32, .055, .08, .10, '#50433a');
      simple(side * .35, .04, -.32, .055, .08, .10, '#50433a');
    }
    if (item.variant === 'throw') {
      simple(-.26, .555, .19, .33, .026, .56, '#d7b45c', .013);
      simple(-.26, .415, .47, .32, .29, .025, '#d7b45c');
      simple(-.26, .785, -.205, .31, .34, .08, '#8c9ca3', .026);
    } else {
      simple(.266, .64, -.16, .2, .29, .17, '#697975', .045).rotation.z = -.21;
    }
  } else if (item.kind === 'table') {
    const top = cylinder(0, h * .94, 0, .5, h * .12, item.color);
    top.scale.set(w, 1, d);
    if (item.variant === 'cloth') {
      const cloth = new T.Color(item.color).lerp(new T.Color('#e3d4ab'), .58);
      const tint = (factor: number) => '#' + cloth.clone().multiplyScalar(factor).getHexString();
      const linen = material(tint(.97));
      linen.map = textureFor({ ...item, color: tint(.97), pattern: item.pattern === 'Solid' ? 'Fabric' : item.pattern, tileSize: item.tileSize ?? .30 }, w, d);
      if (!item.texture) linen.color.set('#fff');
      linen.side = T.DoubleSide;
      const clothTop = mesh(new T.CircleGeometry(.5, 96), linen, 0, h * 1.002, 0);
      clothTop.rotation.x = -Math.PI / 2;
      clothTop.scale.set(w * 1.014, d * 1.014, 1);
      const skirt = new T.PlaneGeometry(1, 1, 96, 15);
      const positions = skirt.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const angle = (positions.getX(i) + .5) * Math.PI * 2;
        const fall = .5 - positions.getY(i);
        const fold = Math.sin(angle * 21) * .013 + Math.sin(angle * 5) * .007;
        const taper = .506 - .026 * fall + fold * fall;
        positions.setXYZ(i, Math.cos(angle) * w * taper,
          h * (1.002 - fall * (.25 + .023 * Math.sin(angle * 4))),
          Math.sin(angle) * d * taper);
      }
      skirt.computeVertexNormals();
      mesh(skirt, linen, 0, 0, 0);
    }
    for (const x of [-.31, .31]) for (const z of [-.29, .29]) simple(x, .45, z, .05, .89, .065, tone(.55), .009);
  } else if (item.kind === 'chair') {
    simple(0, .49, .03, .89, .13, .84, '#b49a76', .035);
    for (const x of [-.36, .36]) {
      rod([w * x, 0, d * .34], [w * x, h * .52, d * .31], .014, '#4c4039');
      rod([w * x, 0, -d * .34], [w * x, h * .93, -d * .34], .014, '#4c4039');
    }
    simple(0, .91, -.34, .83, .09, .075, item.color, .017);
    simple(0, .755, -.34, .69, .196, .075, tone(.84), .014);
  } else if (item.kind === 'bed') {
    const bedding = item.variant === 'red' ? '#aa3b2f' : item.variant === 'dotted' ? '#e0d4c7' : '#bdc5c4';
    simple(0, .20, 0, .985, .37, .98, item.color, .04);
    simple(0, .44, .012, .95, .32, .943, bedding, .056);
    simple(0, .68, -.456, .995, .64, .084, item.color, .036);
    if (item.variant === 'red') for (let i = -3; i <= 3; i++) simple(i * .125, .78, -.405, .038, .22, .038, '#633725', .006);
    if (item.variant === 'cream') simple(0, .72, -.404, .80, .43, .045, '#eee4ce', .028);
    for (const x of (w < 1.28 ? [0] : [-.23, .23])) {
      simple(x, .635, -.323, w < 1.28 ? .74 : .374, .15, .238, item.variant === 'red' ? '#564846' : '#ddd0b6', .06).rotation.z = .07;
    }
    simple(.045, .611, .145, .84, .04, .61, item.variant === 'red' ? '#af4e3d' : item.variant === 'dotted' ? '#938d6f' : '#94a9ad', .025);
    if (item.variant === 'dotted' || item.variant === 'red') {
      for (let i = 0; i < 42; i++) {
        const px = (i % 7 - 3) * .113 * w;
        const pz = (Math.floor(i / 7) * .102 - .1) * d;
        cylinder(px, h * .635, pz, .014, .002, item.variant === 'red' ? '#ca715a' : i % 2 ? '#6e5851' : '#a16357');
      }
    }
  } else if (['wardrobe', 'dresser', 'cabinet', 'counter', 'sink', 'fridge', 'washer', 'drawers'].includes(item.kind)) {
    const drawer = item.kind === 'drawers' || item.kind === 'dresser';
    const appliance = item.kind === 'fridge' || item.kind === 'washer';
    const furnitureTop = item.kind === 'counter' || item.kind === 'sink';
    const isDresser = item.kind === 'dresser';
    const open = item.variant === 'open';
    const bodyHeight = isDresser ? .51 : .98;
    simple(0, bodyHeight / 2, 0, .995, bodyHeight, .95, tone(.78), .022);
    simple(0, bodyHeight * .974, 0, 1, .058, 1, furnitureTop || item.kind === 'washer' ? '#323230' : item.color, .016);
    if (item.kind === 'washer') {
      simple(0, .958, .035, .76, .044, .73, '#787f80', .018);
      simple(.16, .86, .483, .36, .11, .032, '#222329', .011);
    } else if (item.kind === 'fridge') {
      simple(0, .334, .473, .951, .64, .075, item.color, .023);
      simple(0, .818, .473, .951, .284, .075, item.color, .023);
      simple(.30, .633, .52, .092, .21, .024, '#adb1a9', .007);
    } else if (drawer) {
      const colors = ['#a5b540', '#c5799c', '#cea361', '#4cabc6', '#a14b86'];
      const count = isDresser ? 3 : 5;
      for (let i = 0; i < count; i++) {
        const y = (i + .5) / count * bodyHeight;
        simple(0, y, .477, .87, bodyHeight / count * .89, .079, isDresser ? tone(.91 + i * .07) : colors[i], .015);
        simple(0, y + bodyHeight * .055, .532, .29, .023, .026, isDresser ? '#b49a83' : '#d9d6cc', .004);
      }
      if (isDresser) {
        simple(0, .748, -.366, .86, .50, .095, item.color, .019);
        simple(0, .748, -.307, .77, .428, .019, '#acb2b1');
      }
    } else if (open) {
      for (let i = 1; i <= 4; i++) simple(0, i * .223, .08, .94, .052, .93, tone(1.2));
    } else if (!appliance) {
      const count = Math.min(4, Math.max(1, Math.round(w / (item.kind === 'wardrobe' ? .42 : .53))));
      for (let i = 0; i < count; i++) {
        const x = (i + .5) / count - .5;
        const doorW = .935 / count;
        simple(x, .482, .477, doorW, .902, .064, item.color, .011);
        simple(x, .482, .511, doorW * .76, .79, .020, tone(1.21), .012);
        if (item.variant === 'louver') for (let j = 0; j < 11; j++) simple(x, .20 + j * .056, .525, doorW * .65, .014, .014, '#877768');
        simple(x + doorW * (i % 2 ? -.32 : .32), .55, .536, .025, .14, .04, '#bcaca0', .008);
      }
      if (item.kind === 'sink') {
        simple(.10, 1.004, .029, .31, .017, .65, '#87989a', .019);
        simple(.10, 1.013, .03, .24, .015, .49, '#3d484a', .022);
        const points = [[.1, 1.02, -.30], [.1, 1.22, -.29], [.1, 1.30, -.10], [.1, 1.23, .02]].map(([x, y, z]) => new T.Vector3(x * w, y * h, z * d));
        mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 14, .012, 7), material('#a9b8bd'), 0, 0, 0);
      }
    }
  } else if (item.kind === 'curtain') {
    const fabric = material(item.color);
    fabric.side = T.DoubleSide;
    fabric.roughness = .84;
    for (const side of [-1, 1]) {
      const sheet = new T.PlaneGeometry(1, 1, 96, 22);
      const vertices = sheet.attributes.position;
      for (let n = 0; n < vertices.count; n++) {
        const u = vertices.getX(n) + .5;
        const v = vertices.getY(n) + .5;
        const pleat = u * Math.PI * 18;
        const drape = Math.sin(pleat + (1 - v) * .28 * Math.sin(u * 16));
        const gap = .012 + .014 * (1 - v);
        vertices.setXYZ(n, side * w * (gap + u * (.5 - gap)),
          h * (.022 + .947 * v + (1 - v) * .008 * Math.sin(pleat)),
          d * (drape * (.18 + .16 * v) + (1 - v) * .075 * Math.sin(u * 8)));
      }
      sheet.computeVertexNormals();
      mesh(sheet, fabric, 0, 0, 0);
    }
    rod([-w * .515, h * .985, 0], [w * .515, h * .985, 0], .012, '#414044');
  } else if (item.kind === 'rug') {
    const round = item.variant === 'round';
    for (let i = 0; i < 5; i++) {
      const color = [tone(.72), '#c7b79d', tone(1.24), '#a68e72', item.color][i];
      if (round) cylinder(0, h * (i + 1) / 6, 0, .5, h / 5, color).scale.set(w * (1 - .16 * i), 1, d * (1 - .16 * i));
      else simple(0, (i + 1) / 6, 0, 1 - .077 * i, .166, 1 - .09 * i, color, .003);
    }
    if ((item.variant === 'red' || item.variant === 'green') && !item.texture && item.pattern === 'Solid') {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 512;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = item.color;
      ctx.fillRect(0, 0, 512, 512);
      for (const [inset, width, color] of [[13, 9, '#b5a286'], [23, 4, '#544c3b'], [36, 13, '#a89679'], [50, 3, '#d1b898']] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.strokeRect(inset, inset, 512 - inset * 2, 512 - inset * 2);
      }
      const bloom = (x: number, y: number, radius: number, angle = 0) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(angle);
        for (let i = 0; i < 8; i++) {
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = i % 2 ? '#baaa89' : '#837359';
          ctx.beginPath();
          ctx.ellipse(0, radius * .55, radius * .23, radius * .5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      };
      for (let i = 68; i <= 445; i += 26) {
        bloom(i, 36, 8); bloom(i, 476, 8); bloom(36, i, 8); bloom(476, i, 8);
      }
      bloom(256, 256, 55, Math.PI / 8);
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        bloom(256 + 76 * Math.cos(angle), 256 + 76 * Math.sin(angle), 13, angle);
      }
      for (const x of [92, 420]) for (const y of [92, 420]) bloom(x, y, 24, Math.PI / 8);
      const map = new T.CanvasTexture(canvas);
      map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      map.userData.ownedByMaterial = true;
      const plane = mesh(new T.PlaneGeometry(w * .994, d * .992), standard('#ffffff', { map, roughness: 1 }), 0, h * .95, 0);
      plane.rotation.x = -Math.PI / 2;
      plane.castShadow = false;
    }
  } else if (item.kind === 'bike') {
    const radius = Math.min(w * .23, h * .35);
    for (const x of [-w * .28, w * .28]) {
      mesh(new T.TorusGeometry(radius, radius * .068, 8, 28), material('#2e2c30'), x, radius, 0);
      mesh(new T.TorusGeometry(radius * .90, radius * .022, 6, 26), material('#777578'), x, radius, 0);
      for (let n = 0; n < 6; n++) {
        const a = n * Math.PI / 3;
        rod([x, radius, 0], [x + Math.cos(a) * radius * .89, radius + Math.sin(a) * radius * .89, 0], .003, '#89868a');
      }
    }
    const rear: Vector = [-w * .28, radius, 0], front: Vector = [w * .28, radius, 0], crank: Vector = [-.045 * w, radius * .93, 0], seat: Vector = [-.15 * w, h * .84, 0], bars: Vector = [w * .19, h * .90, 0];
    for (const [a, b] of [[rear, seat], [rear, crank], [seat, crank], [seat, bars], [bars, crank], [bars, front]]) rod(a, b, .016, item.color);
    simple(-.155, .865, 0, .14, .046, .33, '#29252a', .02);
    rod([bars[0], bars[1], -.18], [bars[0], bars[1], .18], .013, '#2a272a');
  } else if (item.kind === 'light' || item.kind === 'fan') {
    const isLamp = item.variant === 'lamp';
    const lightColor = item.light ? colorTemperature(item.light.temperature).multiply(new T.Color(item.color)) : new T.Color(item.color);
    if (item.kind === 'fan') {
      cylinder(0, .65 * h, 0, w * .056, h * .75, item.color);
      for (let i = 0; i < 3; i++) {
        const angle = i * Math.PI * 2 / 3;
        box(Math.cos(angle) * w * .264, .26 * h, Math.sin(angle) * d * .264, w * .46, .034, d * .115, item.color, .014).rotation.y = -angle;
      }
    } else {
      if (isLamp) {
        cylinder(0, .036, 0, w * .37, .071, '#534a46');
        cylinder(0, h * .45, 0, .022, h * .84, '#64594c');
      }
      const fixture = cylinder(0, h * (isLamp ? .91 : .45), 0, w * .48, h * (isLamp ? .18 : .74), item.color, w * (isLamp ? .29 : .48));
      (fixture.material as T.MeshStandardMaterial).emissive.copy(lightColor);
      (fixture.material as T.MeshStandardMaterial).emissiveIntensity = .42;
      const light = new T.PointLight(lightColor, item.light?.intensity ?? 8, 10, 2);
      light.position.y = h * (isLamp ? .78 : -.3);
      group.add(light);
    }
  } else if (item.kind === 'toilet') {
    simple(0, .32, .02, .69, .63, .58, tone(.85), .07);
    simple(0, .59, .16, .99, .19, .72, item.color, .063);
    simple(0, .795, -.34, .87, .38, .26, tone(.88), .044);
  } else if (item.kind === 'rack') {
    for (const x of [-.45, .45]) {
      rod([w * x, 0, 0], [w * x, h * .94, 0], .018, item.color);
      rod([w * x, .02, -d / 2], [w * x, .02, d / 2], .02, item.color);
    }
    rod([-w * .48, h * .94, 0], [w * .48, h * .94, 0], .02, item.color);
    for (let i = 0; i < 4; i++) simple(-.27 + i * .17, .69, 0, .12, .43, .67, ['#5b6c83', '#b39989', '#a97778', '#d2c7b4'][i], .025);
  } else if (item.kind === 'model' && item.asset) {
    const { asset } = item;
    const load = models.get(asset.data) ?? parseAsset(asset);
    models.set(asset.data, load);
    const loadingMesh = simple(0, .5, 0, .96, 1, .96, item.color, .03);
    void load.then(source => {
      if (group.userData.disposed) return;
      const obj = source.clone(true);
      const bounds = new T.Box3().setFromObject(obj);
      const size = bounds.getSize(new T.Vector3());
      const center = bounds.getCenter(new T.Vector3());
      const sample = new T.Group();
      obj.position.sub(new T.Vector3(center.x, bounds.min.y, center.z));
      obj.traverse(node => {
        if (node instanceof T.Mesh) {
          node.userData.sharedGeometry = true;
          node.material = Array.isArray(node.material) ? node.material.map(mat => mat.clone()) : node.material.clone();
          for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
            if ('color' in mat && mat.color instanceof T.Color) mat.color.multiply(new T.Color(item.color));
          }
          node.castShadow = true;
          node.receiveShadow = true;
        }
      });
      sample.add(obj);
      sample.scale.set(w / Math.max(size.x, .01), h / Math.max(size.y, .01), d / Math.max(size.z, .01));
      group.remove(loadingMesh);
      disposeMesh(loadingMesh);
      group.add(sample);
      onAssetReady();
    }).catch(() => models.delete(asset.data));
  } else if (item.kind === 'cylinder' || item.kind === 'stool') {
    cylinder(0, h / 2, 0, .5, h, item.color, item.kind === 'stool' ? .47 : .5).scale.set(w, 1, d);
  } else if (item.kind === 'sphere') {
    mesh(new T.SphereGeometry(.5, 24, 16), material(item.color), 0, h / 2, 0).scale.set(w, h, d);
  } else if (item.kind === 'tv' || item.kind === 'mirror') {
    simple(0, .5, 0, 1, 1, .75, item.color, .016);
    simple(0, .521, .41, .925, .91, .10, item.kind === 'tv' ? '#262932' : '#bbc8cc', .004);
  } else {
    simple(0, .5, 0, 1, 1, 1, item.color, .025);
  }

  if (['sofa', 'table', 'chair', 'stool', 'cabinet', 'wardrobe', 'bed'].includes(item.kind)) {
    const shadow = mesh(new T.PlaneGeometry(w * 1.26, d * 1.34),
      new T.MeshBasicMaterial({ map: contactTexture(), transparent: true, opacity: .40, depthWrite: false }), 0, .005, 0);
    shadow.rotation.x = -Math.PI / 2;
    shadow.castShadow = shadow.receiveShadow = false;
    shadow.userData.visualOnly = true;
  }
  if (['sofa', 'curtain', 'rug'].includes(item.kind) && !item.texture && item.pattern === 'Solid') {
    for (const [color, surface] of surfaces) {
      surface.map = textureFor({ ...item, color, pattern: 'Fabric', tileSize: .27 }, Math.max(w, h), Math.max(d, h));
      surface.color.set('#fff');
    }
  }
  if (item.kind !== 'floor' && item.kind !== 'ceiling' && item.kind !== 'wall' && item.kind !== 'model' && (item.texture || item.pattern !== 'Solid')) {
    const base = surfaces.get(item.color);
    if (base) {
      base.map = textureFor(item, w, Math.max(h, d));
      if (!item.texture) base.color.set('#ffffff');
    }
  }
  return group;
}
