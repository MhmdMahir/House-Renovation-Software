import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Check, Download, FileBox, FolderOpen, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { EntityIcon, NumberInput, TextInput } from './inspector';
import { catalogs, roomName, rooms, type Entity } from './scene';
import { categories, type Cost, type Project, type ProjectState } from './projects';

export function Dialog({ title, subtitle, close, children, wide = false }: {
  title: string; subtitle?: string; close: () => void; children: ReactNode; wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return <dialog ref={dialog} className={wide ? 'dialog wide' : 'dialog'}
    onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === dialog.current) close(); }}>
    <div className="dialog-content">
      <div className="dialog-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" title="Close" aria-label="Close dialog" onClick={close}><X size={19}/></button></div>
      {children}
    </div>
  </dialog>;
}

export type Catalog = keyof typeof catalogs;
export type Preset = (typeof catalogs)[Catalog][number];
export function Library({ initial, add, addModel, room, wall, replace }: {
  initial: Catalog; add: (preset: Preset) => void; addModel: (file: File) => void; room: string; wall?: Entity; replace: boolean;
}) {
  const [category, setCategory] = useState<Catalog>(initial);
  const [search, setSearch] = useState('');
  return <>
    <div className="dialog-tabs">{(Object.keys(catalogs) as Catalog[]).map(name => <button key={name} className={name === category ? 'active' : ''} onClick={() => setCategory(name)}>{name}</button>)}</div>
    <div className="library-row">
      <label className="search"><Search size={16}/><input aria-label="Search library" placeholder="Search the library" value={search} onChange={e => setSearch(e.target.value)}/></label>
      <label className="secondary-button file-button"><Upload size={15}/> Import 3D model<input type="file" accept=".glb,.gltf,.obj" onChange={e => {
        const file = e.target.files?.[0]; if (file) addModel(file); e.target.value = '';
      }}/></label>
    </div>
    <p className="context-line">{replace ? 'Replacements keep the current position and rotation.' : category === 'Architecture' ? wall ? 'New openings attach to ' + wall.name + '.' : 'Select a wall in the scene to add an opening.' : 'Placement · ' + roomName(room || 'living')}</p>
    <div className="catalog-grid">
      {catalogs[category].filter(preset => preset[0].toLowerCase().includes(search.toLowerCase())).map(preset => {
        const blocked = ['door','window'].includes(preset[1]) && !wall || replace && category === 'Architecture';
        return <button className="catalog-card" key={preset[0]} disabled={blocked} onClick={() => add(preset)}>
          <span className="catalog-visual" style={{ '--sample': preset[3] } as React.CSSProperties}><EntityIcon kind={preset[1]} size={29}/></span>
          <span className="catalog-text"><strong>{preset[0]}</strong><small>{preset[2].join(' × ')} m</small></span>
          <Plus size={15}/>
        </button>;
      })}
    </div>
  </>;
}

