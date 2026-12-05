import layout from './layout.json';

export type Vector = [number, number, number];
export type Kind = 'floor' | 'wall' | 'door' | 'window' | 'ceiling' | 'sofa' | 'table' | 'chair' | 'bed' | 'wardrobe' | 'dresser' | 'cabinet' | 'counter' | 'sink' | 'fridge' | 'washer' | 'curtain' | 'rug' | 'bike' | 'stool' | 'drawers' | 'fan' | 'light' | 'toilet' | 'box' | 'cylinder' | 'sphere' | 'rack' | 'tv' | 'mirror' | 'model';
export type Finish = 'Matte' | 'Satin' | 'Gloss' | 'Textured' | 'Metal';
export type Pattern = 'Solid' | 'Ceramic' | 'Porcelain' | 'Vinyl' | 'SPC' | 'Laminate' | 'Wood' | 'Marble' | 'Concrete' | 'Mosaic' | 'Terrazzo' | 'Fabric';
export type Entity = {
  id: string;
  name: string;
  kind: Kind;
  room: string;
  position: Vector;
  rotation: Vector;
  size: Vector;
  color: string;
  finish: Finish;
  pattern: Pattern;
  hidden?: boolean;
  locked?: boolean;
  group?: string;
  parent?: string;
  source?: string;
  texture?: string;
  asset?: { format: 'glb' | 'gltf' | 'obj'; data: string };
  pieces?: [number, number, number, number][];
  tileSize?: number;
  tileAngle?: number;
  structure?: 'unverified' | 'proposed';
  arch?: boolean;
  light?: { intensity: number; temperature: number };
  variant?: string;
};

export const scale = layout.metres_per_reference_pixel;
export function point(x: number, y: number): Vector {
  return [(x - 462) * scale, 0, (y - 562) * scale];
}
type Rect = [number, number, number, number];
export const rooms = [
  { id: 'living', name: 'Living room', short: 'Living', anchor: [930, 237], rects: [[810, 130, 1040, 322]] },
  { id: 'dining', name: 'Dining area', short: 'Dining', anchor: [791, 390], rects: [[674, 322, 895, 451], [895, 322, 1040, 422]] },
  { id: 'kitchen', name: 'Kitchen', short: 'Kitchen', anchor: [793, 504], rects: [[674, 451, 895, 562]] },
  { id: 'bed1', name: 'Bedroom 1', short: 'Bedroom 1', anchor: [746, 238], rects: [[681, 130, 810, 322]] },
  { id: 'bed2', name: 'Bedroom 2', short: 'Bedroom 2', anchor: [586, 245], rects: [[538, 130, 681, 322], [462, 221, 538, 322]] },
  { id: 'bed3', name: 'Bedroom 3', short: 'Bedroom 3', anchor: [518, 405], rects: [[462, 322, 576, 472]] },
  { id: 'bath1', name: 'Bathroom 1', short: 'Ensuite', anchor: [500, 175], rects: [[462, 130, 538, 221]] },
  { id: 'bath2', name: 'Bathroom 2', short: 'Bathroom 2', anchor: [624, 433], rects: [[576, 391, 674, 472]] },
  { id: 'utility', name: 'Balcony / Utility', short: 'Utility', anchor: [626, 515], rects: [[576, 472, 674, 562]] },
  { id: 'passage', name: 'Passage', short: 'Passage', anchor: [625, 354], rects: [[576, 322, 674, 391]] },
  { id: 'entry', name: 'Entrance', short: 'Entrance', anchor: [974, 480], rects: [[895, 422, 1040, 528]] },
] satisfies { id: string; name: string; short: string; anchor: [number, number]; rects: Rect[] }[];
export const roomName = (id: string) => rooms.find(room => room.id === id)?.name ?? 'Whole apartment';
export const roomArea = (id: string) => rooms.find(room => room.id === id)?.rects.reduce((area, [x1, z1, x2, z2]) => area + (x2 - x1) * (z2 - z1) * scale ** 2, 0) ?? layout.scaled_footprint_m2;
export const center: Vector = [5.517, 0, -4.12];
export const spawn: Vector = [9.91, 1.62, -1.51];
export const degree = Math.PI / 180;
export const isOpening = (kind: Kind) => kind === 'door' || kind === 'window';
export const isArchitecture = (item: Entity) => item.arch || ['wall', 'floor', 'ceiling', 'door', 'window'].includes(item.kind);

