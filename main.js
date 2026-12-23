import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import parts from './parts.json'
import {wordmark} from './wordmark.js'
const $=s=>document.querySelector(s)
const viewer=$('#viewer'), stage=$('.stage'), story=$('#story')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const mobile=matchMedia('(max-aspect-ratio:11/10)')
const menu=$('#menu')
function toggle(open){
 menu.setAttribute('aria-expanded',String(open))
 $('#navigation').classList.toggle('open',open)
}
menu.onclick=()=>toggle(!$('#navigation').classList.contains('open'))
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggle(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)})
// The diagram. Each description points at one CAD solid (see parts.txt): i is the solid, at is a point on it in mm.
const chapters=[
 [
  {side:'left',i:5,at:[-63,-11,86],name:'Zinc strip',text:'Corrodes and gives up electrons. That flow is the signal we want to record.'},
  {side:'left',i:6,at:[-27,-11,86],name:'Copper strip',text:'Receives the electrons. Dissolved oxygen takes them up.'},
  {side:'left',i:1,at:[-80,-26,60],name:'Water sample',text:'Completes the circuit between the two metals.'},
  {side:'left',i:2,at:[-45,-19,30],name:'Water pump',text:'Optional. Lets us compare still and moving water.'},
  {side:'right',i:16,at:[80,-38,60],name:'Electronics box',text:'Holds the parts that read the current. It opens in the last step.'}
 ],[
  {side:'left',i:11,at:[-72,13,150],name:'Temperature probe',text:'Temperature changes how much oxygen the water holds.'},
  {side:'left',i:10,at:[-45,-29,158],name:'Dissolved solids probe',text:'Estimates dissolved solids from how well the water conducts.'},
  {side:'right',i:9,at:[-43,25,190],name:'pH probe',text:'A separate PASCO probe. We enter its reading by hand.'}
 ],[
  {side:'left',i:50,at:[62,-20,72],name:'ESP32-S3 controller',text:'Designed to save one row of readings every minute.'},
  {side:'left',i:43,at:[68,-22,44],name:'ADS1115 converter',text:'Turns the amplifier voltage into a number.'},
  {side:'right',i:56,at:[84,-24,161],name:'Dissolved solids board',text:'Turns the probe response into a voltage.'},
  {side:'right',i:48,at:[72,12,47],name:'LMC6482 amplifier',text:'Turns the tiny corrosion current into a voltage.'}
 ]
]
const callouts=$('#callouts'),leaders=$('#leaders')
let notes=[]
function describe(chapter){
 callouts.innerHTML=chapter.map((c,n)=>`<li class="${c.side}" style="animation-delay:${n*70}ms"><i>${n+1}</i><h3>${c.name}</h3><p>${c.text}</p></li>`).join('')
 leaders.innerHTML=chapter.map((c,n)=>`<g><polyline/><circle r="5"/><text>${n+1}</text></g>`).join('')
 notes=chapter.map((c,n)=>({...c,li:callouts.children[n],line:leaders.children[n]}))
}
// Put each description level with its part, keep them apart, then draw the lines. project turns a note into screen pixels.
function point(project){
 const W=stage.clientWidth,H=stage.clientHeight,small=mobile.matches
 for(const n of notes){[n.x,n.y]=project(n);n.h=n.li.offsetHeight;n.w=n.li.offsetWidth}
 for(const side of ['left','right']){
  const col=notes.filter(n=>n.side===side).sort((a,b)=>a.y-b.y),gap=26,top=H*.15,bottom=H*.86
  let y=top
  for(const n of col){n.t=Math.max(y,n.y-14);y=n.t+n.h+gap}
  y=bottom
  for(const n of col.reverse()){n.t=Math.max(top,Math.min(n.t,y-n.h));y=n.t-gap}
  for(const n of col){
   const [line,dot,text]=n.line.children,left=side==='left',edge=W*.04
   dot.setAttribute('cx',n.x);dot.setAttribute('cy',n.y);dot.setAttribute('r',small?10:5)
   text.setAttribute('x',n.x);text.setAttribute('y',n.y+4);text.style.display=small?'':'none';line.style.display=small?'none':''
   if(small)continue
   const x=left?edge:W-edge-n.w,s=left?x+n.w+14:x-14
   n.li.style.transform=`translate(${x}px,${n.t}px)`
   line.setAttribute('points',`${s},${n.t+12} ${s+(left?24:-24)},${n.t+12} ${n.x},${n.y}`)
  }
 }
}
let render=()=>{}, angle=0, tilt=0, override=null, progress=0, amount=0, frame, step=-1
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const smooth=x=>x*x*(3-2*x)
const steps=document.querySelectorAll('.steps button')
steps.forEach((b,i)=>{b.onclick=()=>scrollTo(0,(i+1)*stage.offsetHeight)})
function refresh(){
 const p=clamp(scrollY/stage.offsetHeight,0,3)
 if(Math.abs(p-progress)>.001)override=null
 progress=p
 const t=reduced.matches?Math.round(clamp(p)):smooth(clamp(p))
 const idx=Math.round(p)
 if(idx!==step){
  step=idx
  document.querySelectorAll('nav a').forEach((a,i)=>a.classList.toggle('active',i===Number(idx>0)))
  stage.classList.toggle('telling',idx>0)
  if(idx)describe(chapters[idx-1])
  steps.forEach((b,i)=>{b.classList.toggle('selected',i===idx-1);b.setAttribute('aria-pressed',i===idx-1)})
 }
 for(const el of document.querySelectorAll('h1,.intro,.scroll')){
  el.style.opacity=clamp(1-2*t);el.style.visibility=t>=.5?'hidden':'visible'
 }
 story.style.opacity=clamp(2*t-1);story.style.visibility=t>.5?'visible':'hidden'
 $('.shadow').style.opacity=1-.85*t
 animate()
}
function animate(){
 cancelAnimationFrame(frame)
 const target=override??(reduced.matches?Math.round(clamp(progress)):smooth(clamp(progress)))
 amount+=reduced.matches?target-amount:(target-amount)*.15
 if(Math.abs(amount-target)<.001)amount=target
 else frame=requestAnimationFrame(animate)
 $('#explode span').textContent=target>.5?'Assemble':'Exploded view'
 render()
}
// From the top of the page, opening the model goes straight to the diagram.
$('#explode').onclick=()=>{if(progress<.5)return scrollTo(0,stage.offsetHeight);override=(override??1)>.5?0:1;animate()}
$('#resetView').onclick=()=>{angle=tilt=0;override=null;animate()}
let last
viewer.onpointerdown=e=>{viewer.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY]}
viewer.onlostpointercapture=()=>last=null
viewer.onpointermove=e=>{
 if(!last)return
 angle-=(e.clientX-last[0])*.009;tilt=clamp(tilt+(e.clientY-last[1])*.006,-.55,.7)
 last=[e.clientX,e.clientY];render()
}
viewer.onkeydown=e=>{
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault();angle+=({ArrowRight:-.2,ArrowLeft:.2}[e.key]||0)
 tilt=clamp(tilt+({ArrowUp:.1,ArrowDown:-.1}[e.key]||0),-.55,.7);render()
}
addEventListener('scroll',refresh,{passive:true})
addEventListener('resize',refresh)
refresh()
async function init(){
 const r=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true})
 r.setPixelRatio(Math.min(devicePixelRatio,2))
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,1,2000)
 cam.up.set(0,0,1)
 const env=new RoomEnvironment(),pm=new T.PMREMGenerator(r)
 scene.environment=pm.fromScene(env,.04).texture;env.dispose();pm.dispose()
 scene.environmentIntensity=.8
 const key=new T.DirectionalLight(0xfffaff,1.85);key.position.set(-250,-300,450);scene.add(key)
 r.shadowMap.enabled=true
 r.shadowMap.type=T.PCFShadowMap
 key.castShadow=true
 Object.assign(key.shadow.camera,{left:-235,right:235,top:290,bottom:-120,near:30,far:1050})
 key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.35;key.shadow.bias=-.00015;key.shadow.radius=4
 const rim=new T.DirectionalLight(0xc6e4ff,1.7);rim.position.set(80,200,130);scene.add(rim)
 const raw=await fetch('/station.dat')
 const buffer=await new Response(raw.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 let offset=0
 function take(type,n){const a=new type(buffer,offset,n);offset+=a.byteLength;return a}
 const material=(color,metalness=.15,roughness=.32,o={})=>new T.MeshStandardMaterial({color,metalness,roughness,...o})
 const white=material(0xe3ecf6,.33), steel=material(0x9baec4,.84,.22),blue=material(0x064bc6,.42,.24), navy=material(0x2b4468,.38),pcb=material(0x077e77,0,.75),copper=material(0xe17c3b,.75,.28)
 const glass=material(0x9ed9ff,.45,.08,{transparent:true,opacity:.24,depthWrite:false,side:T.DoubleSide})
 const objects=[]
 function add(g,m,i){
  const mesh=new T.Mesh(g,m);scene.add(mesh);objects.push({mesh,i});return mesh
 }
 const colors=[white,glass,navy,white,blue,steel,copper,white,white,navy,steel,steel,blue,blue,blue,blue,navy,pcb,pcb]
 parts.forEach(([n,k],i)=>{
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(take(Float32Array,n),3))
  g.setAttribute('normal',new T.BufferAttribute(take(Float32Array,n),3))
  g.setIndex(new T.BufferAttribute(take(Uint32Array,k),1))
  const m=colors[i]??(i===55?white:[43,56,29,30,31,39,40,46].includes(i)?blue:[42,44,47,61,62,63].includes(i)?copper:i<27||i>50||[34,35,36].includes(i)?steel:navy)
  const mesh=add(g,m,i);if(i===1)mesh.renderOrder=4
  else{mesh.castShadow=true;mesh.receiveShadow=true}
 })
 const water=new T.CylinderGeometry(41,41,89,96).rotateX(Math.PI/2).translate(-45,0,53)
 add(water,material(0x219fff,.15,.12,{transparent:true,opacity:.5,depthWrite:false,side:T.DoubleSide}),1).renderOrder=2
 add(new T.TorusGeometry(40.8,.55,10,100).translate(-45,0,97.5),material(0x79ceff),1)
 // Flexible leads are illustrative and only shown with the lid seated.
 const cables=[[-45,-26,184],[-72,14,170],[-45,26,206]].map(([x,y,z],i)=>{
  const points=[[x,y,z],[x+2,y,z+13],[x+18,y,211+i*5],[5+i*8,y,180+i*7],[19,y*.7,76],[32,y*.7,68]]
  const mesh=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),80,1.55,12),navy)
  scene.add(mesh);return mesh
 })
 wordmark().then(mark=>{scene.add(mark);objects.push({mesh:mark,i:0});render()})
 // Soft occlusion at the base of the jar and electronics.
 const shade=document.createElement('canvas');shade.width=shade.height=128
 const ctx=shade.getContext('2d'),grad=ctx.createRadialGradient(64,64,6,64,64,64)
 grad.addColorStop(0,'#142944aa');grad.addColorStop(1,'#14294400');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 for(const x of [-45,56])add(new T.PlaneGeometry(128,126).translate(x,0,3.4),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false}),0)
 // Every solid belongs to the test cell or the electronics. The cell steps aside for the last chapter.
 const cell=new Map()
 for(const o of objects)if(o.i<16){
  const m=o.mesh.material
  if(!cell.has(m)){const c=m.clone();c.userData.opacity=m.opacity;c.userData.solid=!m.transparent;cell.set(m,c)}
  o.mesh.material=cell.get(m)
 }
 const shift=(i,a,u)=>{
  let x=0,z=0
  if(i===0)z=-20
  if(i>0&&i<16){x=-24;z=i<=2?0:i<9?62:i<12?90+u*21:62}
  if(i>=16){x=28;z=i===16?-25:i>=55?155:i===18||i>=27&&i<=34||i===50?75:24}
  if(i>=64)z+=18
  return [x*a,z*a-(i>=55?76:0)]
 }
 const spot=new T.Vector3()
 render=()=>{
  const a=amount,p=reduced.matches?Math.round(progress):progress
  const u=smooth(clamp(p-1)),v=smooth(clamp(p-2))*a
  for(const {mesh,i} of objects){
   const [x,z]=shift(i,a,u);mesh.position.set(x,0,z)
   if(i<16)mesh.visible=v<.98
  }
  const fade=1-clamp(v*1.6)
  for(const c of cell.values()){c.opacity=c.userData.opacity*fade;if(c.userData.solid)c.transparent=fade<1}
  for(const {mesh,i} of objects)if(i===0&&mesh.material.map)mesh.material.opacity=fade
  cables.forEach(c=>c.visible=a<.12)
  const az=angle+.51-a*.84+u*.47+v*.49,el=tilt+.36+a*.04+v*.02
  const center=new T.Vector3(89*v,0,94+a*45-14*v)
  cam.position.set(Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)).multiplyScalar(700).add(center)
  cam.lookAt(center)
  // The canvas fills the stage. The model takes this share of its height, centred on this line.
  const W=viewer.clientWidth,H=viewer.clientHeight,ratio=W/H,small=mobile.matches,t=clamp(a)
  const share=small?.54-.12*t:ratio<1.4?.69-.03*t:.78-.04*t,line=small?.42-.09*t:.53-.03*t
  const h=Math.max((276+a*130-v*96)/share,(262+a*92-v*170)/ratio)
  cam.top=h*line;cam.bottom=-h*(1-line);cam.left=-h*ratio/2;cam.right=-cam.left
  cam.updateProjectionMatrix();r.render(scene,cam)
  if(step>0){
   callouts.style.opacity=leaders.style.opacity=clamp(a*3-2)
   point(n=>{
    const [x,z]=shift(n.i,a,u)
    spot.set(n.at[0]+x,n.at[1],n.at[2]+(z)).project(cam)
    return [(spot.x+1)/2*W,(1-spot.y)/2*H]
   })
  }
 }
 new ResizeObserver(()=>{r.setSize(viewer.clientWidth,viewer.clientHeight,false);render()}).observe(viewer)
 viewer.replaceChildren(r.domElement);render()
}
init().catch(err=>{console.error(err);$('.controls').hidden=true;viewer.removeAttribute('tabindex')})

