import {neck} from './neck.js'
import * as T from 'three'
import {v,c,mesh,group,tau,batch,noise,smooth as S,canvas} from './util.js'
const {sin,cos,sqrt,pow,max,min}=Math
const mat=(color,roughness=.8,opts={})=>new T.MeshStandardMaterial({color,roughness,...opts})
function patch(parent,n,m,sample,material,exclude){
 const g=new T.PlaneGeometry(1,1,n,m),p=g.attributes.position,uv=g.attributes.uv
 const colors=[]
 for(let i=0;i<p.count;i++){
  const u=i%(n+1)/n,w=Math.floor(i/(n+1))/m
  const [pt,tint,tex]=sample(u,w)
  p.setXYZ(i,...pt.toArray())
  if(tex)uv.setXY(i,...tex)
  if(tint)colors.push(...tint.toArray())
 }
 if(exclude){
  const idx=g.index.array,tris=[]
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i],b=idx[i+1],d=idx[i+2]
   if(!exclude((p.getY(a)+p.getY(b)+p.getY(d))/3,(p.getZ(a)+p.getZ(b)+p.getZ(d))/3))tris.push(a,b,d)
  }g.setIndex(tris)
 }
 if(colors.length){g.setAttribute('color',new T.Float32BufferAttribute(colors,3));material.vertexColors=true}
 material.side=T.DoubleSide;g.computeVertexNormals()
 return mesh(parent,g,material)
}
const line=(pts,r,closed=true)=>new T.TubeGeometry(new T.CatmullRomCurve3(pts,closed),pts.length*2,r,8,closed)
const loop=(f,n=80)=>Array.from({length:n},(_,i)=>f(tau*i/n))
function globe(parent,at,r,m){
 return mesh(parent,new T.SphereGeometry(1,36,24).scale(...r),m,at)
}
function irisMap(){
 return canvas(256,ctx=>{
  const g=ctx.createRadialGradient(128,128,0,128,128,128)
  for(const [u,h] of [[0,'#080407'],[.48,'#0d0605'],[.505,'#f3bf69'],[.62,'#9f4a1b'],[.83,'#c47d3c'],[.92,'#682c12'],[1,'#180b07']])g.addColorStop(u,h)
  ctx.fillStyle=g;ctx.fillRect(0,0,256,256)
  for(let i=0;i<250;i++){
   const a=i*2.4
   ctx.strokeStyle=i%3?'#3b18095c':'#ffda834c'
   ctx.beginPath();ctx.moveTo(128+(74+10*sin(7*i))*cos(a),128+(74+10*sin(7*i))*sin(a))
   ctx.lineTo(128+117*cos(a+.021),128+117*sin(a+.021));ctx.stroke()
  }
 })
}
// The cowl is lofted from the throat up over the comb. Millimetres in bind space.
// The last few sections lean to one side like a stretched wool sock.
const loft=[
 [371,142,31,43,0],[377,142,34,44,0],[384,142,35,45,0],
 [391,140,34,45,0],[400,143,33,46,0],[410,146,32,49,-.6],
 [423,148,31,49,-.8],[434,152,31,55,-1],[447,151,29,50,-1.5],
 [458,149,25,43,-1],[468,150,22,39,-2.6],[479,150,17.8,32,-5.1],
 [486,149,13,26,-6.3],[491,146,7,18,-8],[493,144,0,0,-9]]