const labels: Record<string, string> = {
  north: 'North exterior wall', east: 'East exterior wall', entry_south: 'Entrance wall', kitchen_east: 'Kitchen east wall',
  south: 'Kitchen & utility south wall', utility_west: 'Utility west wall', bed3_south: 'Bedroom 3 south wall',
  west: 'West exterior wall', ensuite_east: 'Ensuite east wall', ensuite_south: 'Ensuite door wall', bed2_east: 'Bedroom 2 partition',
  bed1_east: 'Living room accent wall', bedrooms_south: 'Bedroom passage wall', bed3_east: 'Bedroom 3 partition',
  bath_north: 'Bathroom 2 door wall', bath_east: 'Bathroom 2 east wall', bath_south: 'Bathroom 2 south wall', kitchen_north: 'Kitchen opening wall',
};
const wallRooms: Record<string, string> = {
  east: 'living', entry_south: 'entry', kitchen_east: 'kitchen', south: 'kitchen', utility_west: 'utility',
  bed3_south: 'bed3', west: 'bed3', ensuite_east: 'bath1', ensuite_south: 'bath1', bed2_east: 'bed2', bed1_east: 'living',
  bedrooms_south: 'passage', bed3_east: 'bed3', bath_north: 'bath2', bath_east: 'bath2', bath_south: 'bath2', kitchen_north: 'kitchen',
};
const planSource = 'Resident-corrected repository plan. Dimensions estimated from the footprint scale.';
const visualSource = (s: string) => 'Walkthrough ' + s + '. Position and size estimated.';

function architecture(): Entity[] {
  const walls: Entity[] = [];
  for (const definition of layout.walls) {
    const [id, p1, p2, holes] = definition as [string, [number, number], [number, number], [number, number, number, number, string][]];
    const alongX = p1[1] === p2[1];
    const axis = alongX ? 0 : 1;
    const cuts = id === 'north' ? [538, 681, 810] : id === 'bedrooms_south' ? [576, 681] : [];
    const endpoints = [p1[axis], ...cuts, p2[axis]];
    for (let i = 0; i < endpoints.length - 1; i++) {
      const a = endpoints[i], b = endpoints[i + 1];
      const mid = (a + b) / 2;
      const wallId = 'wall-' + id + (cuts.length ? '-' + i : '');
      const room = id === 'north' ? ['bath1', 'bed2', 'bed1', 'living'][i] : wallRooms[id] ?? '';
      const color = id === 'bed1_east' ? '#8d5caa' : id.startsWith('bath_') || id.startsWith('ensuite') ? '#dfd7dc'
        : ['south', 'kitchen_east', 'utility_west'].includes(id) ? '#e6dfd4' : '#b6a0ca';
      walls.push({
        id: wallId, name: labels[id] + (cuts.length ? ' · ' + (id === 'north' ? roomName(room) : String(i + 1)) : ''),
        room, kind: 'wall', position: point(alongX ? mid : p1[0], alongX ? p1[1] : mid),
        rotation: [0, alongX ? 0 : -90, 0], size: [(b - a) * scale, layout.wall_height_m, layout.wall_thickness_m],
        color, finish: 'Matte', pattern: 'Solid', structure: 'unverified', source: planSource,
      });
      holes.forEach(([start, end, bottom, top, type], index) => {
        if (start < a || end > b) return;
        const kind = type === 'door' ? 'door' : 'window';
        walls.push({
          id: wallId + '-opening-' + index, parent: wallId, name: id === 'kitchen_north' && kind === 'door' ? 'Kitchen arch' : kind === 'door' ? 'Door opening' : 'Window',
          room, kind, position: [((start + end) / 2 - mid) * scale, bottom, 0], rotation: [0, 0, 0],
          size: [(end - start) * scale, top - bottom, .065], color: kind === 'door' ? '#987b5c' : '#647079',
          finish: 'Satin', pattern: 'Solid', variant: id === 'kitchen_north' && kind === 'door' ? 'arch' : undefined, source: planSource,
        });
      });
    }
  }
  return walls;
}

