import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Armchair, BedDouble, Box, BrickWall, Camera, Check, ChevronDown, ChevronRight, CircleHelp, Cloud, Compass, CookingPot,
  Crosshair, DoorOpen, Expand, FlipHorizontal2, Footprints, FolderOpen, Grid2X2, House, Lamp, Layers3, LayoutGrid,
  LockKeyhole, Maximize, Minus, Moon, MousePointer2, Move, Palette, Plus, Redo2, RotateCw, Ruler, Save,
  ScanLine, Settings2, ShowerHead, Sun, Undo2, Utensils, WashingMachine,
} from 'lucide-react';
import * as T from 'three';
import { Inspector } from './inspector';
import { Bookmarks, CostEstimator, Dialog, Library, Projects, type Catalog, type Preset } from './panels';
import { dataURL, download, importProject, loadCollection, newProject, saveCollection, type Collection, type ProjectState } from './projects';
import { cloneOriginal, isArchitecture, isOpening, itemFromPreset, original, originalProjectName, roomArea, roomName, rooms, type Entity, type Vector } from './scene';
import { parseAsset } from './meshes';
import { createViewport, type RenderSettings, type Tool, type View, type ViewportAPI } from './viewport';
import './style.css';

const moves = [
  { id: 'select', name: 'Select', key: 'V', icon: MousePointer2 },
  { id: 'move', name: 'Move', key: 'G', icon: Move },
  { id: 'rotate', name: 'Rotate', key: 'R', icon: RotateCw },
  { id: 'scale', name: 'Scale', key: 'S', icon: Maximize },
  { id: 'measure', name: 'Measure', key: 'M', icon: Ruler },
] as const;
const roomIcons: Record<string, typeof Armchair> = { living: Armchair, dining: Utensils, kitchen: CookingPot, bed1: BedDouble, bed2: BedDouble, bed3: BedDouble, bath1: ShowerHead, bath2: ShowerHead, utility: WashingMachine, passage: DoorOpen, entry: DoorOpen };
const mainRooms = rooms.filter(room => room.id !== 'passage' && room.id !== 'entry');
type Panel = 'library' | 'projects' | 'cost' | 'bookmarks' | 'reference' | 'delete-project' | 'restore-original';
type EditorMode = 'Object' | 'Room' | 'Architecture' | 'Material' | 'Furniture' | 'Construction' | 'Free design' | 'Walkthrough' | 'Measurement' | 'Lighting';
const modes: EditorMode[] = ['Object', 'Room', 'Architecture', 'Material', 'Furniture', 'Construction', 'Free design', 'Walkthrough', 'Measurement', 'Lighting'];
const initial = (() => {
  const project = newProject('Renovation 01');
  return { active: project.id, projects: [project] };
})();
const appearance = ({ color, finish, pattern, texture, tileSize, tileAngle }: Partial<Entity>) => ({ color, finish, pattern, texture, tileSize, tileAngle });
const hasChange = (one: Entity, patch: Partial<Entity>) => Object.entries(patch).some(([key, value]) => JSON.stringify(one[key as keyof Entity]) !== JSON.stringify(value));

function ToolButton({ title, active, disabled, className = '', children, onClick, pressed }:
  { title: string; active?: boolean; disabled?: boolean; className?: string; children: ReactNode; onClick: () => void; pressed?: boolean }) {
  return <button title={title} aria-label={title.split(' (')[0]} aria-pressed={pressed ?? active} disabled={disabled}
    className={'icon-button ' + (active ? 'active ' : '') + className} onClick={onClick}>{children}</button>;
}

