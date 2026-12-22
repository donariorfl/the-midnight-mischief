import {vaneMaterial} from './feather.js'
import * as T from 'three'
import {v,c,rand,pi,batch,vertexColor,smooth} from './util.js'
// Curved feather vanes, carried by the tail bone. Vary curvature and pigment across the fan.
export function plumes(tail,body){
 // Remove only the jutting rectangular down cards on the underside.
 const p=body.geometry.attributes.position,uv=body.geometry.attributes.uv,idx=body.geometry.index.array,keep=[]
 // The source atlas includes isolated four-vertex cards with square
 // ends at the thighs. Only discard two-triangle islands under the torso.
 const neighbours=new Map()
 for(let i=0;i<idx.length;i+=3){
   const ids=[idx[i],idx[i+1],idx[i+2]]
   for(const id of ids){
    if(!neighbours.has(id))neighbours.set(id,new Set())
    for(const other of ids)neighbours.get(id).add(other)
   }
 }
 for(let i=0;i<idx.length;i+=3){
   const ids=[idx[i],idx[i+1],idx[i+2]]
   if(ids.some(id=>p.getY(id)<.176&&p.getZ(id)<-.012)){
    const island=new Set(ids.flatMap(id=>[...neighbours.get(id)]))
    if(island.size===4&&[...island].every(id=>neighbours.get(id).size<=4))continue
   }
   let j=idx[i],u=uv.getX(j),v=uv.getY(j)
   if(p.getZ(j)<-.018 && p.getY(j)<.265 && ((u<.1&&(v>.86||v>.4&&v<.56))||(u>.43&&u<.515&&v>.51&&v<.69)))continue
   keep.push(j,idx[i+1],idx[i+2])
 }
 body.geometry.setIndex(keep)
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
  if(z<-.19&&y>.21){
    const k=smooth(-.19,-.314,z)
    p.setXYZ(i,x*(1-.22*k),y-.04*k,z+.045*k)
  }
 }
 p.needsUpdate=true
 const feathers=[]
 // Long central rectrices, shorter laterals and soft saddle feathers.
 for(let j=0;j<32;j++){
   const row=j<11?0:j<22?1:2,s=(j%11)/5-1,r=rand(),ph=rand()
   const length=[.14,.119,.086][row]*(.86+.235*r)*(1-.18*s*s)
   const spread=.091+.019*ph
   const g=new T.PlaneGeometry(1,1,7,15)
   const tone=c([0x895734,0xab7041,0xc68b4a][row]).multiplyScalar(.61+.87*ph)
   vertexColor(g,(a,i)=>{
     const f=a.y+.5,b=a.x*2,w=(.025-.002*row)*(.88+.18*ph)*(1-.34*f*f)
     const x=.011+.048*s+s*spread*f*.39+b*w+.018*f+.011*(r-.5)*f
     const y=.245-.011*row+length*f*(1-.29*s*s)+.04*Math.sin(2.76*f)+.009*f*s+.019*ph-.004*b*b-.016*s*s
     const z=-.151-length*(.91*f+.18*f*f)-.014*ph-.011*row+.004*b*b+.019*s*s*f
     g.attributes.position.setXYZ(i,x,y,z)
     g.attributes.uv.setXY(i,(j%3+.5+b*.49)/4,f)
     return tone.clone().lerp(c(0xd6a465),.27*f*f).multiplyScalar((.64+.54*f)*(1-.27*b*b+.072*b+.025*Math.sin(32*f+5*Math.abs(b))))
   });g.computeVertexNormals();feathers.push(g)
 }
 const fan=batch(tail,feathers,vaneMaterial())
 // Flex grows towards each tip. Roots stay planted on the tail bone.
 const g=fan.geometry,uvs=g.attributes.uv,offset=[]
 for(let i=0;i<uvs.count;i++){
  const u=uvs.getY(i),j=Math.floor(i/(8*16))
  const bend=u*u*(.74+.26*Math.sin(j*2.77))
  offset.push(.005*bend*Math.sin(j*1.74),-.022*bend,-.009*bend)
 }
 g.morphTargetsRelative=true
 g.morphAttributes.position=[new T.Float32BufferAttribute(offset,3)]
 fan.updateMorphTargets()
 return m=>{
  fan.morphTargetInfluences[0]=.1*Math.sin(2.59*m.idle+.55)+.67*m.spring-.91*m.catchLine+.24*m.pend+.57*m.heave-.23*m.settle
 }
}