function section(y){
 let i=0
 while(i<loft.length-2&&loft[i+1][0]<y)i++
 const b=loft[i],d=loft[i+1],a=loft[max(0,i-1)],e=loft[min(i+2,loft.length-1)]
 const f=(y-b[0])/(d[0]-b[0])
 const at=j=>b[j]+.5*f*(d[j]-a[j]+f*(2*a[j]-5*b[j]+4*d[j]-e[j]+f*(3*(b[j]-d[j])+e[j]-a[j])))
 return [at(1),at(2),at(3),at(4)]
}
const opening=(y,z)=>((z-159)/13.2)**2+((y-423+.143*(z-159))/10.75)**2
// Upper and lower edges of the wide face cutout meet on the cheeks.
function gap(y){
 const f=(y-412.8)/25.7
 return 1.013*pow(max(0,1-f*f),.47)*(1-.154*f+.024*sin(f*5))
}
function cloth(y,a){
 const [mid,w,d,offset]=section(y)
 const t=cos(a),s=sin(a),back=1-S(391,423,y),cap=S(452,489,y)
 const h=y-10*S(441,493,y)+4.6*(1-S(383,400,y))*S(.51,1,t)+back*(1.72*sin(3*a+.8)+6*t+2.1*t*t)+cap*(1.84*sin(.23*(mid+d*t)+.3)+1.2*cos(4*a)*(1-S(485,493,y)))
 const edge=y+1.4*sin(3*a)+2*cos(a+.8)
 const fold=1.67*Math.exp(-(((edge-378)/3.9)**2))-1.65*Math.exp(-(((edge-384)/2.65)**2))
 const pleat=.85*sin(a*7+.041*y)+.64*sin(a*11-.05*y)+1.6*cos(a*4+.064*y)
 const k=(fold+pleat*(.19+.81*S(430,466,y))+.54*noise(s*3,y*.088,t*4))*(1-S(483,493,y))
 return v(offset+(w+k)*s*(1-.21*(1-S(382,406,y))*S(-.42,.66,t)),h,mid+(d+k)*t-13.5*(1-S(386,405,y))*S(.3,1,t)-5.4*S(424,438,y)*(1-S(438,449,y))*S(.32,1,t))
}
// Short tapered nap breaks up the perfectly smooth silhouette in rim light.
const base=a=>382.4+47*(1-S(-1,.45,cos(a)))
function wool(h){
 const pos=[],colors=[]
 let seed=593
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<11500;i++){
  const y=375+116*random(),a=random()*tau,dist=min(a,tau-a)
  const p=cloth(y,a)
  if(y<base(a)||dist<gap(y)+.008||opening(p.y,p.z)<1.1)continue
  const along=cloth(y+.13,a).sub(p).normalize(),across=cloth(y,a+.003).sub(p).normalize()
  const normal=across.clone().cross(along).normalize()
  const flake=random(),length=.35+1.59*flake**4
  const tip=p.clone().addScaledVector(along,.6-random()*1.6).addScaledVector(normal,length).addScaledVector(across,random()-.5)
  const root=p.clone().addScaledVector(normal,-.12)
  pos.push(...root.clone().addScaledVector(across,-.098).toArray(),...root.clone().addScaledVector(across,.098).toArray(),...tip.toArray())
  const shade=.22+.57*random()
  for(const k of [.55,.55,1.1])colors.push(shade*k*.51,shade*k*.59,shade*k)
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.computeVertexNormals()
 mesh(h,geo,mat(0x526186,.96,{side:T.DoubleSide,vertexColors:true}),undefined,false)
}

