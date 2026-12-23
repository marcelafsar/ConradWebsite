import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import parts from './parts.json'
const $=s=>document.querySelector(s)
const viewer=$('#viewer'), stage=$('.stage'), story=$('#story')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const mobile=matchMedia('(max-width:850px),(max-aspect-ratio:11/10)')
const menu=$('#menu')
function toggle(open){
 menu.setAttribute('aria-expanded',String(open))
 $('#navigation').classList.toggle('open',open)
}
menu.onclick=()=>toggle(!$('#navigation').classList.contains('open'))
document.addEventListener('click',e=>{if(!menu.contains(e.target))toggle(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)})
const chapters=[
 ['The test cell','A small pump circulates the sample around zinc and copper strips. As zinc corrodes, electrons flow through the circuit connecting the metals.'],
 ['Water probes','The probes track temperature, pH and dissolved solids. Comparing these readings with the current helps us investigate why corrosion changes.'],
 ['The logger','An amplifier turns a tiny current into a voltage. A digital converter and ESP32 board let the logger record how that signal changes over time.']
]
let render=()=>{}, angle=0, tilt=0, override=null, progress=0, amount=0, frame, step=-1
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
const smooth=x=>x*x*(3-2*x)
const steps=document.querySelectorAll('.steps button')
steps.forEach((b,i)=>{b.onclick=()=>scrollTo(0,(i+1)*stage.offsetHeight);b.ariaLabel=chapters[i][0]})
function refresh(){
 const p=clamp(scrollY/stage.offsetHeight,0,3)
 if(Math.abs(p-progress)>.001)override=null
 progress=p
 const t=reduced.matches?Math.round(clamp(p)):smooth(clamp(p))
 const idx=Math.round(p)
 if(idx!==step){
  step=idx
  document.querySelectorAll('nav a').forEach((a,i)=>a.classList.toggle('active',i===Number(idx>0)))
  if(idx){story.querySelector('h2').textContent=chapters[idx-1][0];story.querySelector('p').textContent=chapters[idx-1][1]}
  steps.forEach((b,i)=>b.classList.toggle('selected',i===idx-1))
 }
 for(const el of document.querySelectorAll('h1,.intro,.scroll')){
  el.style.opacity=clamp(1-2*t);el.style.visibility=t>=.5?'hidden':'visible'
 }
 story.style.opacity=clamp(2*t-1);story.style.visibility=t>.5?'visible':'hidden'
 for(const el of [viewer,$('.shadow')])el.style.left=50+(mobile.matches?0:17)*t+'%'
 viewer.style.top=mobile.matches?42-6*t+'%':'53%'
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
$('#explode').onclick=()=>{override=(override??progress)>.5?0:1;animate()}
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
 scene.environmentIntensity=.74
 const key=new T.DirectionalLight(0xfffaff,1.85);key.position.set(-250,-300,450);scene.add(key)
 r.shadowMap.enabled=true
 r.shadowMap.type=T.PCFShadowMap
 key.castShadow=true
 Object.assign(key.shadow.camera,{left:-235,right:235,top:290,bottom:-120,near:30,far:1050})
 key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.35;key.shadow.bias=-.00015;key.shadow.radius=4
 const rim=new T.DirectionalLight(0xc6e4ff,2);rim.position.set(80,200,130);scene.add(rim)
 const raw=await fetch('/station.dat')
 const buffer=await new Response(raw.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 let offset=0
 function take(type,n){const a=new type(buffer,offset,n);offset+=a.byteLength;return a}
 const material=(color,metalness=.15,roughness=.32,o={})=>new T.MeshStandardMaterial({color,metalness,roughness,...o})
 const white=material(0xe3ecf6,.33), steel=material(0x9baec4,.84,.22),blue=material(0x064bc6,.42,.24), navy=material(0x122843,.38),pcb=material(0x077e77),copper=material(0xe17c3b,.75,.28)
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
 // Soft occlusion at the base of the jar and electronics.
 const shade=document.createElement('canvas');shade.width=shade.height=128
 const ctx=shade.getContext('2d'),grad=ctx.createRadialGradient(64,64,6,64,64,64)
 grad.addColorStop(0,'#142944aa');grad.addColorStop(1,'#14294400');ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 for(const x of [-45,56])add(new T.PlaneGeometry(128,126).translate(x,0,3.4),new T.MeshBasicMaterial({map:new T.CanvasTexture(shade),transparent:true,depthWrite:false}),0)
 render=()=>{
  const a=amount,p=reduced.matches?Math.round(progress):progress
  const u=smooth(clamp(p-1)),v=smooth(clamp(p-2))
  for(const {mesh,i} of objects){
   let x=0,z=0
   if(i===0)z=-20
   if(i>0&&i<16){x=-24;z=i<=2?0:i<9?62:i<12?90+u*21:62}
   if(i>=16){x=28;z=i===16?-25:i>=55?155:i===18||i>=27&&i<=34||i===50?75:24}
   if(i>=64)z+=18
   mesh.position.set(x*a,0,z*a-(i>=55?76:0))
  }
  cables.forEach(c=>c.visible=a<.12)
  const az=angle+.51-a*.84+u*.86+v*.34,el=tilt+.36+a*.04+v*.24
  const center=new T.Vector3(0,0,94+a*45)
  cam.position.set(Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)).multiplyScalar(700).add(center)
  cam.lookAt(center)
  const ratio=viewer.clientWidth/viewer.clientHeight
  const h=Math.max(276+a*130,(262+a*92)/ratio)
  cam.top=h/2;cam.bottom=-h/2;cam.left=-h*ratio/2;cam.right=-cam.left
  cam.updateProjectionMatrix();r.render(scene,cam)
 }
 new ResizeObserver(()=>{r.setSize(viewer.clientWidth,viewer.clientHeight,false);render()}).observe(viewer)
 viewer.replaceChildren(r.domElement);render()
}
init().catch(err=>{console.error(err);$('.controls').hidden=true;viewer.removeAttribute('tabindex')})