function surfaces(): Entity[] {
  const extents = rooms.flatMap(room => room.rects);
  const floors = rooms.map((room): Entity => {
    const [a, b, c, d] = room.rects[0];
    const [x, , z] = point((a + c) / 2, (b + d) / 2);
    const wet = room.id.startsWith('bath');
    const kitchen = room.id === 'kitchen';
    return {
      id: 'floor-' + room.id, name: room.name + ' floor', room: room.id, kind: 'floor', position: [x, -.15, z], rotation: [0, 0, 0],
      size: [(c - a) * scale, .15, (d - b) * scale],
      pieces: room.rects.map(([left, top, right, bottom]) => {
        const [px, , pz] = point((left + right) / 2, (top + bottom) / 2);
        return [px - x, pz - z, (right - left) / (c - a), (bottom - top) / (d - b)];
      }),
      color: kitchen ? '#ab8961' : wet ? '#b2a6a0' : '#ede7dc',
      finish: 'Satin', pattern: kitchen ? 'Marble' : 'Ceramic', tileSize: kitchen ? .32 : .43, source: planSource,
    };
  });
  return [...floors, {
    id: 'ceiling-master', name: 'Apartment ceiling', room: '', kind: 'ceiling', position: [center[0], layout.wall_height_m, center[2]], rotation: [0, 0, 0],
    size: [11.035, .10, 8.247], color: '#f4eee7', finish: 'Matte', pattern: 'Solid',
    pieces: extents.map(([a, b, c, d]) => {
      const [x, , z] = point((a + c) / 2, (b + d) / 2);
      return [x - center[0], z - center[2], (c - a) * scale / 11.035, (d - b) * scale / 8.247];
    }),
    source: 'Walkthrough ceiling appearance. Height from repository estimate.',
  }];
}

function observed(id: string, room: string, name: string, kind: Kind, position: Vector, size: Vector, color: string, time: string, rotationY = 0, variant?: string): Entity {
  return { id, room, name, kind, position, size, color, rotation: [0, rotationY, 0], finish: 'Matte', pattern: 'Solid', source: visualSource(time), variant };
}

