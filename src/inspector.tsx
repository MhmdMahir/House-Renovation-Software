import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import { Armchair, Box, BrickWall, ChevronDown, ChevronRight, CopyPlus, Eye, EyeOff, Grid2X2, Group, Lamp, Layers3, LockKeyhole, Maximize, Palette, PanelTop, Ruler, Search, Table2, Trash2, Ungroup, UnlockKeyhole, Upload } from 'lucide-react';
import { isArchitecture, roomName, rooms, type Entity, type Finish, type Pattern, type Vector } from './scene';

export function EntityIcon({ kind, size = 18 }: { kind: Entity['kind']; size?: number }) {
  const Icon = kind === 'table' ? Table2 : kind === 'wall' ? BrickWall : kind === 'floor' || kind === 'ceiling' ? Grid2X2
    : kind === 'light' || kind === 'fan' ? Lamp : kind === 'window' || kind === 'door' ? PanelTop
      : kind === 'sofa' || kind === 'chair' ? Armchair : Box;
  return <Icon size={size} strokeWidth={1.7}/>;
}

export function NumberInput({ value, label, suffix, onCommit, min, max, step = .01 }: {
  value: number; label: string; suffix?: string; onCommit: (value: number) => void; min?: number; max?: number; step?: number;
}) {
  const display = (n: number) => Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)));
  const [draft, setDraft] = useState(display(value));
  useEffect(() => setDraft(display(value)), [value]);
  return <label className="number-field">
    <span>{label}</span>
    <span className="number-input">
      <input aria-label={label} type="number" inputMode="decimal" min={min} max={max} step={step} value={draft}
        onChange={event => setDraft(event.target.value)}
        onFocus={event => event.target.select()}
        onBlur={() => {
          if (!draft.trim() || !Number.isFinite(Number(draft))) { setDraft(display(value)); return; }
          const next = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, Number(draft)));
          setDraft(display(next));
          if (next !== value) onCommit(next);
        }}
        onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
      {suffix && <span aria-hidden="true">{suffix}</span>}
    </span>
  </label>;
}
export function TextInput({ value, label, onCommit, className, readOnly }: { value: string; label: string; onCommit: (value: string) => void; className?: string; readOnly?: boolean }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return <input aria-label={label} className={className} readOnly={readOnly} value={draft} onChange={event => setDraft(event.target.value)}
    onBlur={() => { const next = draft.trim(); if (next) onCommit(next); else setDraft(value); }}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>;
}