function App() {
  const [collection, setCollection] = useState<Collection>(initial);
  const shared = useRef(collection);
  const history = useRef(new Map<string, { past: ProjectState[]; future: ProjectState[] }>());
  const [loaded, setLoaded] = useState(false);
  const [storage, setStorage] = useState<'loading' | 'pending' | 'saved' | 'error'>('loading');
  const [room, setRoom] = useState('');
  const [selection, setSelection] = useState(['dining-table']);
  const [tab, setTab] = useState<'properties' | 'objects'>('properties');
  const [view, setView] = useState<View>('3d');
  const [tool, setTool] = useState<Tool>('select');
  const [editorMode, setEditorMode] = useState<EditorMode>('Object');
  const [originalOnly, setOriginalOnly] = useState(false);
  const [compare, setCompare] = useState<RenderSettings['compare']>(null);
  const [split, setSplit] = useState(.50);
  const [compareId, setCompareId] = useState('');
  const [interiorPreview, setInteriorPreview] = useState(false);
  const [walkLocked, setWalkLocked] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [modelError, setModelError] = useState(false);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [catalog, setCatalog] = useState<Catalog>('Furniture');
  const [replace, setReplace] = useState(false);
  const [deleteId, setDeleteId] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showRooms, setShowRooms] = useState(true);
  const [compactPanel, setCompactPanel] = useState<'rooms' | 'inspector' | ''>('');
  const [opts, setOpts] = useState({ grid: true, snap: true, snapToWall: false, collision: false, surface: false, cutaway: true, labels: true });
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const labelHost = useRef<HTMLDivElement>(null);
  const viewport = useRef<ViewportAPI | null>(null);
  const clipboard = useRef<Entity[]>([]);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const project = collection.projects.find(project => project.id === collection.active)!;
  const projectState = project.state;
  const compareProject = collection.projects.find(item => item.id === compareId && item.id !== project.id);
  const items = originalOnly ? [...original] : projectState.entities;
  const selected = items.find(item => item.id === selection[0]);
  const readOnly = originalOnly || !!compare;
  const journal = history.current.get(project.id);
  const displayName = originalOnly ? originalProjectName : project.name;
  const libRoom = room || selected?.room || 'living';

  function updateCollection(next: Collection) {
    shared.current = next;
    setCollection(next);
  }
  useEffect(() => {
    let disposed = false;
    void loadCollection().then(next => {
      if (disposed) return;
      if (next?.projects.some(project => project.id === next.active)) updateCollection(next);
    }).catch(() => { if (!disposed) setStorage('error'); }).finally(() => { if (!disposed) setLoaded(true); });
    return () => { disposed = true; };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    let active = true;
    setStorage('pending');
    void saveCollection(collection).then(() => { if (active) setStorage('saved'); }).catch(() => { if (active) setStorage('error'); });
    return () => { active = false; };
  }, [collection, loaded]);

  function report(value: string) {
    setMessage(value);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMessage(''), 3900);
  }
  function mutate(id: string, update: (state: ProjectState) => ProjectState, allowOriginal = false) {
    if ((!allowOriginal && readOnly) || !loaded) return false;
    const now = shared.current;
    const active = now.projects.find(entry => entry.id === id);
    if (!active) return false;
    const next = update(active.state);
    if (next === active.state) return false;
    const versions = history.current.get(id) ?? { past: [], future: [] };
    versions.past.push(active.state);
    if (versions.past.length > 75) versions.past.shift();
    versions.future = [];
    history.current.set(id, versions);
    updateCollection({ ...now, projects: now.projects.map(entry => entry.id === id ? { ...entry, modified: new Date().toISOString(), state: next } : entry) });
    return true;
  }
  function amend(update: (state: ProjectState) => ProjectState, allowOriginal = false) { return mutate(project.id, update, allowOriginal); }
  function travel(back: boolean) {
    if (readOnly) return;
    const now = shared.current;
    const active = now.projects.find(entry => entry.id === now.active)!;
    const stack = history.current.get(active.id);
    if (!stack) return;
    const source = back ? stack.past : stack.future;
    const target = back ? stack.future : stack.past;
    const state = source.pop();
    if (!state) return;
    target.push(active.state);
    updateCollection({ ...now, projects: now.projects.map(entry => entry.id === active.id ? { ...entry, state, modified: new Date().toISOString() } : entry) });
    setSelection(ids => ids.filter(id => state.entities.some(item => item.id === id)));
  }
  function commitEntities(changes: Record<string, Partial<Entity>>) {
    amend(state => {
      let changed = false;
      const entities = state.entities.map(item => {
        const patch = changes[item.id];
        if (!patch || item.locked || !hasChange(item, patch)) return item;
        changed = true;
        return { ...item, ...patch };
      });
      return changed ? { ...state, entities } : state;
    });
  }
  function choose(id: string | null, extend = false) {
    if (!id) {
      if (!extend) setSelection([]);
      return;
    }
    const item = items.find(entry => entry.id === id);
    if (!item) return;
    const ids = item.group ? [item.id, ...items.filter(entry => entry.group === item.group && entry.id !== item.id).map(entry => entry.id)] : [id];
    setSelection(current => !extend ? ids : current.includes(id) ? current.filter(value => !ids.includes(value)) : [...current, ...ids.filter(value => !current.includes(value))]);
    setTab('properties');
  }
  function chooseRoom(id: string) {
    setRoom(id);
    viewport.current?.focus(id);
    setCompactPanel('');
    if (['Room', 'Material'].includes(editorMode)) {
      const floor = items.find(item => item.kind === 'floor' && item.room === id);
      if (floor) choose(floor.id);
    }
  }
  function edit(patch: Partial<Entity>) {
    if (!selected || (selected.locked && patch.locked !== false && patch.hidden === undefined)) return;
    amend(state => {
      const props = ['locked', 'hidden', 'color', 'finish', 'pattern', 'texture', 'tileSize', 'tileAngle'];
      const multi = Object.keys(patch).every(key => props.includes(key));
      const targets = multi ? selection : [selected.id];
      let changed = false;
      const entities = state.entities.map(item => {
        if (!targets.includes(item.id) || (item.locked && patch.locked !== false && patch.hidden === undefined) || !hasChange(item, patch)) return item;
        changed = true;
        return { ...item, ...patch };
      });
      return changed ? { ...state, entities } : state;
    });
  }
  function applySurface(patch: Partial<Entity>, scope: 'room' | 'all') {
    if (!selected) return;
    const update = appearance(patch);
    commitEntities(Object.fromEntries(items.filter(item => item.kind === selected.kind && (scope === 'all' || item.room === selected.room)).map(item => [item.id, update])));
  }
  function copy() {
    const roots = items.filter(item => selection.includes(item.id));
    const includesParent = new Set(roots.map(item => item.id));
    clipboard.current = structuredClone(items.filter(item => includesParent.has(item.id) || (item.parent && includesParent.has(item.parent))));
    return clipboard.current;
  }
  function paste(source = clipboard.current) {
    if (readOnly || !source.length) return;
    const ids = new Map(source.map(item => [item.id, crypto.randomUUID()]));
    const groups = new Map<string, string>();
    const pasted = source.map(item => {
      if (item.group && !groups.has(item.group)) groups.set(item.group, crypto.randomUUID());
      const offset: Vector = item.parent && ids.has(item.parent) ? [...item.position] : [item.position[0] + .28, item.position[1], item.position[2] + (item.parent ? 0 : .28)];
      return { ...structuredClone(item), id: ids.get(item.id)!, name: item.name + ' copy', parent: item.parent ? ids.get(item.parent) ?? item.parent : undefined,
        locked: false, group: item.group ? groups.get(item.group) : undefined, position: offset };
    });
    const currentIds = new Set([...items.map(item => item.id), ...pasted.map(item => item.id)]);
    const valid = pasted.filter(item => !item.parent || currentIds.has(item.parent));
    if (amend(state => valid.length ? { ...state, entities: [...state.entities, ...valid] } : state)) {
      setSelection(valid.filter(item => !item.parent || !valid.some(parent => parent.id === item.parent)).map(item => item.id));
      setTab('properties');
    }
  }
  function remove() {
    const ids = new Set(items.filter(item => selection.includes(item.id) && !item.locked &&
      !items.some(child => child.parent === item.id && child.locked)).map(item => item.id));
    if (!ids.size) return;
    if (amend(state => ({ ...state, entities: state.entities.filter(item => !ids.has(item.id) && (!item.parent || !ids.has(item.parent))) }))) setSelection([]);
  }
  function setGroup(ungroup: boolean) {
    const group = ungroup ? undefined : crypto.randomUUID();
    const targets = items.filter(item => selection.includes(item.id) && !item.parent && !item.locked);
    if (!ungroup && targets.length < 2) return;
    commitEntities(Object.fromEntries(targets.map(item => [item.id, { group }])));
  }
  function align(axis: number) {
    if (!selected) return;
    commitEntities(Object.fromEntries(items.filter(item => selection.includes(item.id) && item.parent === selected.parent).map(item => {
      const position = [...item.position] as Vector;
      position[axis] = selected.position[axis];
      return [item.id, { position }];
    })));
  }

  function openLibrary(name: Catalog, replacement = false) {
    if (readOnly) { report('Open your renovation project to edit the scene.'); return; }
    setCatalog(name);
    setReplace(replacement);
    setPanel('library');
  }
  const activeWall = selected?.kind === 'wall' && !selected.locked ? selected : undefined;
  function putItem(item: Entity) {
    const swapping = replace && selected && !selected.locked && !isArchitecture(selected);
    const next = swapping ? { ...item, id: selected.id, room: selected.room, position: selected.position, rotation: selected.rotation, group: selected.group } : item;
    if (amend(state => ({ ...state, entities: swapping ? state.entities.map(entry => entry.id === selected.id ? next : entry) : [...state.entities, next] }))) {
      setSelection([next.id]);
      setTab('properties');
      setPanel(null);
      if (view === 'walk') changeView('3d');
      setTool('select');
    }
  }
  function addPreset(preset: Preset) {
    const wall = isOpening(preset[1]) ? activeWall : undefined;
    if (isOpening(preset[1]) && !wall) return;
    const item = itemFromPreset(preset, libRoom, wall);
    if (wall && (wall.size[0] <= .06 || wall.size[1] <= .04)) {
      report('Increase this wall’s size before adding an opening.');
      return;
    }
    if (wall) {
      item.size[0] = Math.min(item.size[0], wall.size[0] - .05);
      item.position[1] = Math.min(item.position[1], Math.max(0, wall.size[1] - .10));
      item.size[1] = Math.min(item.size[1], wall.size[1] - item.position[1]);
      const openings = items.filter(entry => entry.parent === wall.id && !entry.hidden).sort((a, b) => a.position[0] - b.position[0]);
      const fit = item.size[0];
      let left = -wall.size[0] / 2 + .025;
      let placed = false;
      for (const opening of [...openings, { position: [wall.size[0] / 2 + .025], size: [0] }]) {
        const edge = opening.position[0] - opening.size[0] / 2 - .025;
        if (edge - left >= fit) { item.position[0] = left + fit / 2; placed = true; break; }
        left = Math.max(left, opening.position[0] + opening.size[0] / 2 + .025);
      }
      if (!placed) item.position[0] = 0;
    }
    putItem(item);
  }
  async function addModel(file: File) {
    try {
      const format = file.name.split('.').pop()?.toLowerCase();
      if (format !== 'glb' && format !== 'gltf' && format !== 'obj') throw new Error('Choose a GLB, self-contained glTF, or OBJ model.');
      const asset = { format, data: format === 'glb' ? await dataURL(file) : await file.text() } as NonNullable<Entity['asset']>;
      const model = await parseAsset(asset);
      const bounds = new T.Box3().setFromObject(model);
      if (bounds.isEmpty()) throw new Error('This file does not contain any renderable geometry.');
      const size = bounds.getSize(new T.Vector3()).toArray().map(value => Math.max(.01, Math.min(100, value))) as Vector;
      putItem({ ...itemFromPreset([file.name.replace(/\.[^.]+$/, ''), 'model', size, '#ffffff'], libRoom), asset });
    } catch (error) { report(error instanceof Error ? error.message : 'The model could not be loaded.'); }
  }
  async function uploadTexture(file: File) {
    try {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Choose a PNG, JPEG, WebP or GIF texture.');
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      edit({ texture: canvas.toDataURL('image/webp', .86) });
    } catch (error) { report(error instanceof Error ? error.message : 'The texture could not be read.'); }
  }
  function changeView(next: View) {
    setInteriorPreview(false);
    setView(next);
    viewport.current?.setView(next);
    if (next === 'walk') {
      setCompare(null);
      setEditorMode('Walkthrough');
    } else if (editorMode === 'Walkthrough') setEditorMode('Object');
  }
  function setMode(next: EditorMode) {
    setEditorMode(next);
    if (next === 'Object') setTool('select');
    if (next === 'Room') { setTool('select'); if (room) { const target = items.find(item => item.kind === 'floor' && item.room === room); if (target) choose(target.id); } }
    if (next === 'Architecture') { setTool('select'); setTab('objects'); }
    if (next === 'Construction') openLibrary('Architecture');
    if (next === 'Material') materialMode('wall');
    if (next === 'Furniture') openLibrary('Furniture');
    if (next === 'Lighting') openLibrary('Lighting');
    if (next === 'Measurement') setTool('measure');
    if (next === 'Walkthrough') changeView('walk');
    else if (view === 'walk') { setView('3d'); viewport.current?.setView('3d'); }
    if (next === 'Free design') {
      setOpts(options => ({ ...options, collision: false, snap: false, snapToWall: false, surface: false }));
      setTool('move');
    }
  }
  function materialMode(kind: 'wall' | 'floor') {
    setEditorMode('Material');
    setTool('select');
    const target = items.find(item => item.kind === kind && item.room === libRoom) ?? items.find(item => item.kind === kind);
    if (target) choose(target.id);
  }

  function save() {
    if (!loaded || readOnly) return;
    const now = shared.current;
    const active = now.projects.find(entry => entry.id === now.active)!;
    const revision = { id: crypto.randomUUID(), date: new Date().toISOString(), state: active.state };
    const revisions = active.revisions[0]?.state === active.state ? active.revisions : [revision, ...active.revisions];
    const next = { ...now, projects: now.projects.map(entry => entry.id === now.active ? { ...entry, revisions } : entry) };
    updateCollection(next);
    void saveCollection(next).then(() => report('Project version saved.')).catch(() => report('Browser storage failed. Export your project to save a copy.'));
  }
  function openProject(id: string) {
    if (!loaded) return;
    updateCollection({ ...shared.current, active: id });
    setOriginalOnly(false);
    setCompare(null);
    setSelection([]);
    setPanel(null);
  }
  function addProject(name: string, state?: ProjectState) {
    if (!loaded) return;
    const created = newProject(name, state);
    updateCollection({ active: created.id, projects: [...shared.current.projects, created] });
    setOriginalOnly(false);
    setCompare(null);
    setSelection(['dining-table']);
    setPanel(null);
  }
  function renameProject(id: string, name: string) {
    const now = shared.current;
    if (now.projects.find(entry => entry.id === id)?.name === name) return;
    updateCollection({ ...now, projects: now.projects.map(entry => entry.id === id ? { ...entry, name } : entry) });
  }
  function deleteProject() {
    const now = shared.current;
    const projects = now.projects.filter(entry => entry.id !== deleteId);
    if (!projects.length) projects.push(newProject('Renovation 01'));
    updateCollection({ projects, active: now.active === deleteId ? projects[0].id : now.active });
    history.current.delete(deleteId);
    if (now.active === deleteId) { setSelection([]); setOriginalOnly(false); setCompare(null); }
    setPanel('projects');
  }
  async function importFile(file: File) {
    try {
      const restored = importProject(await file.text());
      for (const item of restored.state.entities) if (item.asset) await parseAsset(item.asset);
      updateCollection({ active: restored.id, projects: [...shared.current.projects, restored] });
      setSelection([]);
      setOriginalOnly(false);
      setCompare(null);
      setPanel(null);
    } catch (error) { report(error instanceof Error ? error.message : 'The project file could not be opened.'); }
  }
  function exportFile() {
    const name = (project.name.replace(/[^a-z\d -]/gi, '').trim() || 'renovation').replaceAll(' ', '-');
    download(new Blob([JSON.stringify({ schema: 1, project }, null, 2)], { type: 'application/json' }), name + '.saujana.json');
  }
  async function screenshot() {
    const blob = await viewport.current?.screenshot();
    if (blob) download(blob, 'saujana-' + (originalOnly ? 'original' : 'renovation') + '.png');
  }
  function restoreOriginal() {
    if (amend(state => ({ ...state, entities: cloneOriginal(), night: false }), true)) {
      setOriginalOnly(false); setCompare(null); setPanel(null); setSelection(['dining-table']);
      report('The original model was restored to this project.');
    }
  }
  function restoreRoom(entities: Entity[], room: string) {
    amend(state => {
      const restoreIds = new Set(entities.map(item => item.id));
      const kept = state.entities.filter(item => item.room !== room && !restoreIds.has(item.id));
      const merged = [...kept, ...structuredClone(entities)];
      const ids = new Set(merged.map(item => item.id));
      return { ...state, entities: merged.filter(item => !item.parent || ids.has(item.parent)) };
    });
    report(roomName(room) + ' version restored.');
  }

  const handlers = useRef({ choose, chooseRoom, commitEntities, report });
  handlers.current = { choose, chooseRoom, commitEntities, report };
  useEffect(() => {
    try {
      const api = createViewport(host.current!, labelHost.current!, stage.current!, {
        select: (id, extend) => handlers.current.choose(id, extend),
        room: id => handlers.current.chooseRoom(id),
        transform: updates => handlers.current.commitEntities(updates),
        measure: setDistance, locked: setWalkLocked, message: value => handlers.current.report(value),
      });
      viewport.current = api;
      return () => { api.dispose(); viewport.current = null; };
    } catch {
      setModelError(true);
    }
  }, []);
  useEffect(() => { viewport.current?.setEntities(originalOnly ? original : projectState.entities, original); }, [projectState.entities, originalOnly]);
  useEffect(() => {
    viewport.current?.setSettings({ ...opts, selection, tool: originalOnly && !['select', 'measure'].includes(tool) ? 'select' : tool, night: !originalOnly && projectState.night, roomMode: editorMode === 'Room', compare, split });
  }, [opts, selection, tool, editorMode, projectState.night, originalOnly, compare, split]);
  useEffect(() => {
    if (compare) viewport.current?.setComparison(compareProject?.state.entities, compareProject?.state.night);
  }, [compare, compareProject]);

  const keyboard = useRef<(event: KeyboardEvent) => void>(() => {});
  keyboard.current = event => {
    const target = event.target;
    if (panel || walkLocked || (target instanceof HTMLElement && (/INPUT|SELECT|TEXTAREA/.test(target.tagName) || target.isContentEditable))) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey || event.metaKey) {
      if (key === 's') { event.preventDefault(); save(); }
      else if (key === 'z' || key === 'y') { event.preventDefault(); travel(key === 'z' && !event.shiftKey); }
      else if (key === 'c' && selection.length) { event.preventDefault(); copy(); }
      else if (key === 'v' && clipboard.current.length) { event.preventDefault(); paste(); }
      else if (key === 'd' && selection.length) { event.preventDefault(); paste(copy()); }
    } else {
      if (key === 'delete' || key === 'backspace') { if (selection.length) { event.preventDefault(); remove(); } }
      else if (key === 'escape') { setSelection([]); setSettingsOpen(false); viewport.current?.clearMeasure(); }
      else {
        const command = moves.find(move => move.key.toLowerCase() === key);
        if (command && view !== 'walk') setTool(command.id);
      }
    }
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyboard.current(event);
    window.addEventListener('keydown', listener);
    return () => { window.removeEventListener('keydown', listener); clearTimeout(toastTimer.current); };
  }, []);

  const roomProps = (id: string) => ({ className: 'side-link ' + (room === id ? 'active' : ''), onClick: () => chooseRoom(id) });
  const openCompare = () => {
    if (compare) setCompare(null);
    else {
      setOriginalOnly(false);
      if (view === 'walk') changeView('3d');
      setCompareId('');
      setCompare('slider');
      setSplit(.5);
    }
  };

  return <main className="studio">
    <header className="topbar">
      <div className="brand"><div className="brand-mark"><House size={22} strokeWidth={1.9}/><i/></div><span>Saujana<span className="brand-secondary"> Studio</span></span></div>
      <div className="breadcrumb"><span>Projects</span><ChevronRight size={13}/><button onClick={() => setPanel('projects')}>{displayName}<ChevronDown size={13}/></button></div>
      <div className="top-actions">
        <span className={'save-status ' + (storage === 'error' ? 'error' : '')}>{storage === 'saved' ? <Check size={14}/> : <Cloud size={15}/>}
          {storage === 'saved' ? 'All changes saved' : storage === 'error' ? 'Storage unavailable' : 'Saving changes…'}</span>
        <button className="primary-button save-button" onClick={save} disabled={!loaded || readOnly}><Save size={15}/> Save project</button>
      </div>
    </header>

    <div className="shell">
      <aside className={'sidebar ' + (compactPanel === 'rooms' ? 'mobile-open' : '')} aria-label="Project navigation">
        <div className="side-project">
          <div className="side-caption">PROJECT</div>
          <button className="project-card" onClick={() => setPanel('projects')}><span className="project-card-icon"><Layers3 size={20}/></span>
            <span><strong>{project.name}</strong><small>Renovation project</small></span><ChevronDown size={14}/></button>
        </div>
        <div className="side-scroll">
          <div className="side-group">
            <button className="side-caption room-toggle" onClick={() => setShowRooms(value => !value)} aria-expanded={showRooms}>ROOMS<ChevronDown size={13}/></button>
            {showRooms && <nav aria-label="Rooms">
              <button {...roomProps('')}><LayoutGrid size={17}/><span>House overview</span></button>
              {mainRooms.map(zone => {
                const Icon = roomIcons[zone.id];
                return <button key={zone.id} {...roomProps(zone.id)}><Icon size={17}/><span>{zone.name}</span>{room === zone.id && <ChevronRight size={13}/>}</button>;
              })}
            </nav>}
          </div>
          <div className="side-group tools-group">
            <div className="side-caption">DESIGN TOOLS</div>
            <button className="side-link" onClick={() => openLibrary('Furniture')}><Armchair size={17}/><span>Furniture library</span></button>
            <button className="side-link" onClick={() => openLibrary('Objects')}><Box size={17}/><span>Object library</span></button>
            <button className="side-link" onClick={() => materialMode('wall')}><Palette size={17}/><span>Wall & paint</span></button>
            <button className="side-link" onClick={() => materialMode('floor')}><Grid2X2 size={17}/><span>Flooring</span></button>
            <button className="side-link" onClick={() => { setTab('properties'); if (!selected) materialMode('floor'); }}><Layers3 size={17}/><span>Materials</span></button>
            <button className="side-link" onClick={() => openLibrary('Lighting')}><Lamp size={17}/><span>Lighting</span></button>
            <button className="side-link" onClick={() => openLibrary('Architecture')}><BrickWall size={17}/><span>Architecture</span></button>
          </div>
          <div className="side-group tools-group">
            <div className="side-caption">MANAGE</div>
            <button className="side-link" onClick={() => setPanel('projects')}><FolderOpen size={17}/><span>Saved projects</span></button>
            <button className="side-link" onClick={() => setPanel('cost')}><Ruler size={17}/><span>Cost estimator</span></button>
          </div>
        </div>
        <button className="reference-button" onClick={() => setPanel('reference')}><CircleHelp size={17}/><span>Model reference</span><ChevronRight size={14}/></button>
      </aside>

      <section className="workspace" aria-label="Renovation workspace">
        <div className="workspace-heading">
          <div><div className="workspace-location">PANGSAPURI SAUJANA GOMBAK</div><h1>Renovation workspace</h1></div>
          <div className="workspace-heading-actions">
            <button className={'secondary-button original-button ' + (originalOnly ? 'is-on' : '')} aria-label="Original house" aria-pressed={originalOnly} onClick={() => { setOriginalOnly(value => !value); setCompare(null); }}><LockKeyhole size={15}/> <span>Original house</span></button>
            <button className={'secondary-button ' + (compare ? 'is-on' : '')} aria-label="Compare" aria-pressed={!!compare} onClick={openCompare}><FlipHorizontal2 size={16}/> <span>Compare</span></button>
          </div>
        </div>
        <div className="mobile-switches">
          <button className="secondary-button" onClick={() => setCompactPanel(value => value === 'rooms' ? '' : 'rooms')}><LayoutGrid size={15}/> Rooms & tools</button>
          <button className="secondary-button" onClick={() => setCompactPanel(value => value === 'inspector' ? '' : 'inspector')}><Settings2 size={15}/> Inspector</button>
        </div>
        <div className="editor">
          <div className="editor-toolbar" aria-label="Editing toolbar">
            <div className="toolbar-set history-tools">
              <ToolButton title="Undo (Ctrl+Z)" onClick={() => travel(true)} disabled={readOnly || !journal?.past.length}><Undo2 size={17}/></ToolButton>
              <ToolButton title="Redo (Ctrl+Shift+Z)" onClick={() => travel(false)} disabled={readOnly || !journal?.future.length}><Redo2 size={17}/></ToolButton>
            </div>
            <div className="toolbar-set editing-tools">
              {moves.map(move => <ToolButton key={move.id} title={move.name + ' (' + move.key + ')'} active={tool === move.id}
                disabled={view === 'walk' || !!compare || (originalOnly && !['select', 'measure'].includes(move.id))}
                onClick={() => setTool(move.id)}><move.icon size={17}/></ToolButton>)}
            </div>
            <div className="mode-select"><Settings2 size={15}/><select aria-label="Editing mode" value={editorMode} onChange={event => setMode(event.target.value as EditorMode)}>
              {modes.map(mode => <option key={mode}>{mode}</option>)}</select></div>
            <div className="view-switch" role="group" aria-label="View mode">
              <button className={view === '2d' ? 'active' : ''} aria-pressed={view === '2d'} onClick={() => changeView('2d')}>2D</button>
              <button className={view === '3d' ? 'active' : ''} aria-pressed={view === '3d'} onClick={() => changeView('3d')}>3D</button>
              <ToolButton title="Walkthrough" active={view === 'walk'} onClick={() => changeView('walk')}><Footprints size={16}/></ToolButton>
            </div>
          </div>
          <div ref={stage} className={'stage ' + (projectState.night && !originalOnly ? 'night ' : '') + (opts.grid && view !== 'walk' ? 'grid-on' : '')}>
            <div className="stage-surface" ref={host}/>
            <div className="room-labels" ref={labelHost}/>
            <div className="stage-heading">
              <div className="stage-label"><span className="stage-dot"/>{view === '3d' ? (opts.cutaway ? '3D cutaway' : '3D exterior') : view === '2d' ? '2D floor plan' : 'First-person view'}</div>
              {!compare && room && <button className="stage-label room-context" onClick={() => chooseRoom('')} title="Return to house overview">{roomName(room)}<ChevronRight size={13}/></button>}
            </div>
            {originalOnly && <div className="original-chip"><LockKeyhole size={13}/> Original reference</div>}
            {modelError && <div className="walk-overlay"><h3>WebGL is unavailable</h3><p>Enable browser graphics acceleration to open the 3D model. Scene objects and project tools are available from the sidebars.</p></div>}
            {view === 'walk' && !interiorPreview && !walkLocked && !modelError && <div className="walk-overlay"><Footprints size={26}/><h3>Walk through the apartment</h3><p>Use the mouse to look and WASD or arrow keys to walk. Press Esc to release the pointer.</p><button className="primary-button" onClick={() => viewport.current?.enter()}>Enter walkthrough</button></div>}
            {view === 'walk' && walkLocked && <div className="crosshair"><Crosshair size={22}/></div>}
            {tool === 'measure' && view !== 'walk' && !compare && <div className="measure-chip"><Ruler size={16}/>{distance === null ? 'Select two points in the model' : distance.toFixed(3) + ' m · model estimate'}
              {distance !== null && <button onClick={() => viewport.current?.clearMeasure()}>Clear</button>}</div>}
            {compare && <div className="comparison">
              <select className="compare-before" aria-label="Compare against" value={compareProject?.id ?? ''} onChange={event => setCompareId(event.target.value)}>
                <option value="">Original</option>
                {collection.projects.filter(entry => entry.id !== project.id).map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
              </select><span className="compare-after">{project.name}</span>
              <div className="compare-line" style={{ left: (compare === 'side' ? 50 : split * 100) + '%' }}/>
              <div className="compare-controls">
                <button className={compare === 'slider' ? 'active' : ''} onClick={() => setCompare('slider')}>Slider</button>
                <button className={compare === 'side' ? 'active' : ''} onClick={() => setCompare('side')}>Side by side</button>
                {compare === 'slider' && <input aria-label="Before and after divider" type="range" min=".04" max=".96" step=".005" value={split} onChange={e => setSplit(Number(e.target.value))}/>}
              </div>
            </div>}
            {!compare && view !== 'walk' && <div className="compass" aria-hidden="true"><span>N</span><Compass size={23} strokeWidth={1.3}/></div>}
            {(!walkLocked || view !== 'walk') && <div className="camera-tools">
              <ToolButton title="Zoom in" onClick={() => viewport.current?.zoom(1.22)}><Plus size={18}/></ToolButton>
              <ToolButton title="Zoom out" onClick={() => viewport.current?.zoom(1 / 1.22)}><Minus size={18}/></ToolButton>
              <ToolButton title="Reset camera" onClick={() => { viewport.current?.reset(); setRoom(''); }}><Expand size={16}/></ToolButton>
            </div>}
            <div className="stage-bottom">
              <div className="stage-tools">
                <button className="interior-button" aria-pressed={interiorPreview} onClick={() => {
                  if (interiorPreview) { changeView('3d'); setRoom(''); return; }
                  changeView('walk');
                  viewport.current?.livingCamera();
                  setInteriorPreview(true);
                  setRoom('living');
                }}><Camera size={15}/>{interiorPreview ? 'Return to editor' : 'Living room view'}</button>
                <ToolButton title="Viewport settings" active={settingsOpen} onClick={() => setSettingsOpen(value => !value)}><Settings2 size={16}/></ToolButton>
                <ToolButton title={projectState.night ? 'Day lighting' : 'Night lighting'} disabled={originalOnly || !!compare} onClick={() => amend(state => ({ ...state, night: !state.night }))}>{projectState.night ? <Moon size={16}/> : <Sun size={17}/>}</ToolButton>
                <ToolButton title="Camera positions and screenshots" onClick={() => setPanel('bookmarks')}><Camera size={17}/></ToolButton>
              </div>
              <div className="scale-line" aria-hidden="true"><span/>{view === 'walk' ? 'Eye height 1.62 m' : <i/>}</div>
            </div>
            {settingsOpen && <div className="settings-popover">
              <strong>Viewport and placement</strong>
              {([
                ['grid', 'Background grid'], ['labels', 'Room labels'], ['cutaway', 'Cutaway walls'], ['snap', 'Grid and rotation snapping'],
                ['snapToWall', 'Wall snapping'], ['surface', 'Snap to floor near ground'], ['collision', 'Collision checks for gizmos'],
              ] as const).map(([key, label]) => <label key={key}><input type="checkbox" checked={opts[key]} onChange={event => setOpts(value => ({ ...value, [key]: event.target.checked }))}/>{label}</label>)}
            </div>}
          </div>
          <div className="editor-footer">
            <span><Box size={14}/><strong>{room ? roomName(room) : 'Apartment overview'}</strong><i/>{room ? roomArea(room).toFixed(1) + ' m² est.' : '920 sq ft est.'}</span>
            <span className="view-hint">{view === 'walk' ? (interiorPreview ? 'Living room camera' : 'WASD to walk') : view === '2d' ? 'Right drag to pan · Scroll to zoom' : 'Drag to orbit · Scroll to zoom · Right drag to pan'}</span>
          </div>
        </div>
        <div className="workspace-footer">
          <button onClick={() => setPanel('reference')}><CircleHelp size={14}/> Estimated dimensions</button>
          <span>{items.filter(item => !item.hidden).length} scene objects<span className="mini-dot"/>Metric units</span>
        </div>
      </section>

      <div className={'inspector-wrap ' + (compactPanel === 'inspector' ? 'mobile-open' : '')}>
        <Inspector items={items} item={selected} count={selection.length} room={room} readOnly={readOnly}
          tab={tab} setTab={setTab} select={choose} edit={edit} applySurface={applySurface} uploadTexture={uploadTexture} duplicate={() => paste(copy())} remove={remove}
          group={() => setGroup(false)} ungroup={() => setGroup(true)} align={align} replace={() => openLibrary('Furniture', true)} error={report}/>
      </div>
    </div>
    {message && <div role="status" className="toast">{message}</div>}

    {panel === 'library' && <Dialog title={replace ? 'Replace object' : 'Design library'} subtitle="Add furniture, architecture, lighting or your own model." close={() => setPanel(null)} wide>
      <Library initial={catalog} add={addPreset} addModel={addModel} room={libRoom} wall={activeWall} replace={replace}/>
    </Dialog>}
    {panel === 'projects' && <Dialog title="Saved projects" subtitle="Your renovation projects are stored in this browser." close={() => setPanel(null)}>
      <Projects projects={collection.projects} project={project} select={openProject} create={name => addProject(name)}
        duplicate={id => { const found = collection.projects.find(entry => entry.id === id); if (found) addProject(found.name + ' copy', found.state); }}
        rename={renameProject} remove={id => { setDeleteId(id); setPanel('delete-project'); }}
        restore={id => { const version = project.revisions.find(entry => entry.id === id); if (version && amend(() => structuredClone(version.state), true)) { setOriginalOnly(false); setCompare(null); setSelection([]); setPanel(null); report('Saved version restored.'); } }}
        exportFile={exportFile} importFile={importFile}/>
      <button className="subtle restore-button" onClick={() => setPanel('restore-original')}>Restore original to this project</button>
    </Dialog>}
    {panel === 'cost' && <Dialog title="Cost estimator" subtitle="Record your own estimates and supplier quotations in Malaysian ringgit." close={() => setPanel(null)} wide>
      <CostEstimator costs={projectState.costs} room={room} update={costs => amend(state => ({ ...state, costs }), true)}/>
    </Dialog>}
    {panel === 'bookmarks' && <Dialog title="Cameras & room versions" close={() => setPanel(null)}>
      <Bookmarks state={projectState} room={room} capture={name => {
        const pose = viewport.current?.getCamera();
        if (pose) amend(state => ({ ...state, cameras: [...state.cameras, { id: crypto.randomUUID(), name, pose }] }), true);
      }} restore={id => {
        const camera = projectState.cameras.find(entry => entry.id === id);
        if (camera) { changeView(camera.pose.view); viewport.current?.setCamera(camera.pose); setPanel(null); }
      }} remove={id => amend(state => ({ ...state, cameras: state.cameras.filter(camera => camera.id !== id) }), true)}
      saveRoom={name => amend(state => {
        const matched = state.entities.filter(item => item.room === room);
        const ids = new Set(matched.map(item => item.id));
        const entities = state.entities.filter(item => ids.has(item.id) || matched.some(child => child.parent === item.id) || (item.parent && ids.has(item.parent)));
        return { ...state, roomVersions: [...state.roomVersions, { id: crypto.randomUUID(), name, room, entities }] };
      })} restoreRoom={id => {
        const version = projectState.roomVersions.find(entry => entry.id === id);
        if (version) restoreRoom(version.entities, version.room);
      }} deleteRoom={id => amend(state => ({ ...state, roomVersions: state.roomVersions.filter(version => version.id !== id) }), true)} screenshot={screenshot}/>
    </Dialog>}
    {panel === 'reference' && <Dialog title="Model reference" subtitle="Pangsapuri Saujana Gombak · Selangor, Malaysia" close={() => setPanel(null)}>
      <div className="reference-details">
        <div><Ruler size={19}/><p><strong>Estimated dimensions</strong>The corrected resident plan was scaled to approximately 920 sq ft. The floor plan, wall heights and object dimensions can be refined as measurements become available.</p></div>
        <div><ScanLine size={19}/><p><strong>Walkthrough reconstruction</strong>Visible furniture, finishes and relative arrangement follow the supplied video. Bedroom-to-plan assignments and placements are approximate. The ensuite furnishings, indistinct media equipment and obscured objects are omitted.</p></div>
        <div><LockKeyhole size={19}/><p><strong>Original reference</strong>The baseline is read-only. Create separate renovation projects or use Compare to explore changes alongside it.</p></div>
        <div><MousePointer2 size={19}/><p><strong>Editing shortcuts</strong>Use Shift to select multiple objects. Copy, paste and duplicate with Ctrl or Command + C, V and D. Use the Move, Rotate and Scale tools for visual handles.</p></div>
        <div><BrickWall size={19}/><p><strong>Architecture changes</strong>Existing walls have unverified structural status. Consult building management and a qualified engineer before physical work.</p></div>
      </div>
    </Dialog>}
    {panel === 'delete-project' && <Dialog title="Delete this project?" subtitle={collection.projects.find(entry => entry.id === deleteId)?.name} close={() => setPanel('projects')}>
      <p className="muted">This permanently deletes the browser copy and its saved versions.</p>
      <div className="dialog-footer"><button className="secondary-button" onClick={() => setPanel('projects')}>Cancel</button><button className="danger-button" onClick={deleteProject}>Delete project</button></div>
    </Dialog>}
    {panel === 'restore-original' && <Dialog title="Restore the original apartment?" subtitle={'Replace the model in ' + project.name + ' with the original reference. You can undo this change.'} close={() => setPanel('projects')}>
      <div className="dialog-footer"><button className="secondary-button" onClick={() => setPanel('projects')}>Cancel</button><button className="primary-button" onClick={restoreOriginal}>Restore model</button></div>
    </Dialog>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<App/>);