const furniture = [
  observed('sofa-main', 'living', 'Sage upholstered sofa', 'sofa', [7.19, 0, -6.55], [2.05, .9, .89], '#819790', '00:03–00:13', 90),
  observed('living-rug', 'living', 'Green bordered rug', 'rug', [8.91, .014, -6.88], [1.95, .02, 1.42], '#777d61', '00:03–00:13', 0, 'green'),
  observed('living-curtain', 'living', 'Navy living room curtains', 'curtain', [8.79, .08, -8.10], [2.55, 2.29, .16], '#1c2b45', '00:03–00:13'),
  observed('living-stool', 'living', 'Amber round stool', 'stool', [8.76, 0, -7.75], [.42, .43, .42], '#be813e', '00:03–00:13'),
  observed('living-fan', 'living', 'Living room ceiling fan', 'fan', [8.88, 2.47, -6.24], [1.34, .28, 1.34], '#3b3230', '00:03–00:13'),
  observed('living-cabinet', 'living', 'Dark storage unit', 'cabinet', [10.69, 0, -6.73], [1.44, 1.78, .52], '#3e2f2b', '00:03–00:13', -90),
  observed('living-side', 'living', 'Wood side cabinet', 'cabinet', [7.02, 0, -5.03], [.58, .89, .55], '#8f694b', '00:12–00:14', 90),
  observed('dining-table', 'dining', 'Dining table', 'table', [7.86, 0, -3.67], [1.43, .77, .90], '#946647', '00:13–00:16, 00:57–01:01, 01:18–01:20', 0, 'cloth'),
  observed('dining-chair-front', 'dining', 'Dining chair · near side', 'chair', [7.58, 0, -3.01], [.43, .85, .46], '#684d3d', '00:57–01:01', 180),
  observed('dining-chair-back', 'dining', 'Dining chair · far side', 'chair', [7.64, 0, -4.32], [.43, .85, .46], '#684d3d', '00:13–00:16', 0),
  observed('dining-bike', 'dining', 'Bicycle', 'bike', [10.36, 0, -4.47], [1.67, 1.04, .42], '#2a262b', '00:57–01:01, 01:20–01:24', 90),
  observed('near-kitchen-sofa', 'dining', 'Sofa by kitchen opening', 'sofa', [6.53, 0, -2.59], [1.49, .82, .76], '#8c9193', '00:15, 01:04–01:07', 180, 'throw'),
  observed('cream-bed', 'bed1', 'Cream upholstered bed', 'bed', [4.97, 0, -7.10], [1.12, .83, 2.03], '#e2d7bb', '00:38–00:45', 0, 'cream'),
  observed('pale-wardrobe', 'bed1', 'Pale tall cabinet', 'wardrobe', [6.28, 0, -7.40], [.57, 1.90, .76], '#b9bfc1', '00:40–00:45', -90),
  observed('bed1-curtain', 'bed1', 'Blue bedroom curtain', 'curtain', [5.33, .73, -8.10], [1.65, 1.57, .11], '#12314b', '00:38–00:45'),
  observed('blue-mat', 'bed1', 'Round woven mat', 'rug', [5.83, .012, -6.64], [.53, .013, .53], '#37546c', '00:40–00:45', 0, 'round'),
  observed('wood-bed', 'bed2', 'Wood bed with red bedding', 'bed', [3.52, 0, -7.10], [1.13, .92, 2.02], '#a05135', '00:24–00:30', 0, 'red'),
  observed('louvered-wardrobe', 'bed2', 'Louvered brown wardrobe', 'wardrobe', [1.87, 0, -7.64], [.66, 1.49, .52], '#655043', '00:24–00:30', 0, 'louver'),
  observed('colored-drawers', 'bed2', 'Multicolour drawer tower', 'drawers', [2.55, 0, -7.81], [.46, 1.02, .43], '#ddd4cb', '00:24–00:30'),
  observed('bed2-curtain', 'bed2', 'Blue bedroom curtain', 'curtain', [2.46, .74, -8.10], [1.98, 1.62, .12], '#265c7a', '00:24–00:30'),
  observed('bed2-rug', 'bed2', 'Red patterned bedroom rug', 'rug', [2.23, .013, -6.14], [1.20, .02, 1.65], '#97665b', '00:24–00:30', 0, 'red'),
  observed('patterned-bed', 'bed3', 'Bed with dotted cover', 'bed', [1.10, 0, -2.57], [1.36, .8, 1.95], '#8b5540', '00:51–00:57', -90, 'dotted'),
  observed('bed3-curtain', 'bed3', 'Dark bedroom curtain', 'curtain', [.13, .74, -3.37], [1.60, 1.58, .12], '#20304c', '00:51–00:57', 90),
  observed('bed3-wardrobe', 'bed3', 'Tall wooden wardrobe', 'wardrobe', [.43, 0, -4.12], [.68, 1.9, .55], '#8e5b43', '00:55–00:57', 180),
  observed('hall-dresser', 'passage', 'Wood dresser and mirror', 'dresser', [3.59, 0, -4.29], [.88, 1.67, .43], '#6c4435', '00:46–00:49', 0),
  observed('kitchen-sink', 'kitchen', 'Sink and dark timber base cabinets', 'sink', [5.35, 0, -.37], [2.19, .88, .63], '#633b2e', '01:07–01:14', 180),
  observed('kitchen-uppers', 'kitchen', 'Upper kitchen cabinets', 'cabinet', [5.35, 1.54, -.24], [1.84, .74, .35], '#673d2e', '01:07–01:14', 180),
  observed('kitchen-counter', 'kitchen', 'Kitchen side counter', 'counter', [7.86, 0, -.91], [1.58, .87, .61], '#643c2a', '01:10–01:14', -90),
  observed('kitchen-fridge', 'kitchen', 'White refrigerator', 'fridge', [7.49, 0, -1.66], [.66, 1.70, .68], '#e2e3de', '01:11–01:14', 180),
  observed('utility-washer', 'utility', 'Top-load washing machine', 'washer', [2.63, 0, -.91], [.62, .9, .64], '#374041', '01:14–01:17', 90),
  { ...observed('bath2-tile-band', 'bath2', 'Burgundy wall tile band', 'box', [3.15, 0, -1.792], [1.73, .92, .03], '#803746', '01:03–01:05'), pattern: 'Ceramic' as const, finish: 'Satin' as const, tileSize: .19, arch: true },
  { ...observed('kitchen-backsplash', 'kitchen', 'Light kitchen backsplash', 'box', [5.35, .87, -.072], [2.20, .67, .018], '#ece6dc', '01:07–01:14'), pattern: 'Ceramic' as const, finish: 'Satin' as const, tileSize: .24, arch: true },
  observed('bath2-toilet', 'bath2', 'Burgundy toilet', 'toilet', [3.59, 0, -2.14], [.43, .75, .67], '#743944', '01:03–01:05', 180),
];

