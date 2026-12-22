import {grasp} from './grasp.js'
import {trail,grips} from './secondary.js'
import {action,performanceRig,timing} from './motion.js'
import {lens} from './lens.js'
import {dial} from './reward.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {BloomEffect,EffectComposer,EffectPass,RenderPass,ToneMappingEffect,ToneMappingMode,VignetteEffect} from 'postprocessing'
import {v,mesh,group,noise,shadow,smooth,mix,pi,tau,tex} from './util.js'
import {hearth} from './hearth.js'
import {night} from './night.js'
import {outfit} from './outfit.js'
import {makeLine} from './line.js'
const {sin,cos,abs,max,min,exp}=Math
// Every file the scene needs, as absolute URLs. A host can download these ahead of time (and report real progress)
// before it calls createRooftop. The literals are written out so a bundler can find and ship them.
export const ASSETS={
 hen:new URL('../web/models/heist_hen_A.glb',import.meta.url).href,
 glove:new URL('../grip/Mischief_Grip.web.glb',import.meta.url).href,
 loot:new URL('../web/models/heist_loot.glb',import.meta.url).href,
 rock:new URL('./rock.jpg',import.meta.url).href,
 relief:new URL('./relief.jpg',import.meta.url).href,
 snow:new URL('./powder.jpg',import.meta.url).href,
 knit:new URL('../web/tex_heist/knit_normal.jpg',import.meta.url).href,
 hide:new URL('../grip/Hide.jpg',import.meta.url).href,
 pores:new URL('../grip/Pores.jpg',import.meta.url).href,
}
export const ASSET_URLS=Object.values(ASSETS)
/**
 * Builds the rooftop. `opts`: `container` (where the canvas goes, default body), `search` (query string, default the page's),
 * `standalone` (the preview page: owns window.rooftop and mounts the game itself), `external` (the host owns the clock),
 * `autostart` (false: stay idle until `start()`). Returns `{host, canvas, start, stop, dispose}`. While stopped it draws and
 * listens to nothing; `dispose()` frees the GPU resources.
 */
export async function createRooftop(opts={}){
const q=new URLSearchParams(opts.search??location.search)
const renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:q.has('t')})
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
const container=opts.container||document.body;container.append(renderer.domElement)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(50.1,innerWidth/innerHeight,.022,110)
scene.add(cam)
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const load=p=>loader.loadAsync(p).then(g=>g)
const [chicken,glove,loot,rock,relief,snow,knit,hide,pores]=await Promise.all([
 load(ASSETS.hen),load(ASSETS.glove),load(ASSETS.loot),
 tex(ASSETS.rock,true),tex(ASSETS.relief),tex(ASSETS.snow),tex(ASSETS.knit),tex(ASSETS.hide,true),tex(ASSETS.pores)])