function hood(h,tx,body){
 const fabric=new T.MeshPhysicalMaterial({color:0x222d42,roughness:.94,normalMap:tx.knit,
  normalScale:new T.Vector2(.71,.71),sheen:.48,sheenColor:0x788fb1,sheenRoughness:.78})
 const rim=mat(0x283348,.96,{normalMap:tx.knit,normalScale:new T.Vector2(.54,.54)})
 
 const skin=mat(0x923f3c,.78,{normalMap:tx.pores,normalScale:new T.Vector2(.76,.76)})
 const glass=mat(0xffffff,.23,{map:irisMap(),envMapIntensity:.85})
 const glint=new T.MeshBasicMaterial({color:0xeddebf})
 const eyes=[]
 const cap=patch(h,208,164,(u,f)=>{
  const station=382.4+110.6*f,edge=gap(station),a=edge+(tau-2*edge)*u
  const y=station+(base(a)-382.4)*(1-S(382.4,466,station)),p=cloth(y,a)
  const warp=a+.013*sin(5*a+f*7)+.024*sin(2*a-f*4)
  const yarn=.88+.083*cos(warp*96)+.26*noise(p.x*.62,p.y*.8,p.z*.63)
  const ao=.67+.33*S(.87,1.48,opening(p.y,p.z))
  return [p,c(0xffffff).multiplyScalar(yarn*ao),[warp/tau*4.2,f*1.54]]
 },fabric,(y,z)=>opening(y,z)<1)
 const fit=neck(h,body,fabric,a=>cloth(base(a),a),cap.geometry.attributes.normal)
 wool(h)
 const lip=loop(a=>{
  const y=412.8+25.7*sin(a)
  return cloth(y,(cos(a)<0?-1:1)*gap(y))
 },148)
 mesh(h,line(lip,1.14),rim)
 for(const side of [-1,1]){
  const surf=(y,z,depth)=>{
   const [mid,,r]=section(y)
   const a=side*Math.acos(Math.max(-1,min(1,(z-mid)/r)))
   const p=cloth(y,a)
   return v(p.x+side*depth,y,z)
  }
  const oval=(a,k,d)=>{
   const z=159+13.2*k*cos(a)
   return surf(423+10.75*k*sin(a)-.143*(z-159),z,d)
  }
  patch(h,92,22,(u,f)=>{
   const p=oval(u*tau,.001+f*1.09,-1.36+.56*cos(16*f+sin(16*u)))
   return [p,c(0xffe1d5).multiplyScalar((.9+.37*noise(p.y*.58,p.z*.46,3)+.145*sin(22*f+3*sin(10*u)))*(1-.64*f**4)),[u*2,f*.56]]
  },skin)
  mesh(h,line(loop(a=>oval(a,1.025,-.68+.24*sin(a*7))),1.14),rim)
  // Slightly asymmetric fleshy brow follows the socket instead of a hard circular welt.
  mesh(h,line(Array.from({length:42},(_,i)=>oval(.13+2.83*i/41,.795,-.23+.36*sin(i*.27))),1.36,false),mat(0x943f3b,.78))
  const eye=group(h,surf(422.3,159,-1.28).toArray());eye.rotation.y=side*1.39;eye.rotation.x=-.05
  const orbit=group(eye)
  globe(orbit,[0,0,-.4],[8.55,8.38,3.28],mat(0x35100c,.29))
  patch(orbit,48,14,(u,f)=>{
   const x=cos(tau*u)*f,y=sin(tau*u)*f
   return [v(x*7.53,y*7.53,4.01-2.75*f*f),null,[.5+x*.5,.5+y*.5]]
  },glass)
  globe(orbit,[-1.62,2.56,3.67],[.88,.88,.49],glint)
  globe(orbit,[1.54,2.4,3.72],[.34,.34,.26],glint)
  // Upper and lower lids slide over the convex cornea, retaining the shape of the pupil.
  const lids=[1,-1].map(s=>{
   const shell=patch(eye,32,7,()=>[v()],mat(0x893633,.75))
   const g=shell.geometry,p=g.attributes.position
   shell.frustumCulled=false
   return blink=>{
    for(let i=0;i<p.count;i++){
     const u=i%33/16-1,w=Math.floor(i/33)/7
     const arc=sqrt(max(0,1-u*u))
     const y=s*arc*(10*w+(1-w)*((s>0?6.25:7.41)*(1-blink)-.9*blink))
     p.setXYZ(i,9.38*u,y,4.7-3.98*u*u-.048*y*y+.28*(1-w))
    }p.needsUpdate=true;g.computeVertexNormals()
   }
  })
  eyes.push((blink,dart)=>{orbit.position.x=.74*dart-side*.85;for(const lid of lids)lid(blink)})
 }

 return m=>{fit();for(const eye of eyes)eye(m.blink,m.dart+.52*m.turn)}
}
function cigarette(h){
 const stick=group(h,[-15,416.6,190.1])
 const burn=mat(0x531c0c,.91,{emissive:0xff4207,emissiveIntensity:2.8})
 const paper=mat(0xeee5d5,.88)
 function wrap(from,to,r,material,rough=0){
  patch(stick,48,18,(u,f)=>{
   const a=u*tau,z=from+f*(to-from),n=noise(cos(a)*4,sin(a)*4,z*1.7)
   const width=r+rough*(n+.31*sin(7*a+z))+.034*sin(a*13+z)
   return [v(width*cos(a),width*sin(a),z+rough*sin(4*a+f)),c(0xffffff).multiplyScalar(.87+n*(rough+.13))]
  },material)
 }
 wrap(0,16,3.08,mat(0xb47946),.044)
 wrap(15.6,18.4,3.13,mat(0xf9e5ba))
 wrap(18.4,19,3.12,mat(0x997346))
 wrap(19,43,3.09,paper)
 wrap(42.6,45,3.12,mat(0x624739),.19)
 wrap(44.4,47.8,2.97,burn,.34)
 wrap(47.5,51,2.94,mat(0x918379),.49)
 globe(stick,[0,0,50.2],[2.87,2.86,1.37],mat(0x453b35))
 const coals=[]
 for(let i=0;i<23;i++){
  const a=i*2.41,r=2.72+.28*sin(i)
  coals.push(new T.SphereGeometry(.35+.23*cos(i*7),6,5).translate(r*cos(a),r*sin(a),48+2.7*sin(13*i)))
 }
 batch(stick,coals,burn,false)
 return {tip:group(stick,[0,0,48]),animate(m,flex){
  stick.rotation.set( .361+flex,-1.65+.034*m.sway,0,'YXZ')
  burn.emissiveIntensity=1.42+.18*sin(m.idle*12)+2.22*(S(.42,.84,m.t)-S(.84,1.47,m.t))+.4*m.load
  return burn.emissiveIntensity
 }}
}
export function face(head,tx,masked,body){
 const h=group(head,[-.04,0,0]);h.scale.setScalar(.001)
 const blink=masked?hood(h,tx,body):null
 const cig=cigarette(h)
 return {smoke:cig.tip,act(m){
  const flex=.032*sin(m.idle*3.1)-.112*m.nod+.071*m.heave+.08*m.sway+.057*(S(1.04,1.18,m.t)-S(1.18,1.36,m.t))
  blink?.(m,flex)
  return cig.animate(m,flex)
 }}
}
