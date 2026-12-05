import React, {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {PointerLockControls} from 'three/addons/controls/PointerLockControls.js';
import layout from './layout.json';
import './style.css';

type Mode='orbit'|'walk'|'plan';
const S=layout.metres_per_reference_pixel;
const point=(x:number,y:number)=>new THREE.Vector3((x-462)*S,0,(y-562)*S);
const rooms=[['Bedroom 2',578,248],['Small bath',500,180],['Bedroom 1',747,228],['Living room',922,242],['Bedroom 3',516,409],['Bathroom',623,433],['Passage',626,353],['Dining area',790,391],['Laundry',625,518],['Kitchen',794,503],['Entrance',981,483]] as const;
const colors:Record<string,number>={wall:0xe9e6df,floor:0xc6b498,wet_floor:0x91b6c1,glass:0x87bfd8,frame:0x435866};
function App(){
 const host=useRef<HTMLDivElement>(null); const api=useRef<{mode:(m:Mode)=>void;reset:()=>void;labels:(v:boolean)=>void;enter:()=>void}|null>(null);
 const [mode,setMode]=useState<Mode>('orbit'),[labels,setLabels]=useState(true),[locked,setLocked]=useState(false);
 useEffect(()=>{
  const el=host.current!; const scene=new THREE.Scene();scene.background=new THREE.Color(0xe6ebef);
  const camera=new THREE.PerspectiveCamera(55,1,.03,120); const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));renderer.outputColorSpace=THREE.SRGBColorSpace;el.appendChild(renderer.domElement);
  const orbit=new OrbitControls(camera,renderer.domElement);orbit.enableDamping=true;orbit.maxPolarAngle=Math.PI/2-.025;orbit.minDistance=2;orbit.maxDistance=45;
  const walk=new PointerLockControls(camera,renderer.domElement);walk.addEventListener('lock',()=>setLocked(true));walk.addEventListener('unlock',()=>{setLocked(false);keys.clear();});
  scene.add(new THREE.HemisphereLight(0xffffff,0x8b8075,2.4));const sun=new THREE.DirectionalLight(0xfff5e4,2.4);sun.position.set(8,15,9);scene.add(sun);
  const grid=new THREE.GridHelper(35,70,0xb0bdc5,0xd2d9dd);grid.position.set(5,-.16,-4);scene.add(grid);
  const solids:THREE.Box3[]=[];const building=new THREE.Group();scene.add(building);
  // Source model is Z-up. Convert to Three.js Y-up with a right-handed rotation.
  for(const obj of layout.objects){const [x,y,z]=obj.center,[w,d,h]=obj.size;const glass=obj.kind==='glass';const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color:colors[obj.kind]??0xffffff,roughness:.85,transparent:glass,opacity:glass?.35:1,depthWrite:!glass}));mesh.position.set(x,z,-y);mesh.name=obj.name;building.add(mesh);if(['wall','glass','frame'].includes(obj.kind)&&z-h/2<1.65&&z+h/2>.2)solids.push(new THREE.Box3().setFromObject(mesh));}
  const tags=new THREE.Group();scene.add(tags);for(const [name,x,y] of rooms){const canvas=document.createElement('canvas');canvas.width=512;canvas.height=112;const ctx=canvas.getContext('2d')!;ctx.fillStyle='#172b3e';ctx.fillRect(0,8,512,96);ctx.fillStyle='#fff';ctx.font='bold 44px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(name,256,56);const texture=new THREE.CanvasTexture(canvas);const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,depthTest:false}));sprite.position.copy(point(x,y));sprite.position.y=3.04;sprite.scale.set(1.9,.416,1);sprite.renderOrder=10;tags.add(sprite);}
  let current:Mode='orbit';let showLabels=true;const center=point(751,346);const spawn=point(981,483);spawn.y=1.62;
  function reset(){if(current==='walk'){camera.position.copy(spawn);camera.lookAt(spawn.x,spawn.y,spawn.z-4);}else{orbit.target.copy(center);camera.position.copy(center).add(current==='plan'?new THREE.Vector3(0,19,.01):new THREE.Vector3(12,14,13));orbit.update();}}
  function change(m:Mode){if(walk.isLocked)walk.unlock();keys.clear();current=m;orbit.enabled=m!=='walk';orbit.enableRotate=m==='orbit';tags.visible=showLabels&&m!=='walk';reset();}
  const keys=new Set<string>();const keydown=(e:KeyboardEvent)=>{if(current==='walk'&&['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){e.preventDefault();keys.add(e.code);}};const keyup=(e:KeyboardEvent)=>keys.delete(e.code);const blur=()=>keys.clear();window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);window.addEventListener('blur',blur);
  function allowed(x:number,z:number){const px=x/S+462,py=z/S+562;const inside=(px>470&&px<1032&&py>138&&py<464)||(px>584&&px<1032&&py>=464&&py<520)||(px>584&&px<887&&py>=520&&py<554);if(!inside)return false;return !solids.some(b=>x>b.min.x-.15&&x<b.max.x+.15&&z>b.min.z-.15&&z<b.max.z+.15);}
  api.current={mode:change,reset,labels:v=>{showLabels=v;tags.visible=v&&current!=='walk';},enter:()=>{if(current==='walk')walk.lock();}};
  const resize=()=>{const w=el.clientWidth,h=el.clientHeight;if(w&&h){renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();}};const ro=new ResizeObserver(resize);ro.observe(el);resize();reset();
  const clock=new THREE.Clock();let frame=0;const dir=new THREE.Vector3(),right=new THREE.Vector3(),delta=new THREE.Vector3();function animate(){frame=requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);if(current==='walk'&&walk.isLocked){camera.getWorldDirection(dir);dir.y=0;dir.normalize();right.crossVectors(dir,new THREE.Vector3(0,1,0)).normalize();delta.set(0,0,0);if(keys.has('KeyW')||keys.has('ArrowUp'))delta.add(dir);if(keys.has('KeyS')||keys.has('ArrowDown'))delta.sub(dir);if(keys.has('KeyD')||keys.has('ArrowRight'))delta.add(right);if(keys.has('KeyA')||keys.has('ArrowLeft'))delta.sub(right);if(delta.lengthSq())delta.normalize().multiplyScalar(dt*2.2);const p=camera.position;if(allowed(p.x+delta.x,p.z))p.x+=delta.x;if(allowed(p.x,p.z+delta.z))p.z+=delta.z;}else if(current!=='walk')orbit.update();renderer.render(scene,camera);}animate();
  return()=>{cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);window.removeEventListener('blur',blur);orbit.dispose();walk.dispose();scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}if(o instanceof THREE.Sprite){o.material.map?.dispose();o.material.dispose();}});renderer.dispose();renderer.domElement.remove();api.current=null;};
 },[]);
 function select(m:Mode){setMode(m);api.current?.mode(m);}
 return <main><header><div><small>RESIDENTIAL / DIGITAL MODEL</small><h1>Saujana Gombak</h1><p>920 sq ft · 3 bedrooms · 2 bathrooms</p></div><span className="status">Interactive 3D</span></header><section className="workspace"><aside><h2>Explore apartment</h2><p>Choose your viewing mode.</p><div className="modes">{([['orbit','3D overview'],['plan','Top-down plan'],['walk','Walkthrough']] as const).map(([m,t])=><button className={mode===m?'active':''} key={m} onClick={()=>select(m)}>{t}</button>)}</div><hr/><label><input type="checkbox" checked={labels} onChange={e=>{setLabels(e.target.checked);api.current?.labels(e.target.checked);}}/> Room labels</label><button className="reset" onClick={()=>api.current?.reset()}>Reset camera</button><hr/><h3>Controls</h3><p>{mode==='walk'?'Click Enter walkthrough, use WASD or arrow keys to move, mouse to look, and Esc to release.':'Drag to rotate (3D mode), scroll to zoom, right-drag to pan.'}</p><h3>Model reference</h3><p>Resident-corrected layout. Dimensions estimated from 920 sq ft; not a measured survey.</p></aside><div className="viewport" ref={host}>{mode==='walk'&&!locked&&<div className="overlay"><button onClick={()=>api.current?.enter()}>Enter walkthrough</button><p>Desktop mouse and keyboard required</p></div>}{mode==='walk'&&locked&&<div className="crosshair">+</div>}<div className="viewtag">{mode==='orbit'?'PERSPECTIVE':mode==='plan'?'TOP VIEW':'FIRST PERSON'}</div></div></section><footer>Source geometry is editable in src/layout.json · No backend required</footer></main>;
}
createRoot(document.getElementById('root')!).render(<App/>);