const tx={rock,relief,snow,knit,hide,pores}
const moon=new T.DirectionalLight(0xbbcfff,1.14);moon.position.set(2.6,1.94,-4.3);moon.castShadow=true
Object.assign(moon.shadow.camera,{left:-1.6,right:1.6,top:1.6,bottom:-1.6,near:1,far:10})
moon.shadow.mapSize.set(2048,2048);moon.shadow.bias=-.00015;moon.shadow.normalBias=.002;moon.shadow.radius=3.2
scene.add(moon,moon.target,new T.HemisphereLight(0x8fa4c3,0x231a28,.235))
scene.environment=new T.PMREMGenerator(renderer).fromScene(new RoomEnvironment(),.045).texture;scene.environmentIntensity=.056
function lamp(col,power,reach,x,y,z,parent=scene){const l=new T.PointLight(col,power,reach,2);l.position.set(x,y,z);parent.add(l);return l}
const birdKey=lamp(0xffc89c,.24,1.18,-.32,.82,.56)
const rim=lamp(0xb8d2ff,1.22,1.23,-.65,.66,-.34)
const cuffLight=lamp(0xffd8b2,.036,.44,0,0,0)
const wrist=lamp(0xe6c5b4,.048,.58,-.066,.108,-.15,cam)
const glint=lamp(0xffcf82,.01,.35,0,0,0)
const sky=night(scene,cam,tx);hearth(scene,tx)
const hero=group(scene),hen=chicken.scene;hero.add(hen)
const {socket,head,body,act,smoke,fan}=outfit(hen,tx,!q.has('bare'))
const rig=performanceRig(hero,hen,body,head,fan)
const mixer=new T.AnimationMixer(hen)
const actions={}
for(const name of ['Pose_Rest','Lower_Dangle','Grab_Loot']){
 const action=mixer.clipAction(T.AnimationClip.findByName(chicken.animations,name))
 actions[name]=action;action.play();action.paused=true
}
const by=n=>hen.getObjectByName(n)
const footL=by('CHICKEN_-L-Foot_031'),footR=by('CHICKEN_-R-Foot_019')
const ember=lamp(0xff5319,.003,.098,0,0,0)
const releaseSmoke=trail(scene)
const footShadows=[shadow(scene,0,0,0,.26,.18,.94),shadow(scene,0,0,0,.25,.18,.94)]
const belly=shadow(scene,0,0,0,.56,.54,.55)
const left=glove.scene,right=left.clone();cam.add(left,right)
left.traverse(o=>{if(o.isMesh){o.material.side=T.FrontSide;o.receiveShadow=false}})
left.traverse(o=>{if(o.isMesh)o.material.color.multiplyScalar(.66)})
// Only the back of the coat extends past the cuff. Keep the glove at asset scale.
left.traverse(o=>{
 if(!o.isMesh)return
 const p=o.geometry.attributes.position
 for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),r=Math.max(0,-x*.568-y*.823-.11)
   p.setXY(i,x-.568*.72*r,y-.823*.72*r)
 }
 p.needsUpdate=true;o.frustumCulled=false
})
const relax=grips(left,right)
const line=makeLine(scene,left)
const coil=[]
for(let i=0;i<=252;i++){
 const t=i/252,a=t*tau*3.07,r=.105+.064*t+.009*sin(a*2+.26)
 const x=-1.46+cos(a)*r,z=.51+sin(a)*r*.75
 const y=-.145-max(0,abs(z-.36)-.08)*.61-.06*abs(x)+.036*noise(4*x,4*z,1)+.018*noise(10*x,10*z,2)
 coil.push(v(x,y+.009+t*.007,z))
}
const coilM=line.mat.clone();coilM.color.setRGB(.66,.57,.48);coilM.vertexColors=false
const coilG=new T.TubeGeometry(new T.CatmullRomCurve3(coil),312,.011,10)
const coUV=coilG.attributes.uv
for(let i=0;i<coUV.count;i++){const s=coUV.getX(i);coUV.setXY(i,coUV.getY(i),s*41)}
mesh(scene,coilG,coilM)
const fill=lamp(0xffb17c,.17,1.15,.056,.16,.085)
const blue=lamp(0xb3c7e7,.078,1.1,-.42,.25,.18)
// A cool bounce just inside the lip keeps the moving silhouette legible in the shaft.
const spill=lamp(0xa2c5ff,.16,2.28,-.14,-.18,.26)
// What the hen carries hangs from a holder the grasp code moves. Standalone it is the watch; inside the game
// (`opts.sack`) it is a closed sack until the host says what was won (`host.setLoot`), swapped in at the reveal.
const holder=new T.Group();scene.add(holder)
const watch=holder
const watchModel=loot.scene;dial(watchModel)
const feet={custom:false,x0:0,spread:.039,lift:.075,z:-.008,radial:.3,curl:1}
const carry=grasp(body,holder,feet)
const prep=m=>m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;if(o.material.metalness>.5)o.material.envMapIntensity=3}})
prep(watchModel)
function makeSack(){
 const g=new T.Group()
 const cloth=new T.MeshStandardMaterial({color:0x4a3b30,roughness:.95,map:tx.knit,metalness:0})
 const bag=new T.LatheGeometry([[0,-.07],[.045,-.066],[.074,-.034],[.072,.012],[.046,.046],[.02,.066],[.014,.078],[.03,.1],[.026,.108]].map(([x,y])=>new T.Vector2(x,y)),28)
 mesh(g,bag,cloth)
 mesh(g,new T.TorusGeometry(.021,.0038,8,24),new T.MeshStandardMaterial({color:0xb99a68,roughness:.8}),[0,.066,0]).rotation.x=pi/2
 return g
}
// How big things are: the hen is a real hen (about 40 cm) and measures about .55 in scene units, so one real metre is
// 1.4 scene units. The holder is scaled by 1.23, which the item's own scale has to take back out.
const REACH=.045
const SCENE_PER_M=1.4,HOLDER=1.23
// Things whose top is not what a hen would hold (leaves, a toe post): the band of their height to look in.
const WINDOWS={plant:[.25,.4]}
// Item top, in holder space, so that the ankles (about .072 above the case centre) sit just above it.
const TOP=-.112
let carried=null
function disposeModel(m){m.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(x=>{if(!x)return;for(const k in x){const t=x[k];if(t&&t.isTexture)t.dispose()};x.dispose()})})}
// `box` is the item's bounding box in its own space; the item hangs from the middle of its top edge.
// Where a hen could actually hold the thing: look down the top of it for the thinnest part (a neck, a stem, a handle, a
// strap), highest first. If everything up there is too thick for toes, hold the front edge of the top instead, so the
// feet are never inside a bowl, a slot or a hat. `window` limits the search to a band of the height (0 bottom, 1 top).
function findGrip(m,box,metresPerUnit,window=[.6,1]){
 const pts=[],t=v();m.updateMatrixWorld(true)
 m.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i+=2){t.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);pts.push(t.x,t.y,t.z)}})
 const H=box.max.y-box.min.y,reach=.07/metresPerUnit,bins=[]
 const lo=box.min.y+H*window[0],hi=box.min.y+H*window[1],step=(hi-lo)/18,band=step*.75
 for(let y=hi;y>=lo;y-=step){
  let n=0,x0=1e9,x1=-1e9,z0=1e9,z1=-1e9
  for(let i=0;i<pts.length;i+=3)if(Math.abs(pts[i+1]-y)<band){n++;x0=Math.min(x0,pts[i]);x1=Math.max(x1,pts[i]);z0=Math.min(z0,pts[i+2]);z1=Math.max(z1,pts[i+2])}
  if(n>=6)bins.push({y,w:x1-x0,d:z1-z0,cx:(x0+x1)/2,cz:(z0+z1)/2,z1})
 }
 if(!bins.length)return {x:(box.min.x+box.max.x)/2,y:box.max.y,z:(box.min.z+box.max.z)/2,w:box.max.x-box.min.x,d:box.max.z-box.min.z}
 const thin=Math.min(...bins.map(b=>b.d)),pick=bins.find(b=>b.d<=Math.max(thin*1.3,.008/metresPerUnit))
 if(pick.d<=reach)return {x:pick.cx,y:pick.y,z:pick.cz,w:pick.w,d:pick.d}
 const top=bins[0]
 return {x:top.cx,y:top.y,z:top.z1-Math.min(top.d*.5,.012/metresPerUnit),w:top.w,d:Math.min(top.d,.03/metresPerUnit)}
}
// Where the two feet stand on this item and how far each must sink (or rise) to touch the surface right under it:
// a ray drops through each foot's footprint onto the model and the highest hit is what that foot rests on.
const rayDown=new T.Raycaster(),rayAt=v(),rayDir=v(0,-1,0)
function footing(m,box,g,k){
 const bx=(box.min.x+box.max.x)/2,bz=(box.min.z+box.max.z)/2
 const w=g.w*k,d=g.d*k,spread=Math.min(.042,Math.max(.012,w*.3))
 const dy=[0,0],miss=[0,0]
 m.updateMatrixWorld(true)
 ;[1,-1].forEach((side,i)=>{
  let best=-Infinity
  for(const ox of[-.009,0,.009])for(const oz of[-.02,-.007,.007]){
   rayAt.set(g.x+(side*spread+ox)/k,box.max.y+1,g.z+oz/k);rayDown.set(rayAt,rayDir)
   const hit=rayDown.intersectObject(m,true)[0];if(hit)best=Math.max(best,hit.point.y)
  }
  const drop=(best-g.y)*k
  // Nothing under the foot, or only something far below the held part: the held part stays where it is.
  if(best===-Infinity||drop<-.014)miss[i]=1;else dy[i]=Math.min(.02,drop)
 })
 return {x0:(g.x-bx)*k,spread,z:-.008+(g.z-bz)*k,dy,miss,w,d}
}
// The sack opens onto the won item: the sack shrinks away while the item grows into its place, with a flash.
let opening=null,flash=0
function endOpening(){if(!opening)return;holder.remove(opening.sack);opening.item.scale.setScalar(opening.k);opening=null;flash=0}
function show(model,box,k,own,grip,foot){
 endOpening()
 const fromSack=sack&&carried&&carried.model===sack&&own
 if(carried&&!fromSack){holder.remove(carried.model);if(carried.own)disposeModel(carried.model)}
 const g=grip||{x:(box.min.x+box.max.x)/2,y:box.max.y,z:(box.min.z+box.max.z)/2,w:box.max.x-box.min.x,d:box.max.z-box.min.z}
 // The item hangs centred under the hen; it is the feet that move to the part being held.
 const bx=(box.min.x+box.max.x)/2,bz=(box.min.z+box.max.z)/2
  // Broad things hang a little lower so they clear the hen's belly.
 const wide=Math.max((box.max.x-box.min.x),(box.max.z-box.min.z))*k,drop=Math.min(.02,Math.max(0,(wide-.08)*.3))
 const f=foot||{x0:(g.x-bx)*k,spread:Math.min(.042,Math.max(.012,g.w*k*.3)),z:-.008+(g.z-bz)*k,dy:[0,0],w:g.w*k,d:g.d*k}
 // Legs only reach so far to the side: a part held far from the middle is brought under the hen instead.
 const side=Math.abs(f.x0)>REACH?f.x0-Math.sign(f.x0)*REACH:0
 model.scale.setScalar(k);model.position.set(-bx*k-side,TOP-drop-g.y*k,-.008-bz*k)
 if(fromSack){opening={sack,item:model,k,start:performance.now()};model.scale.setScalar(.001)}
 holder.add(model);carried={model,own};if(globalThis.__rooftopDebug)(globalThis.__carryLog||=[]).push({what:own?'item':'sack',at:globalThis.__sceneT})
 // Where the feet go for this thing: apart in proportion to the part they hold, toes closing less around thick parts.
 const w=f.w,d=f.d
 Object.assign(feet,{custom:true,x0:f.x0-side,spread:f.spread,lift:.072,dy:f.dy,z:f.z,radial:w<.05?.45:.25,curl:Math.min(1.05,Math.max(.55,1.05-d*6))})
}
function showWatch(){if(carried){holder.remove(carried.model);if(carried.own)disposeModel(carried.model)};watchModel.scale.setScalar(1);watchModel.position.set(0,0,0);holder.add(watchModel);carried={model:watchModel,own:false};feet.custom=false}
const sack=opts.sack||q.has('sack')||q.has('loot')?makeSack():null
const sackBox=new T.Box3(v(-.04,-.07,-.04),v(.04,.1,.04))
if(sack){prep(sack);show(sack,sackBox,1,false)}else showWatch()
// World-space attenuation below the chimney opening, including the dangling end of the rope.
const seen=new Set()
function dim(root){root.traverse(o=>{
 if(!o.material||seen.has(o.material))return;seen.add(o.material)
 o.material.onBeforeCompile=shader=>{
 shader.vertexShader='varying float shaftY;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nshaftY=(modelMatrix*vec4(transformed,1.)).y;')
 shader.fragmentShader='varying float shaftY;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','outgoingLight *= smoothstep(-2.01,.09,shaftY);\n#include <opaque_fragment>')
 }
})}
for(const obj of [hero,watch,scene.children.find(o=>o.material===line.mat)])dim(obj)
const composer=new EffectComposer(renderer,{multisampling:4,frameBufferType:T.HalfFloatType})
composer.addPass(new RenderPass(scene,cam))
if(!q.has("sharp"))composer.addPass(new EffectPass(cam,lens()))
// Dreamy: the highlights (moon, snow, far lights) bloom wider and softer, the shadows stay where they are. Only the
// picture is touched: the host's text and buttons are DOM on top of it. `dream:false` is the plain look.
const dreamy=opts.dream!==false&&!q.has('nodream')
const bloom=new BloomEffect(dreamy?{mipmapBlur:true,intensity:.95,radius:1,levels:9,luminanceThreshold:.5,luminanceSmoothing:.4}:{mipmapBlur:true,intensity:.39,luminanceThreshold:.83})
opts.container&&(opts.container.__bloom=bloom)
composer.addPass(new EffectPass(cam,bloom,new ToneMappingEffect({mode:ToneMappingMode.ACES_FILMIC}),new VignetteEffect({offset:.37,darkness:.64})))
function resize(){
 const w=innerWidth,h=innerHeight;cam.aspect=w/h
 if(q.has('plumage'))cam.setViewOffset(w*1.94,h*1.94,w*.013,h*.023,w,h)
 else if(q.has('grip'))cam.setViewOffset(w*3.5,h*3.5,w*1.52,h*2.31,w,h)
 else if(q.has('detail'))cam.setViewOffset(w*3.3,h*3.3,w*(q.has("return")?1.32:.775),h*(q.has("return")?.14:.205),w,h)
 renderer.setPixelRatio(+(q.get('dpr')||min(devicePixelRatio,1.35)));renderer.setSize(w,h);composer.setSize(w,h)
 cam.updateProjectionMatrix()
}
resize()
const pos=o=>o.getWorldPosition(v())
function pose(a,time,weight){
 const action=actions[a];action.time=time%action.getClip().duration;action.setEffectiveWeight(weight)
}
function setHand(obj,x,y,z,roll,side,tilt){
 const scale=2*Math.tan(cam.fov*pi/360),w=cam.aspect*scale
 obj.position.set((x-.5)*z*w,(.5-y)*z*scale,-z);obj.rotation.set(0,0,0)
 obj.rotateY(side===1?.32:.74);obj.rotateX(-.05+tilt);obj.rotateZ(roll);obj.scale.x=side
 obj.updateMatrixWorld(true)
}
const px={x:0,y:0,targetX:0,targetY:0}
let info=null
// A panel over the right of the screen: the picture slides left by that share of the width, easing there on its own.
function framing(){
 const now=performance.now(),dt=Math.min(.1,(now-shiftAt)/1000);shiftAt=now
 shift+=(inset-shift)*(1-Math.exp(-dt*3.2))
 if(q.has('plumage')||q.has('grip')||q.has('detail'))return
 if(shift>.0005){cam.setViewOffset(innerWidth,innerHeight,shift*innerWidth,0,innerWidth,innerHeight);cam.updateProjectionMatrix();shifted=true}
 else if(shifted){cam.clearViewOffset();cam.updateProjectionMatrix();shifted=false}
}
function draw(t,idle,drive=1,chart=null){
 lootStep(t)
 const m=action(t,idle,drive,chart)
 const {launch:lift,air:flying,drop:down,rise,heave,roll,sway,crouch,turn:nod,tug}=m
 const dive=down-rise,focus=smooth(2.69,4.46,t)-smooth(13.11,15.61,t),reveal=smooth(14.36,15.865,t)
 const wave=roll*.43+heave*1.68+.47*m.settle+.19*m.catchLine
 const breath=sin(idle*1.84)
 const yaw=.526-.15*focus,tilt=.672+.715*focus-.122*reveal+.021*m.inspect-.008*m.peek+.022*m.settle-.122*(smooth(2.43,2.77,t)-smooth(2.795,3.265,t))+.012*m.catchLine-.026*nod
 cam.fov=(50.1+focus*3+reveal*9+3.3*sin(min(1,max(0,lift))*pi)+2.4*nod)+Math.max(0,(1.73-cam.aspect)*22);cam.updateProjectionMatrix()
 framing()
 cam.position.set(.292-.25*focus-.035*reveal+px.x*.026,.806+.136*focus+.003*breath+.014*wave+.134*reveal+.022*(smooth(2.48,2.93,t)-smooth(2.98,3.53,t)),.899-.705*focus+.016*px.y+.08*reveal-.049*(smooth(2.6,3.19,t)-smooth(3.23,4.3,t)))
 cam.rotation.order='YXZ';cam.rotation.set(-tilt+px.y*.009+breath*.0016,yaw+px.x*.012,-.011+.011*wave,'YXZ');cam.updateMatrixWorld()
 const loaded=smooth(7.88,8.48,t)
 pose('Pose_Rest',0,1-flying)
 pose('Lower_Dangle',idle*.65,flying*(1-loaded))
 pose('Grab_Loot',min(1.19,max(0,t-7.3)),loaded)
 mixer.update(0)
 const jump=m.spring
 const bob=flying*(.011*sin(3.14*idle)+.006*sin(4.76*idle+.8))
 const hung=m.hang,pendulum=.039*sin(2.4*idle)+.013*sin(3.47*idle+.91)
 const arc=.112*flying*(1-smooth(3.47,4.85,t))
 hero.position.set(mix(-.543,0,lift)+.083*sway-.027*reveal+.018*m.roll+arc+pendulum*hung,
  .019+m.altitude+2.898*rise+.242*heave-.075*tug-.051*crouch+bob+.081*m.settle-.018*m.inspect,
  mix(.206,-.032,lift)+.053*sin(idle*2.37)*dive+.046*sway+.035*hung*sin(idle*2.15))
 hero.rotation.set(-.021*lift+.072*wave+.096*jump+.12*sway-.128*m.catchLine+.24*m.pend+.065*m.fold+.037*hung*sin(idle*2.4),
  1.985-.42*lift+.58*m.twist-.17*rise+.093*sin(idle*2.23)*flying+.22*sway+.101*m.lean-.05*m.peek,
  .149*sway-.29*m.pend+.039*sin(idle*3.75)*flying+.08*m.lean-.081*m.fold+.075*m.inspect,'YXZ')
 hero.scale.setScalar(1.18)
 hero.updateMatrixWorld(true)
 rig.pose(m)
 hero.updateMatrixWorld(true)
 // Once the rope checks the jump, solve the body from the harness
 // downwards. The top of the loaded span stays over the flue.
 const tension=smooth(3.09,3.48,t)
 const present=smooth(13.91,15.72,t)
 const lowerWrist=.123*(smooth(13.44,14.54,t)-smooth(14.59,15.67,t))+.041*(smooth(3.08,3.47,t)-smooth(3.53,4.03,t))
 const top=v(-.166+.072*present+.028*m.left-.02*m.right+.009*breath,
  .522+.298*present-.041*focus-lowerWrist-.044*m.left+.024*m.right-.035*tug-.052*m.catchLine+.009*breath,
  .086+.334*present+.024*m.feed)
 const length=.133-m.altitude-2.898*rise+.349*present-lowerWrist-.14*heave+.028*tug-.037*m.left+.018*m.right
 const cable=Math.max(.24,length)
 const lateral=.05+.005*present+m.deflect+.018*m.roll+.009*sin(2.82*idle)
 const fore=-.091*present+m.trail+.018*sin(2.41*idle)
 const end=top.clone().add(v(lateral,-Math.sqrt(Math.max(.001,cable*cable-lateral*lateral-fore*fore)),fore))
 hero.position.addScaledVector(end.sub(pos(socket)),tension)
 // While the haul is played the hen (and the rope's end on its harness) sinks into the dark under the opening, so
 // the rope runs down out of sight instead of ending in mid air. When the prize is known they are pulled back up.
 const hiding=concealed&&t>7,now2=performance.now(),dt2=Math.min(.1,Math.max(0,(now2-sinkAt)/1000));sinkAt=now2
 sink=t<=7?0:hiding?Math.min(1,sink+dt2/.5):Math.max(0,sink-dt2/1.5)
 hero.position.y-=SINK_DEPTH*smooth(0,1,sink)
 hero.updateMatrixWorld(true)
 // The hen stays out of sight while the haul is still being played: the host shows it once the prize is known.
 hero.visible=hero.position.y> -2.69&&sink<.995
 if(globalThis.__rooftopDebug){const L=globalThis.__visLog||=[];const last=L.at(-1);if(!last||last.v!==hero.visible)L.push({v:hero.visible,t,c:concealed,y:hero.position.y,ms:Math.round(performance.now())})}
 const gripError=carry(m,hero)
 if(globalThis.__rooftopDebug)globalThis.__gripError=gripError
 hero.updateMatrixWorld(true)
 const fire=act(m)
 const tips=[pos(footL),pos(footR)],planted=1-smooth(2.57,2.76,t)
 tips.forEach((p,i)=>{footShadows[i].position.set(p.x,.023,p.z);footShadows[i].material.opacity=.87*planted})
 belly.position.set(-.615,.023,.25);belly.material.opacity=.65*planted
 line.mat.color.setRGB(.73,.66,.63)
 const hit=pos(smoke);ember.position.copy(hit);ember.intensity=.0012*fire*(1-dive)
 releaseSmoke(hit,m,fire)
 const a=pos(socket)
 if(globalThis.__rooftopDebug)globalThis.__sock={y:a.y,x:a.x,z:a.z,sink,t}
 const feed=m.feed
 const take=smooth(2.21,3.11,t),pull=smooth(14.34,15.76,t)
 const brace=.056*m.settle+.036*m.inspect+.029*sin(idle*2.4)*hung
 const reach=.034*m.spring-.029*m.catchLine
 const hx=.171+.076*take-.084*(smooth(3.04,3.28,t)-smooth(3.34,3.49,t))+.078*pull+.043*tug+.029*m.catchLine-.059*m.left+.018*m.right+reach+.46*brace+.033*feed
 const hy=.714-.232*take-.078*tug+.082*m.catchLine+.165*m.left-.065*m.right*(1-.6*pull)-.054*feed-.275*pull+.005*breath+brace
 const depth=.398*.934/Math.tan(cam.fov*pi/360)*.556
 setHand(left,hx,hy,depth-.051*m.left+.021*feed+.024*m.right+.042*brace,-.058+.205*take-.21*(smooth(3.1,3.28,t)-smooth(3.34,3.49,t))-.225*m.left+.106*m.right-.46*pull+.13*feed+.58*brace,1,.08*tug+.16*m.left-.08*m.right+.071*feed)
 setHand(right,.207+.083*take+.063*m.right-.024*m.left+.031*pull-.021*feed,1.009-.113*take+.107*m.right-.108*m.left+.101*feed+.03*tug-.106*pull-.41*brace,depth*.93-.052*m.right+.021*m.left,-.16+.225*m.left-.222*m.right-.098*feed,-1,-.16*m.right+.077*m.left-.07*feed)
 left.scale.setScalar(1)
 if(tension>0){
  const reach=cam.worldToLocal(top.clone())
  const raised=new T.Quaternion().setFromEuler(new T.Euler(-.17+.06*m.feed,1.02,-1.29-.06*present+.095*m.feed+.09*m.left,'YXZ'))
  left.quaternion.slerp(raised,tension)
  left.position.lerp(reach.sub(v(0,.046,0).applyQuaternion(raised)),tension)
  left.updateMatrixWorld(true)
 }
 cuffLight.position.copy(pos(left)).add(v(.062,.088,.21))
 cuffLight.intensity=.04*tension
 relax(left,.82*m.right+.27*Math.abs(feed))
 relax(right,.91*m.left+.44*Math.abs(feed))
 const entry=pos(left.getObjectByName('Grip_Entry')),exit=pos(left.getObjectByName('Grip_Exit')),second=pos(right.getObjectByName('Grip_Entry'))
 const mid=(o,x,y,z)=>o.localToWorld(v(x,y,z))
 // A suspended line sags across its horizontal span. The two impulses travel up the line.
 const span=Math.hypot(a.x-entry.x,a.z-entry.z)
 const linePts=[a]
 for(let k=1;k<=16;k++){
   const u=k/16,p=a.clone().lerp(entry,u),bend=sin(pi*u)
   const pulse=timing.signals.reduce((n,beat)=>{
     const age=t-beat+.06-.13*u
     return age>0?n+sin(33*age)*exp(-age*6):n
   },0)
   p.y-=bend*(span*.079*(1-take)+.003+.065*jump+.011*(1-m.load)*take-.014*m.catchLine+.008*heave+.006*m.settle-.013*pulse)
   p.x+=bend*(-.018+.008*sin(4*idle+u*3)*take+.043*sway*sin(3*u+1)+.032*jump+.041*pulse);p.z+=bend*(.032-.021*take+.018*pulse)
   p.lerp(a.clone().lerp(entry,u),tension)
   linePts.push(p)
 }
 linePts.push(mid(left,0,.021,0),mid(left,0,0,0),exit,exit.clone().lerp(second,.56).add(v(-.003-.083*tension,-.006-.125*tension,.039*tension)),second,pos(right),pos(right.getObjectByName('Grip_Exit')),mid(right,0,-.32,0))
 line.update(linePts,0)
 glint.position.copy(watch.position).add(v(.09,-.065,.16));glint.intensity=concealed&&t>7?0:.0056*rise*(carried&&carried.own?15:1)*(1+16*flash)
 rim.position.set(-.65+.24*present,.66+.12*present,-.34+.32*present);rim.intensity=1.22-.88*present
 birdKey.position.set(mix(-.32,.2,lift),.82,.56);birdKey.intensity=.235-.19*dive-.123*present
 const overRim=smooth(2.51,2.85,t)-smooth(3.12,3.82,t)+.78*(smooth(13.52,14.43,t)-smooth(14.66,15.64,t))
 fill.intensity=.17-.138*overRim-.108*smooth(14.72,15.59,t);blue.intensity=.078-.049*overRim
 spill.intensity=.018+.148*focus
 sky(idle);composer.render()
 window.info=info={eye:pos(by('CHICKEN_-Head_05')).project(cam).toArray(),hands:entry.toArray(),handsScreen:entry.clone().project(cam).toArray(),knotScreen:a.clone().project(cam).toArray(),feet:tips.map(x=>x.toArray()),knot:a.toArray(),beak:hit.toArray(),stage:t}
 if(freeze)Object.assign(info,{gripError,cable,span:a.distanceTo(entry),suspended:tension===1,loadDirection:entry.y-a.y})
 if(freeze)info.wings=['L-UpperArm_012','L-Forearm_013','L-Hand_014','R-UpperArm_08','R-Forearm_09','R-Hand_010'].flatMap(id=>by('CHICKEN_-'+id).quaternion.toArray())
 rig.restore()
}
// Scene adapter. The host owns the clock and sends a complete, deterministic stroke history.
// The default preview stays independent of it.
const external=!!opts.external||q.has('rhythmHost')
let externalFrame=null
// The won item: loaded as soon as the host names it, shown from just before the reveal, and put back to the sack when a
// new run starts (the scene time is back at the descent).
const SINK_DEPTH=2.4
let sink=0,sinkAt=0
let wanted=null,ready=null,token=0,concealed=false,inset=0,shift=0,shiftAt=0,shifted=false
async function prepare(url,longest){
 const id=++token;wanted=url;ready=null
 if(!url)return
 try{
  const g=await load(url);if(id!==token){disposeModel(g.scene);return}
  let m=g.scene;prep(m);m.traverse(o=>{if(o.isMesh)[].concat(o.material).forEach(x=>{if('envMapIntensity' in x){const c=x.color,lum=c?.2126*c.r+.7152*c.g+.0722*c.b:1;x.envMapIntensity=9*Math.min(1.8,Math.max(1,.1/Math.max(lum,.02)));if(lum<.06&&x.emissive){x.emissive.setRGB(.03,.03,.035);x.emissiveIntensity=1}}})});dim(m);m.updateMatrixWorld(true)
  const flatBox=new T.Box3().setFromObject(m),flatSize=flatBox.getSize(v())
  // Things made to lie on a table (paper, belt, tray) would hang edge-on to the camera: stand them up, face forward,
  // held by the top edge.
  const flat=flatSize.y<.45*Math.max(flatSize.x,flatSize.z)
  if(flat){const w=new T.Group();w.add(m);m.rotation.x=pi/2;m=w;m.updateMatrixWorld(true)}
  const top=new T.Box3().setFromObject(m),size=top.getSize(v())
  const largest=Math.max(size.x,size.y,size.z)||1,mpu=(longest||.17)/largest
  const band=WINDOWS[url.split('/').pop().replace('.glb','')]
  ready={model:m,box:top,k:(longest?longest*SCENE_PER_M:.17*SCENE_PER_M/1.4*1.0)/HOLDER/largest,grip:findGrip(m,top,mpu,band)}
  ready.foot=footing(m,top,ready.grip,ready.k);if(globalThis.__rooftopDebug)(globalThis.__footLog||=[]).push({url,dy:ready.foot.dy,miss:ready.foot.miss})
 if(q.has('t')){const at=+q.get('t');draw(at,at+.38)}
 }catch(error){console.warn('The won item could not be loaded; the sack stays closed.',error);wanted=null;ready=null}
}
function lootStep(t){
 globalThis.__sceneT=t
 if(!sack)return
 if(opening){
  const u=Math.min(1,(performance.now()-opening.start)/520),c=1.70158,e=1+(c+1)*Math.pow(u-1,3)+c*Math.pow(u-1,2)
  opening.item.scale.setScalar(Math.max(.001,opening.k*e));opening.sack.scale.setScalar(Math.max(.001,1-Math.pow(Math.min(1,u*1.6),2)));flash=1-u
  if(u>=1)endOpening()
 }
 if(t<7&&carried.model!==sack){show(sack,sackBox,1,false);wanted=null;ready=null;token++}
 else if(ready&&t>=7&&(concealed||t>=timing.finish-1.3)&&carried.model!==ready.model){show(ready.model,ready.box,ready.k,true,ready.grip,ready.foot);ready=null}
}
const host={
 setLoot(url,meta){return prepare(url,meta&&meta.longest)},
 get lootPending(){return !!wanted&&!ready&&carried.model===sack},
 setFrame(frame){
  if(!frame||!Number.isFinite(frame.sceneTime)||!Number.isFinite(frame.clock)||!Array.isArray(frame.strokes))throw new TypeError('Invalid rooftop frame')
  const rows=frame.strokes.map(s=>{
   if(!Number.isFinite(s.start)||!Number.isFinite(s.distance)||!Number.isFinite(s.length)||s.length<=0||!['L','R'].includes(s.hand))throw new TypeError('Invalid stroke')
   return [s.start,s.distance,s.length,s.hand,s.quality]
  })
  externalFrame={sceneTime:Math.max(0,Math.min(timing.end,frame.sceneTime)),clock:frame.clock,strokes:rows};concealed=frame.conceal===true;inset=Number.isFinite(frame.inset)?Math.max(0,Math.min(.5,frame.inset)):0
 },
 getInfo(){return info},
 timing:{...timing},
}
if(external&&opts.standalone)window.rooftop=host
const cue=document.querySelector('#cue')||{textContent:''},freeze=q.has('t')
let drive=1,t=+(q.get('t')||0),idle=.38,playing=q.has('auto'),press=false,last=performance.now(),raf=0,running=false
function frame(now){
 if(!running)return
 if(external){
  if(externalFrame)draw(externalFrame.sceneTime,externalFrame.clock+.38,1,{time:externalFrame.clock,strokes:externalFrame.strokes})
  raf=requestAnimationFrame(frame);return
 }
 const dt=min((now-last)/1000,.068);last=now
 idle+=dt;px.x+=(px.targetX-px.x)*min(1,dt*5);px.y+=(px.targetY-px.y)*min(1,dt*5)
 if(playing){
  if(press||q.has('auto')||t>=timing.finish)t=min(timing.end,t+dt)
  else if(t<timing.wait)t=min(timing.wait,t+dt)
  if(t>=timing.end&&q.has('auto')){t=0;idle=.38}
 }
 const msg=q.has("auto")?"":t>=timing.end?'Play again':t>=timing.wait&&t<timing.finish&&!press?'Hold to pull':!playing?'Click to deploy':''
 if(cue.textContent!==msg)cue.textContent=msg
 const pulling=t<timing.wait||t>=timing.finish||press||q.has("auto")
 drive+=((pulling?1:0)-drive)*(1-exp(-dt*10))
 draw(t,idle,drive);raf=requestAnimationFrame(frame)
}
const start=()=>{if(t>=timing.end){t=0;playing=true;press=false;return}if(!playing)playing=true;else press=true}
const handlers=[
 [window,'resize',resize],
 [window,'pointermove',e=>{px.targetX=2*e.clientX/innerWidth-1;px.targetY=2*e.clientY/innerHeight-1}],
 [window,'pointerdown',e=>{if(!external&&!e.button)start()}],
 [window,'pointercancel',()=>press=false],[window,'pointerup',()=>press=false],[window,'blur',()=>press=false],
 [window,'keydown',e=>{if(!external&&e.code==='Space'&&!e.repeat)start();if(e.code==='KeyR'&&!external){t=0;drive=1;playing=press=false}}],
 [window,'keyup',e=>{if(e.code==='Space')press=false}],
]
// Listeners exist only while running, so a hidden rooftop never reacts to the page and can never be bound twice.
let bound=false
const bind=()=>{if(bound)return;bound=true;handlers.forEach(([o,e,f])=>o.addEventListener(e,f))}
const unbind=()=>{if(!bound)return;bound=false;handlers.forEach(([o,e,f])=>o.removeEventListener(e,f))}
const run=()=>{if(running)return;running=true;bind();resize();last=performance.now();raf=requestAnimationFrame(frame)}
const halt=()=>{running=false;cancelAnimationFrame(raf);unbind();press=false}
// Cache the closed-wing local pose even when opening a deep link mid-descent.
pose('Pose_Rest',0,1);pose('Lower_Dangle',0,0);pose('Grab_Loot',0,0);mixer.update(0)
hero.position.set(-.543,.019,.206);hero.rotation.set(0,1.985,0,'YXZ');hero.scale.setScalar(1.18)
rig.cachePerch()
draw(t,idle+t)
document.querySelector('#loading')?.remove();window.__done=true
if(external&&opts.standalone){
 cue.textContent='Click or press Space to deploy'
 import('../../src/rooftop/mount.ts').then(({mountRooftopGame})=>{
  mountRooftopGame(window.rooftop)
  window.addEventListener('pointerdown',()=>{cue.textContent=''}, {once:true})
  window.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Enter')cue.textContent=''}, {once:true})
 }).catch(error=>{cue.textContent='Unable to load rhythm';console.error(error)})
}
if(freeze){document.title='done '+JSON.stringify(info);window.rooftopLoot=(url,longest)=>prepare(url,longest);window.seek=(s,clock=s+.38,drive=1)=>draw(s,clock,drive)}else if(opts.autostart!==false)run()
function dispose(){
 halt()
 const seen=new Set()
 const free=m=>{if(!m||seen.has(m))return;seen.add(m);for(const k in m){const x=m[k];if(x&&x.isTexture)x.dispose()};m.dispose()}
 scene.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(free)})
 cam.traverse(o=>{o.geometry?.dispose();[].concat(o.material||[]).forEach(free)})
 for(const k in tx)tx[k].dispose()
 scene.environment?.dispose()
 composer.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove()
 if(window.rooftop===host)delete window.rooftop
}
return {host,canvas:renderer.domElement,start:run,stop:halt,dispose}
}