export const original: readonly Entity[] = [...surfaces(), ...architecture(), ...furniture];
export const originalProjectName = 'Original apartment';
export const cloneOriginal = (): Entity[] => structuredClone([...original]);

type Preset = [string, Kind, Vector, string, string?];
export const catalogs = {
  Furniture: [
    ['Sofa', 'sofa', [2.1, .86, .88], '#a09b89'], ['Dining table', 'table', [1.5, .76, .93], '#986547'],
    ['Dining chair', 'chair', [.48, .9, .48], '#946747'], ['Bed', 'bed', [1.55, .83, 2.05], '#9c735d'],
    ['Mattress', 'box', [1.5, .24, 2], '#eeece6'], ['Wardrobe', 'wardrobe', [1.2, 1.94, .59], '#b99b7c'],
    ['TV cabinet', 'cabinet', [1.5, .45, .44], '#98775a'], ['Television', 'tv', [1.2, .73, .085], '#24272e'], ['Coffee table', 'table', [1.05, .42, .56], '#97684c'],
    ['Shelf', 'cabinet', [.8, 1.35, .4], '#aa8c70', 'open'], ['Kitchen counter', 'counter', [1.2, .9, .64], '#845d45'],
    ['Refrigerator', 'fridge', [.7, 1.76, .7], '#eeeeea'], ['Washing machine', 'washer', [.64, .91, .65], '#b3b5b4'],
  ],
  Objects: [
    ['Rug', 'rug', [1.5, .018, 1.1], '#b38f77'], ['Curtain', 'curtain', [1.6, 2.1, .12], '#2f4163'],
    ['Mirror', 'mirror', [.6, .89, .055], '#9c7462'], ['Clothes rack', 'rack', [1.22, 1.56, .58], '#46474b'],
    ['Stool', 'stool', [.45, .44, .45], '#b47653'], ['Storage drawers', 'drawers', [.5, 1.01, .45], '#e1ded7'],
    ['Custom box', 'box', [.62, .62, .62], '#bf9175'], ['Custom cylinder', 'cylinder', [.65, .65, .65], '#a798b5'],
    ['Custom sphere', 'sphere', [.64, .64, .64], '#a6a6ac'],
  ],
  Architecture: [
    ['Wall / partition', 'wall', [2.1, 2.8, .12], '#ded3e2'], ['Door opening', 'door', [.85, 2.1, .065], '#93694e'],
    ['Hinged door', 'door', [.88, 2.1, .065], '#93694e', 'hinged'], ['Sliding door', 'door', [1.25, 2.1, .065], '#93694e', 'sliding'], ['Window', 'window', [1.05, 1.03, .065], '#697681'],
    ['Room floor', 'floor', [2.7, .15, 2.7], '#dfd6c9'], ['Decorative panel', 'box', [1.1, 2.1, .08], '#b18b75', 'panel'],
    ['False ceiling', 'ceiling', [2.2, .12, 2.3], '#f1e9e1'],
  ],
  Lighting: [
    ['Ceiling light', 'light', [.36, .14, .36], '#ffe5b9', 'ceiling'],
    ['Floor lamp', 'light', [.44, 1.55, .44], '#ffe5b9', 'lamp'],
    ['Wall light', 'light', [.26, .37, .24], '#ffd8a8', 'wall'],
  ],
} satisfies Record<string, Preset[]>;

export function itemFromPreset(preset: Preset, room: string, wall?: Entity): Entity {
  const [name, kind, size, color, variant] = preset;
  const zone = rooms.find(item => item.id === room) ?? rooms[0];
  const [x, , z] = point(...zone.anchor);
  const opening = isOpening(kind);
  return {
    id: crypto.randomUUID(), name, kind, size: [...size], color, room: wall?.room ?? zone.id, variant,
    position: wall && opening ? [0, kind === 'window' ? .95 : 0, 0] : [x, kind === 'mirror' ? 1 : kind === 'ceiling' || variant === 'ceiling' ? 2.65 : kind === 'floor' ? -.15 : variant === 'wall' ? 1.65 : 0, z],
    rotation: [0, 0, 0], finish: 'Matte', pattern: 'Solid', parent: opening ? wall?.id : undefined,
    structure: kind === 'wall' ? 'proposed' : undefined, arch: variant === 'panel',
    light: kind === 'light' ? { intensity: 8, temperature: 3000 } : undefined,
  };
}