export const localDate = (value: string) => new Intl.DateTimeFormat('en-MY', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

export function Projects({ projects, project, select, create, duplicate, rename, remove, restore, exportFile, importFile }: {
  projects: Project[]; project: Project; select: (id: string) => void; create: (name: string) => void; duplicate: (id: string) => void; rename: (id: string, name: string) => void;
  remove: (id: string) => void; restore: (id: string) => void; exportFile: () => void; importFile: (file: File) => void;
}) {
  const [name, setName] = useState('');
  return <>
    <form className="inline-form" onSubmit={e => { e.preventDefault(); create(name.trim() || 'Renovation ' + String(projects.length + 1).padStart(2, '0')); setName(''); }}>
      <input aria-label="New project name" placeholder="Name a new renovation" value={name} onChange={e => setName(e.target.value)}/>
      <button className="primary-button"><Plus size={17}/> New project</button>
    </form>
    <div className="project-list">
      {projects.map(saved => <div key={saved.id} className={'project-row ' + (saved.id === project.id ? 'current' : '')}><FolderOpen size={20}/>
        <div><TextInput value={saved.name} label={'Rename ' + saved.name} onCommit={next => rename(saved.id, next)}/><small>{localDate(saved.modified)}</small></div>
        <button className="icon-button" title={'Duplicate ' + saved.name} aria-label={'Duplicate ' + saved.name} onClick={() => duplicate(saved.id)}><FileBox size={17}/></button>
        <button className="icon-button" title={'Delete ' + saved.name} aria-label={'Delete ' + saved.name} onClick={() => remove(saved.id)}><Trash2 size={17}/></button>
        {saved.id === project.id ? <span className="current-indicator" title="Current project"><Check size={17}/></span> :
          <button className="icon-button" title={'Open ' + saved.name} aria-label={'Open ' + saved.name} onClick={() => select(saved.id)}><ArrowUpRight size={17}/></button>}
      </div>)}
    </div>
    <div className="dialog-subheading">Saved versions</div>
    {project.revisions.length ? <div className="revision-list">{project.revisions.map(version => <div key={version.id}><span>{localDate(version.date)}</span><button className="subtle" onClick={() => restore(version.id)}>Restore</button></div>)}</div> :
      <p className="muted">Use Save project to keep a version you can restore later.</p>}
    <div className="dialog-footer">
      <label className="secondary-button file-button"><Upload size={15}/> Import project<input type="file" accept=".json,application/json" onChange={e => {
        const file = e.target.files?.[0]; if (file) importFile(file); e.target.value = '';
      }}/></label>
      <button className="secondary-button" onClick={exportFile}><Download size={15}/> Export project</button>
    </div>
  </>;
}

const rm = (value: number) => 'RM ' + new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
const total = (costs: Cost[]) => costs.reduce((amount, row) => amount + row.amount, 0);
export function CostEstimator({ costs, room, update }: { costs: Cost[]; room: string; update: (costs: Cost[]) => void }) {
  function edit(id: string, patch: Partial<Cost>) { update(costs.map(row => row.id === id ? { ...row, ...patch } : row)); }
  const estimates = costs.filter(cost => !cost.verified);
  const breakdown = (ids: string[], key: 'room' | 'category') => ids.map(id => [key === 'room' ? roomName(id) : id, total(costs.filter(entry => entry[key] === id))] as const)
    .filter(([, amount]) => amount > 0);
  return <>
    <div className="budget-stats">{([
      ['Total budget', total(costs)], ['Materials', total(costs.filter(cost => cost.type === 'Material'))], ['Labour', total(costs.filter(cost => cost.type === 'Labour'))],
      ['Manual estimates', total(estimates)], ['Verified quotations', total(costs.filter(cost => cost.verified))],
    ] as const).map(([label, value]) => <div key={label}><span>{label}</span><strong>{rm(value)}</strong></div>)}</div>
    <div className="cost-table">
      <div className="cost-table-head"><span>Item</span><span>Room</span><span>Category / type</span><span>Amount / source</span><span></span></div>
      {costs.map(cost => <div className="cost-row" key={cost.id}>
        <TextInput value={cost.name} label="Cost item name" onCommit={name => edit(cost.id, { name })}/>
        <select aria-label="Cost room" value={cost.room} onChange={e => edit(cost.id, { room: e.target.value })}><option value="">Whole apartment</option>{rooms.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select>
        <div><select aria-label="Cost category" value={cost.category} onChange={e => edit(cost.id, { category: e.target.value })}>{categories.map(category => <option key={category}>{category}</option>)}</select>
          <select aria-label="Cost type" value={cost.type} onChange={e => edit(cost.id, { type: e.target.value as Cost['type'] })}><option>Material</option><option>Labour</option></select></div>
        <div><NumberInput label="Amount in RM" suffix="RM" value={cost.amount} min={0} onCommit={amount => edit(cost.id, { amount })}/>
          <label className="cost-verification"><input type="checkbox" checked={cost.verified} onChange={e => edit(cost.id, { verified: e.target.checked })}/> Verified quote</label></div>
        <button className="icon-button" aria-label="Delete cost" title="Delete cost" onClick={() => update(costs.filter(row => row.id !== cost.id))}><Trash2 size={16}/></button>
      </div>)}
      {!costs.length && <p className="muted">Add a cost to start your renovation budget.</p>}
    </div>
    <button className="secondary-button" onClick={() => update([...costs, { id: crypto.randomUUID(), name: 'New expense', room, category: 'Miscellaneous', type: 'Material', amount: 0, verified: false }])}><Plus size={16}/> Add cost</button>
    {!!costs.length && <div className="breakdown">{([
      ['By room', breakdown(['', ...rooms.map(zone => zone.id)], 'room')],
      ['By category', breakdown([...categories], 'category')],
    ] as const).map(([title, rows]) => <div key={title}><h3>{title}</h3>{rows.map(([label, value]) => <p key={label}><span>{label}</span><strong>{rm(value)}</strong></p>)}</div>)}</div>}
  </>;
}

export function Bookmarks({ state, room, capture, restore, remove, saveRoom, restoreRoom, deleteRoom, screenshot }: {
  state: ProjectState; room: string; capture: (name: string) => void; restore: (id: string) => void; remove: (id: string) => void;
  saveRoom: (name: string) => void; restoreRoom: (id: string) => void; deleteRoom: (id: string) => void; screenshot: () => void;
}) {
  const [name, setName] = useState('');
  const [roomLabel, setRoomLabel] = useState('');
  return <>
    <div className="dialog-subheading">Camera positions</div>
    <form className="inline-form" onSubmit={e => { e.preventDefault(); capture(name.trim() || 'Camera ' + (state.cameras.length + 1)); setName(''); }}>
      <input aria-label="Camera position name" placeholder="Name this camera position" value={name} onChange={e => setName(e.target.value)}/>
      <button className="secondary-button"><Plus size={16}/> Save position</button>
    </form>
    <div className="revision-list">{state.cameras.map(camera => <div key={camera.id}><span>{camera.name}</span>
      <button className="subtle" onClick={() => restore(camera.id)}>Open</button>
      <button className="icon-button" aria-label={'Delete camera ' + camera.name} onClick={() => remove(camera.id)}><Trash2 size={15}/></button>
    </div>)}</div>
    <div className="dialog-subheading">Room versions</div>
    <form className="inline-form" onSubmit={e => { e.preventDefault(); if (room) saveRoom(roomLabel.trim() || roomName(room)); setRoomLabel(''); }}>
      <input aria-label="Room version name" placeholder={room ? 'Name this ' + roomName(room).toLowerCase() + ' version' : 'Choose a room first'} disabled={!room} value={roomLabel} onChange={e => setRoomLabel(e.target.value)}/>
      <button className="secondary-button" disabled={!room}><Plus size={16}/> Save room</button>
    </form>
    <div className="revision-list">{state.roomVersions.map(version => <div key={version.id}><span>{version.name} · {roomName(version.room)}</span>
      <button className="subtle" onClick={() => restoreRoom(version.id)}>Restore</button>
      <button className="icon-button" aria-label={'Delete room version ' + version.name} onClick={() => deleteRoom(version.id)}><Trash2 size={15}/></button>
    </div>)}</div>
    <div className="dialog-footer"><button className="secondary-button" onClick={screenshot}><Download size={16}/> Download screenshot</button></div>
  </>;
}
