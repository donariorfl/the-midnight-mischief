import {contour} from './feather.js'
import {plumage} from './wings.js'
import {face} from './face.js'
import {plumes} from './plume.js'
import * as T from 'three'
import {mesh,group,v,pi,smooth,batch} from './util.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
const material=(color,roughness=.7,metalness=0,more={})=>new T.MeshStandardMaterial({color,roughness,metalness,...more})
function tube(points,r,n=36,closed=false,sides=8){
 return new T.TubeGeometry(new T.CatmullRomCurve3(points,closed),n,r,sides,closed)
}
export function outfit(hen,tx,masked=true){
 const body=hen.getObjectByName('Chicken_Body')
 body.material.roughness=.77;body.material.alphaTest=.54;body.material.side=T.DoubleSide
 body.material.color.setRGB(1.27,1.17,1.04)
 hen.traverse(o=>{if(o.name.startsWith('A_Rope')||o.name.startsWith('A_Cigarette'))o.visible=false
 if(o.isMesh){o.castShadow=o.receiveShadow=true;o.frustumCulled=false
 }})
 function bind(name){
  const bone=hen.getObjectByName('CHICKEN_-'+name),g=group(bone)
  g.applyMatrix4(body.skeleton.boneInverses[body.skeleton.bones.indexOf(bone)])
  return g
 }
 const tailFlex=plumes(bind('Tail_015'),body)
 contour(body)
 const head=bind('Head_05'),bodyRig=bind('Spine_01')
 const brass=material(0xffc075,.34,.81),welt=material(0x2b150d,.68),thread=material(0xcf9262,.8)
 const leather=material(0xd4b3a4,.54,0,{map:tx.hide,normalMap:tx.pores,normalScale:new T.Vector2(.64,.64)})
 const panels=[],edging=[],stitch=[],metal=[]
 function belt(points,width,axis,loop=true){
   const line=new T.CatmullRomCurve3(points.map(p=>v(...p)),loop)
   const length=line.getLength(),n=Math.ceil(length/.003),pos=[],uv=[],index=[],A=[],B=[]
   for(let i=0;i<=n;i++){
     const f=i/n,p=line.getPointAt(f),t=line.getTangentAt(f)
     const w=axis.clone().addScaledVector(t,-axis.dot(t)).normalize()
     const normal=v().crossVectors(w,t).normalize()
     for(let j=0;j<=6;j++){
       const k=j/6-.5
       pos.push(...p.clone().addScaledVector(w,k*width).addScaledVector(normal,.0013*Math.cos(k*pi)).toArray())
       uv.push(k*width/.086,length*f/.086)
       if(i<n&&j<6){let a=i*7+j;index.push(a,a+1,a+7,a+1,a+8,a+7)}
     }
     for(let side of [-1,1]){
       const e=p.clone().addScaledVector(w,side*width*.5)
       ;(side===1?A:B).push(e)
       if(i%2===0&&i<n-1){
         e.addScaledVector(w,-side*.0026).addScaledVector(normal,.00081)
         stitch.push(new T.CylinderGeometry(.00042,.00042,.0037,5).applyQuaternion(new T.Quaternion().setFromUnitVectors(v(0,1,0),t)).translate(...e.toArray()))
       }
     }
   }
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals()
   panels.push(g);for(let arr of [A,B])edging.push(tube(arr,.00135,n,false,6))
 }
 // Close girth around the ribs. The two shoulder straps converge at
 // a breastplate and stay in front of the folded wing roots.
 const band=(pts,width,axis,closed=false)=>belt(pts.map(p=>p.map(n=>n*.001)),width,axis,closed)
 band([[-10,360,19],[-56,346,28],[-88,304,37],[-92,263,42],[-86,220,42],
  [-75,182,40],[-59,147,37],[-35,134,35],[-8,127,35],[18,131,35],[39,148,35],
  [48,190,38],[55,229,38],[56,269,37],[43,312,29],[18,344,22]],.025,v(0,.21,1),true)
 band([[-89,292,40],[-85,283,68],[-75,269,94],[-58,249,112],[-36,236,119],
  [-19,232,115],[0,241,115],[20,255,99],[36,270,83],[48,283,60],[51,296,37]],.021,v(0,1,-.39))
 band([[-19,234,117],[-18,218,107],[-17,193,92],[-15,171,79],[-13,147,69],[-11,131,54],[-10,121,35]],.021,v(1,0,0))
 const plate=group(bodyRig,[-.019,.234,.119])
 plate.rotation.set(-.72,-.08,0)
 mesh(plate,new RoundedBoxGeometry(.037,.035,.008,3,.005),leather)
 mesh(plate,new T.TorusGeometry(.012,.0023,9,36),brass,[0,0,.005])
 mesh(plate,new T.SphereGeometry(.0035,12,8),brass,[0,0,.006])
 belt([[.006,.324,-.09],[-.05,.303,-.103],[-.067,.26,-.114],[-.076,.215,-.117],[-.068,.193,-.113],[-.021,.17,-.1],[.036,.173,-.09],[.079,.19,-.076],[.082,.214,-.071],[.073,.281,-.073],[.051,.311,-.08]],.028,v(0,0,1))
 belt([[.007,.325,-.105],[.003,.331,-.069],[-.006,.347,-.032],[-.01,.361,.028]],.049,v(-1,0,0),false)
 leather.side=T.DoubleSide
 const ring=group(bodyRig,[-.017,.37,.009])
 ring.rotation.set(-.74,-.72,.38)
 mesh(ring,new T.TorusGeometry(.019,.004,12,44),brass)
 mesh(ring,new RoundedBoxGeometry(.025,.027,.009,3,.003),leather,[0,-.021,0])
 mesh(ring,new T.SphereGeometry(.0034,16,10),brass,[0,-.02,.005])
 const socket=group(ring,[-.014,.013,.004]);socket.name='Tow'
 for(let i=0;i<3;i++)mesh(socket,new T.TorusGeometry(.0064,.0035,7,18),material(0xbd9367,.91),[0,(i-1)*.0045,0]).rotation.x=1.3+i*.23
 for(let s of [-1,1]){
   for(let i=0;i<2;i++)metal.push(new T.SphereGeometry(.0029,12,8).translate(-.09+.003*i,.292-i*.008,.042+s*.005+.004*i))
 }
 batch(bodyRig,panels,leather);batch(bodyRig,stitch,thread);batch(bodyRig,edging,welt);batch(bodyRig,metal,brass)
 if(masked){
  // Compress the covered feathers, comb and wattles beneath the knit.
  const p=body.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const crest=smooth(.428,.458,y)*smooth(.092,.143,z)
   const throat=smooth(.135,.152,z)*(1-smooth(.18,.191,z))*(1-smooth(.384,.401,y))*smooth(.321,.35,y)
   if(throat>0)p.setXYZ(i,x+(-.04-x)*.26*throat,y+.024*throat,z-.034*throat)
   const nape=smooth(.371,.407,y)*(1-smooth(.429,.452,y))*(1-smooth(.099,.127,z))
   if(nape>0)p.setXYZ(i,x+(-.04-x)*.24*nape,y-.021*nape,z+.026*nape)
   if(crest>0)p.setXYZ(i,x+(-.042-x)*.36*crest,y+(.444-y)*.37*crest,z+(.153-z)*.26*crest)
  }
  p.needsUpdate=true
  // Retain the original atlas at the mouth, with a darker keratin tip.
  const colors=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){
   const z=p.getZ(i),y=p.getY(i)
   const horn=smooth(.198,.223,z)*smooth(.398,.414,y)*(1-smooth(.42,.43,y))
   // Soft contact on the feathers just under the turned hem.
   const cuff=smooth(.31,.359,y+.63*(z-.11))*(1-smooth(.394,.413,y))*(1-smooth(.14,.17,z))
   const shade=1-.39*cuff
   colors.set([shade*(1-.68*horn),shade*(1-.63*horn),shade*(1-.43*horn)],i*3)
  }
  body.geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  body.material.vertexColors=true
 }
 const fold=plumage(bodyRig,body)
 const fan=(breath,m)=>{fold(breath,m);tailFlex(m)}
 return {socket,body,head,bodyRig,fan,...face(head,tx,masked,body)}
}
