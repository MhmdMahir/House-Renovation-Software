import { cloneOriginal, rooms, type Entity } from './scene';
import type { CameraPose } from './viewport';

export const categories = ['Paint', 'Flooring', 'Furniture', 'Cabinetry', 'Electrical', 'Lighting', 'Installation', 'Contractor', 'Miscellaneous'] as const;
export type Cost = { id: string; name: string; room: string; category: string; type: 'Material' | 'Labour'; amount: number; verified: boolean };
export type CameraBookmark = { id: string; name: string; pose: CameraPose };
export type RoomBookmark = { id: string; name: string; room: string; entities: Entity[] };
export type ProjectState = { entities: Entity[]; costs: Cost[]; cameras: CameraBookmark[]; roomVersions: RoomBookmark[]; night: boolean };
export type Revision = { id: string; date: string; state: ProjectState };
export type Project = { id: string; name: string; state: ProjectState; revisions: Revision[]; modified: string };
export type Collection = { active: string; projects: Project[] };

export function newProject(name: string, state?: ProjectState): Project {
  return {
    id: crypto.randomUUID(), name, modified: new Date().toISOString(), revisions: [],
    state: state ? structuredClone(state) : { entities: cloneOriginal(), costs: [], cameras: [], roomVersions: [], night: false },
  };
}

let connection: Promise<IDBDatabase> | undefined;
function db() {
  connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('saujana-studio', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Storage is blocked by another browser tab.'));
  });
  return connection;
}
export async function loadCollection(): Promise<Collection | undefined> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const request = database.transaction('workspace').objectStore('workspace').get('projects');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function saveCollection(collection: Collection) {
  const database = await db();
  return new Promise<void>((resolve, reject) => {
    const transaction = database.transaction('workspace', 'readwrite');
    transaction.objectStore('workspace').put(collection, 'projects');
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const tuple = (value: unknown): value is [number, number, number] => Array.isArray(value) && value.length === 3 && value.every(number => typeof number === 'number' && Number.isFinite(number));
const knownKinds = new Set(['floor','wall','door','window','ceiling','sofa','table','chair','bed','wardrobe','dresser','cabinet','counter','sink','fridge','washer','curtain','rug','bike','stool','drawers','fan','light','toilet','box','cylinder','sphere','rack','tv','mirror','model']);
const string = (value: unknown) => typeof value === 'string';
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const knownRooms = new Set(['', ...rooms.map(room => room.id)]);

function validEntities(items: unknown): items is Entity[] {
  if (!Array.isArray(items)) return false;
  const ids = new Set<string>();
  for (const item of items) {
    if (!item || !string(item.id) || ids.has(item.id) || !string(item.name) || !knownRooms.has(item.room) || !knownKinds.has(item.kind)) return false;
    if (![item.position, item.rotation, item.size].every(tuple) || item.size.some((value: number) => value < .01 || value > 100)) return false;
    if (typeof item.color !== 'string' || !/^#[a-f\d]{6}$/i.test(item.color)) return false;
    if (!['Matte','Satin','Gloss','Textured','Metal'].includes(item.finish)) return false;
    if (!['Solid','Ceramic','Porcelain','Vinyl','SPC','Laminate','Wood','Marble','Concrete','Mosaic','Terrazzo','Fabric'].includes(item.pattern)) return false;
    if (item.pieces !== undefined && (!Array.isArray(item.pieces) || item.pieces.some((piece: unknown) => !Array.isArray(piece) || piece.length !== 4 || !piece.every(finite) || piece[2] <= 0 || piece[3] <= 0))) return false;
    if (item.texture && (typeof item.texture !== 'string' || !/^data:image\/(png|jpeg|webp|gif);base64,/i.test(item.texture))) return false;
    if (item.asset && (!['obj','gltf','glb'].includes(item.asset.format) || !string(item.asset.data) || (item.asset.format === 'glb' && !/^data:[^,]*;base64,/.test(item.asset.data)))) return false;
    if (item.light && (!finite(item.light.intensity) || !finite(item.light.temperature) || item.light.intensity < 0 || item.light.temperature < 1500 || item.light.temperature > 10000)) return false;
    if (item.tileSize !== undefined && (!finite(item.tileSize) || item.tileSize <= 0)) return false;
    if (item.tileAngle !== undefined && !finite(item.tileAngle)) return false;
    ids.add(item.id);
  }
  const lookup = new Map(items.map(item => [item.id, item]));
  return items.every(item => !item.parent || (item.parent !== item.id && !lookup.get(item.parent)?.parent && lookup.get(item.parent)?.kind === 'wall' && (item.kind === 'door' || item.kind === 'window')));
}

function validState(state: ProjectState) {
  return state && validEntities(state.entities) && typeof state.night === 'boolean' &&
    Array.isArray(state.costs) && state.costs.every(cost => cost && string(cost.id) && string(cost.name) && knownRooms.has(cost.room) && categories.some(category => category === cost.category) && ['Labour','Material'].includes(cost.type) && finite(cost.amount) && cost.amount >= 0 && typeof cost.verified === 'boolean') &&
    Array.isArray(state.cameras) && state.cameras.every(camera => camera?.pose && string(camera.id) && string(camera.name) && ['2d','3d','walk'].includes(camera.pose.view) && [camera.pose.position,camera.pose.rotation,camera.pose.target].every(tuple) && finite(camera.pose.zoom) && camera.pose.zoom > 0) &&
    Array.isArray(state.roomVersions) && state.roomVersions.every(room => room && string(room.id) && string(room.name) && knownRooms.has(room.room) && validEntities(room.entities));
}
export function importProject(data: string) {
  const file = JSON.parse(data);
  if (file?.schema !== 1 || typeof file.project?.name !== 'string' || !validState(file.project.state)) throw new Error('Choose a valid Saujana Studio project export.');
  const project = newProject(file.project.name.trim() || 'Imported project', file.project.state);
  if (Array.isArray(file.project.revisions)) {
    project.revisions = file.project.revisions.filter((revision: Revision) => revision && typeof revision.date === 'string' && Number.isFinite(Date.parse(revision.date)) && validState(revision.state))
      .map((revision: Revision) => ({ ...revision, id: crypto.randomUUID() }));
  }
  return project;
}
export function dataURL(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