const finishes: Finish[] = ['Matte', 'Satin', 'Gloss', 'Textured', 'Metal'];
const patterns: Pattern[] = ['Solid','Ceramic','Porcelain','Vinyl','SPC','Laminate','Wood','Marble','Concrete','Mosaic','Terrazzo','Fabric'];
const surfaceSwatches = ['#f2eee7', '#d1bcaa', '#946647', '#775549', '#a69abf', '#748d80', '#2f405c'];
function toHex(value: string) {
  const text = value.trim().toLowerCase();
  if (/^#?[a-f\d]{6}$/.test(text)) return '#' + text.replace('#', '');
  if (/^#?[a-f\d]{3}$/.test(text)) return '#' + text.replace('#', '').split('').map(char => char + char).join('');
  if (!/^(?:rgb\()?\s*\d+\s*,\s*\d+\s*,\s*\d+\s*\)?$/.test(text)) return undefined;
  const rgb = text.match(/\d+/g)?.map(Number);
  if (rgb?.length === 3 && rgb.every(channel => channel <= 255)) return '#' + rgb.map(value => value.toString(16).padStart(2, '0')).join('');
}

function ColorField({ item, edit, onError }: { item: Entity; edit: (patch: Partial<Entity>) => void; onError: (value: string) => void }) {
  const [text, setText] = useState(item.color.toUpperCase());
  useEffect(() => setText(item.color.toUpperCase()), [item.color]);
  return <>
    <label className="field-caption" htmlFor="appearance-color">Colour <span>HEX / RGB</span></label>
    <div className="color-field">
      <input type="color" aria-label="Colour picker" value={item.color} onChange={event => edit({ color: event.target.value })}/>
      <input id="appearance-color" aria-label="Colour HEX or RGB" value={text} onChange={event => setText(event.target.value)}
        onFocus={event => event.target.select()} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} onBlur={() => {
          const color = toHex(text);
          if (color) edit({ color });
          else { setText(item.color.toUpperCase()); onError('Enter a HEX colour or three RGB values from 0 to 255.'); }
        }}/>
    </div>
    <div className="swatches" aria-label="Colour swatches">{surfaceSwatches.map(color => <button key={color} aria-label={'Apply colour ' + color}
      title={color} type="button" className={color === item.color ? 'chosen' : ''} style={{ background: color }} onClick={() => edit({ color })}/>)}</div>
  </>;
}

function Section({ title, icon, children, open = true }: { title: string; icon: ReactNode; children: ReactNode; open?: boolean }) {
  return <details className="inspector-section" open={open}>
    <summary><span>{icon}{title}</span><ChevronDown size={15}/></summary>
    <div className="inspector-fields">{children}</div>
  </details>;
}

type Props = {
  items: Entity[]; item?: Entity; count: number; room: string; readOnly: boolean;
  tab: 'properties' | 'objects'; setTab: (tab: Props['tab']) => void;
  select: (id: string, extend: boolean) => void;
  edit: (patch: Partial<Entity>) => void;
  applySurface: (patch: Partial<Entity>, scope: 'room' | 'all') => void;
  uploadTexture: (file: File) => void;
  duplicate: () => void; remove: () => void; group: () => void; ungroup: () => void;
  align: (axis: number) => void; replace: () => void; error: (value: string) => void;
};

export function Inspector(props: Props) {
  const { item, edit, readOnly, count, room } = props;
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState('room');
  const [filter, setFilter] = useState('all');
  function vector(key: 'position' | 'rotation' | 'size', axis: number, value: number) {
    if (!item) return;
    const next = [...item[key]] as Vector;
    next[axis] = value;
    edit({ [key]: next });
  }
  const objects = props.items.filter(candidate => (!room || scope === 'all' || room === candidate.room) &&
    (filter === 'all' || (filter === 'surfaces' ? isArchitecture(candidate) : !isArchitecture(candidate))) &&
    (candidate.name + ' ' + roomName(candidate.room)).toLowerCase().includes(search.toLowerCase()));
  function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) props.uploadTexture(file);
    event.target.value = '';
  }
  const read = readOnly || !!item?.locked;

  return <aside className="inspector" aria-label="Inspector">
    <div className="inspector-heading"><h2>Inspector</h2><span><Layers3 size={17}/></span></div>
    <div className="inspector-tabs">
      <button className={props.tab === 'properties' ? 'active' : ''} onClick={() => props.setTab('properties')}>Properties</button>
      <button className={props.tab === 'objects' ? 'active' : ''} onClick={() => props.setTab('objects')}>Scene objects</button>
    </div>
    {props.tab === 'objects' ? <div className="objects-list">
      <label className="search"><Search size={15}/><input aria-label="Find scene objects" placeholder="Find an object" value={search} onChange={e => setSearch(e.target.value)}/></label>
      <div className="object-filters">
        <select aria-label="Object type filter" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All types</option><option value="furniture">Furniture & objects</option><option value="surfaces">Architecture & surfaces</option></select>
        {room && <select aria-label="Object room filter" value={scope} onChange={e => setScope(e.target.value)}><option value="room">This room</option><option value="all">All rooms</option></select>}
      </div>
      <p className="list-count">{objects.length} objects</p>
      {objects.map(candidate => <button key={candidate.id} className={'object-row ' + (item?.id === candidate.id ? 'active' : '')}
        onClick={event => props.select(candidate.id, event.shiftKey)}>
        <EntityIcon kind={candidate.kind} size={15}/><span>{candidate.name}</span>{candidate.hidden ? <EyeOff size={13}/> : candidate.locked ? <LockKeyhole size={13}/> : <ChevronRight size={13}/>}
      </button>)}
    </div> : item ? <>
      <div className="selected-item">
        <div className="selected-icon"><EntityIcon kind={item.kind} size={23}/></div>
        <div><TextInput key={item.id} value={item.name} label="Object name" readOnly={read} onCommit={name => { if (!read) edit({ name }); }} className={'selected-name ' + (read ? 'read' : '')}/>
          <p>{count > 1 ? count + ' objects selected' : roomName(item.room) + ' · ' + (isArchitecture(item) ? 'Architecture' : item.kind === 'light' ? 'Lighting' : 'Object')}</p>
        </div>
      </div>
      <fieldset disabled={read} className="properties" key={item.id}>
        <Section title="Transform" icon={<Maximize size={15}/>}>
          <div className="field-caption">Position <span>{item.parent ? 'Relative to wall' : 'Metres'}</span></div>
          <div className="three-fields">{['X', 'Y', 'Z'].map((axis, i) => <NumberInput key={axis} label={axis} suffix="m" value={item.position[i]} onCommit={value => vector('position', i, value)} min={-100} max={100}/>)}</div>
          <div className="field-caption">Rotation <span>Degrees</span></div>
          <div className="three-fields">{['X', 'Y', 'Z'].map((axis, i) => <NumberInput key={axis} label={'R' + axis} suffix="°" value={item.rotation[i]} step={1} onCommit={value => vector('rotation', i, value)} />)}</div>
        </Section>
        <Section title="Dimensions" icon={<Ruler size={16}/>}>
          <div className="three-fields">{['Width','Height','Depth'].map((axis, i) => <NumberInput key={axis} label={axis} suffix="m" value={item.size[i]} onCommit={value => vector('size', i, value)} min={.01} max={100}/>)}</div>
        </Section>
        <Section title="Appearance" icon={<Palette size={16}/>}>
          <ColorField item={item} edit={edit} onError={props.error}/>
          <label className="field-caption">Finish<select aria-label="Material finish" value={item.finish} onChange={e => edit({ finish: e.target.value as Finish })}>
            {finishes.map(finish => <option key={finish}>{finish}</option>)}</select></label>
          <label className="field-caption">Surface<select aria-label="Surface pattern" value={item.pattern} onChange={e => edit({ pattern: e.target.value as Pattern })}>
            {patterns.map(pattern => <option key={pattern}>{pattern}</option>)}</select></label>
          {(item.kind === 'floor' || item.pattern !== 'Solid' || item.texture) && <div className="two-fields">
            <NumberInput label="Tile size" value={item.tileSize ?? .45} suffix="m" min={.04} max={100} onCommit={tileSize => edit({ tileSize })}/>
            <NumberInput label="Direction" value={item.tileAngle ?? 0} suffix="°" onCommit={tileAngle => edit({ tileAngle })}/>
          </div>}
          <div className="texture-actions">
            <label className="file-button"><Upload size={13}/>{item.texture ? 'Replace texture' : 'Upload texture'}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={upload}/></label>
            {item.texture && <button className="subtle" onClick={() => edit({ texture: undefined })}>Clear</button>}
          </div>
          {(item.kind === 'wall' || item.kind === 'floor') && <div className="appearance-actions">
            <button className="subtle" onClick={() => props.applySurface(item, 'room')} disabled={!item.room}>Apply to room</button>
            <button className="subtle" onClick={() => props.applySurface(item, 'all')}>Apply throughout</button>
          </div>}
        </Section>
        {item.light && <Section title="Light settings" icon={<Lamp size={15}/>}><div className="two-fields">
          <NumberInput label="Intensity" value={item.light.intensity} min={0} max={500} onCommit={intensity => edit({ light: { ...item.light!, intensity } })}/>
          <NumberInput label="Temperature" value={item.light.temperature} min={1500} max={10000} suffix="K" onCommit={temperature => edit({ light: { ...item.light!, temperature } })}/>
        </div></Section>}
        <Section title="Placement" icon={<Box size={15}/>} open={count > 1}>
          <label className="field-caption">Room<select aria-label="Object room" value={item.room} onChange={event => edit({ room: event.target.value })}><option value="">Whole apartment</option>{rooms.map(zone => <option key={zone.id} value={zone.id}>{zone.name}</option>)}</select></label>
          {!isArchitecture(item) && <button className="subtle full" onClick={() => vector('position', 1, 0)}>Align to floor</button>}
          {count > 1 && <div className="three-fields">{['X', 'Y', 'Z'].map((axis, i) => <button className="subtle" key={axis} onClick={() => props.align(i)}>Align {axis}</button>)}</div>}
          {item.structure && <p className="caution">Check with building management and a qualified engineer before changing a physical wall.</p>}
          {item.source && <p className="source-note">{item.source}</p>}
        </Section>
      </fieldset>
      {!readOnly && <div className="item-actions">
        <button title={item.hidden ? 'Show selected' : 'Hide selected'} aria-label={item.hidden ? 'Show selected' : 'Hide selected'} onClick={() => edit({ hidden: !item.hidden })}>{item.hidden ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
        <button title={item.locked ? 'Unlock selected' : 'Lock selected'} aria-label={item.locked ? 'Unlock selected' : 'Lock selected'} onClick={() => edit({ locked: !item.locked })}>{item.locked ? <LockKeyhole size={16}/> : <UnlockKeyhole size={16}/>}</button>
        <button title="Duplicate selected" aria-label="Duplicate selected" onClick={props.duplicate} disabled={item.locked}><CopyPlus size={17}/></button>
        {count > 1 && <button title="Group selection" aria-label="Group selection" onClick={props.group}><Group size={17}/></button>}
        {item.group && <button title="Ungroup selection" aria-label="Ungroup selection" onClick={props.ungroup}><Ungroup size={17}/></button>}
        {!isArchitecture(item) && !item.locked && <button className="replace-action" onClick={props.replace}>Replace</button>}
        <button title="Delete selected" aria-label="Delete selected" className="delete" onClick={props.remove} disabled={item.locked}><Trash2 size={17}/></button>
      </div>}
    </> : <div className="empty-inspector"><Box size={27}/><h3>No object selected</h3><p>Select an object in the model or find it in Scene objects.</p><button className="subtle" onClick={() => props.setTab('objects')}>Browse scene objects</button></div>}
  </aside>;
}
