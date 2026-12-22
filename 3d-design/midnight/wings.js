import {vaneMaterial} from './feather.js'
import * as T from 'three'
import {v,c,mesh,pi,vertexColor,noise,smooth} from './util.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Folded primary feathers and four layers of coverts follow the chest.
export function plumage(parent,body){
 // Tuck the source wing tips behind the longer flight feathers.
 const p=body.geometry.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=Math.sign(x)
  if(Math.abs(x)>.126&&y>.13){
   const w=Math.min(1,(Math.abs(x)-.126)/.085)
   p.setXYZ(i,x-(x-.13*s)*.82*w,y+(.275-y)*.67*w,z-((z+.057)-.015*s)*.62*w)
  }
 }
 // Exclude the old alpha quads protruding through the folded coverts.
 const skin=body.geometry.attributes.skinIndex,indices=body.geometry.index.array,keep=[]
 for(let i=0;i<indices.length;i+=3){
  const tri=[indices[i],indices[i+1],indices[i+2]]
  if(tri.every(id=>[29,30,38,39].includes(skin.getX(id))))continue
  keep.push(...tri)
 }
 body.geometry.setIndex(keep)
 p.needsUpdate=true
 const material=vaneMaterial(),flex=[]
 for(const side of [-1,1]){
  // A shared curved surface for the fold and coverts, in spine bind space.
  // u follows the folded wing to the tail, q runs from shoulder to belly.
  // Sink the leading edge into the breast, curling both margins inwards.
  const near=side<0
  function flank(u,q,depth=0){
   const front=1-smooth(.02,.38,u)
   const sweep=smooth(.53,1.18,u)
   const h=q*2-1
   const z=.034-.226*u-.013*h*h*(1-sweep)+(near?-.006:.008)
   const y=.265-.051*u-.055*h*(1-.7*sweep)+.006*Math.sin(u*pi)
   const radius=.098-(near?.024:.048)*front-(near?.05:.024)*sweep
   const crown=.014*Math.max(0,-h)+.012*h*h+.008*h*h*front
   const x=radius-crown+depth-.008*Math.sin(u*pi)-.012*smooth(.49,.80,u)*smooth(.50,.06,q)-.009*smooth(.17,-.08,q)
   return v(side*x,y,z)
  }
  // A continuous base under the overlapping feather edges closes the
  // space between the upper arm and the ribs, including in the haul pose.
  const shell=new T.PlaneGeometry(1,1,32,22)
  vertexColor(shell,(a,i)=>{
    const u=(a.x+.5)*.82,q=a.y+.5
    const edge=Math.min(u,.82-u,q,1-q)
    const depth=-.005-.034*(1-smooth(0,.125,edge))
    const pt=flank(u,q,depth)
    shell.attributes.position.setXYZ(i,pt.x,pt.y,pt.z)
    shell.attributes.uv.setXY(i,.206+q*.085,.31-.18*u)
    return c(0xf9dbb5).multiplyScalar(.63+.17*noise(u*12,q*10,side))
  })
  shell.computeVertexNormals()
  const mantle=mesh(parent,shell,new T.MeshStandardMaterial({map:body.material.map,side:T.DoubleSide,roughness:.85,vertexColors:true}))
  mantle.name='Folded shoulder '+side
  const vanes=[]
  const rows=[
   // count, root, length, width in metres, lift and pigment
   [12,.23,.89,.017,.001,0x865632],
   [15,.16,.68,.015,.004,0xaf7441],
   [18,.078,.49,.013,.007,0xc9945c],
   [21,.024,.34,.011,.009,0xcf9557],
   [26,-.02,.25,.009,.010,0xd5a466]
  ]
  for(const [layer,[count,start,length,width,height,hue]] of rows.entries()){
   for(let j=0;j<count;j++){
    const phase=13.62*j+layer*7.4+side+j*j*1.22
    const r=.5+.5*Math.sin(phase),s=.5+.5*Math.sin(j*7.43+layer*1.96)
    const q=(j+.36+.28*r)/count
    const root=start+.042*(r-.5)
    const reach=length*(.98+.125*(s-.5)-.27*(2*q-1)**2)
    const tone=c(hue).multiplyScalar(.84+.32*r)
    const g=new T.PlaneGeometry(1,1,5,12)
    vertexColor(g,(a,i)=>{
     const f=a.y+.5,b=a.x*2
     const u=root+f*reach
     const across=q+.081*(1-q)*f+.042*(s-.5)*f
     const w=b*width*(.84+.16*Math.sin(pi*f))
     const t=across+w/.106
     const rise=height+.0026*Math.sin(pi*f)+.0018*(r-.5)-.0015*b*b
     const pt=flank(u-.98*w,t,rise-.011*(1-smooth(0,.34,f)))
     g.attributes.position.setXYZ(i,pt.x,pt.y,pt.z)
     g.attributes.uv.setXY(i,((j+layer)%3+.5+b*.493)/4,f)
     const mottling=noise(j*7+f*6,b*1.5+f*2,layer*3.1)
     return tone.clone().lerp(c(0xf3c78a),.13*f**4).multiplyScalar((.76+.34*f)*(1-.13*b*b+.06*b+.35*mottling))
    })
    g.computeVertexNormals();vanes.push(g)
   }
  }
  // Short scapulars start under the dorsal coat and fall down across
  // the top seam. Stagger the ends to avoid a hard line at the shoulder.
  for(let j=0;j<134;j++){
   const r=.5+.5*Math.sin(j*4.764+side*3.17+j*j*.47)
   const length=.5+.5*Math.cos(j*17.715+side)
   const root=.018+.46*((j*53)%137)/137
   const row=(j%7)/6
   const tone=c(j%4?0xc58d51:0xd99f5f).multiplyScalar(.85+.28*r)
   const g=new T.PlaneGeometry(1,1,4,7)
   vertexColor(g,(a,i)=>{
    const f=a.y+.5,b=a.x*2
    const u=root+(.125+.126*length)*f-.012*b
    const q=-.135+.4*row+(.143+.11*r)*f+.052*b+.066*(length-.5)
    const depth=-.019+.030*smooth(0,.58,f)-.0013*b*b-.003*row
    const p=flank(u,q,depth+.002*r)
    g.attributes.position.setXYZ(i,p.x,p.y,p.z)
    g.attributes.uv.setXY(i,(3.5+b*.493)/4,f)
    return tone.clone().multiplyScalar((.79+.34*f)*(1-.1*b*b+.23*noise(j,f*4,b)))
   })
   g.computeVertexNormals();vanes.push(g)
  }
  const g=mergeGeometries(vanes)
  vanes.forEach(x=>x.dispose())
  // Keys move the free tips only. The shoulder remains seated in the torso.
  const p=g.attributes.position,delta=[]
  for(let i=0;i<p.count;i++){
   const f=smooth(-.035,-.19,p.getZ(i))**1.4
   delta.push(side*.004*f,.011*f,.002*f)
  }
  g.morphTargetsRelative=true
  g.morphAttributes.position=[new T.Float32BufferAttribute(delta,3)]
  const fan=mesh(parent,g,material)
  fan.name='Folded wing '+side
  fan.frustumCulled=false
  flex.push(fan)
 }
 return (breathe,m)=>{
  const lag=.8*m.catchLine+.37*m.pend+.45*m.heave+.22*m.settle
  for(const [i,fan] of flex.entries()){
   fan.morphTargetInfluences[0]=lag+.12*breathe+.045*Math.sin(3.1*m.idle+i*.41)
  }
 }
}
