import * as T from 'three'
import {v,c,clamp,smooth,canvas} from './util.js'

// Directional feather atlas. Each quarter has a different shaft curve,
// split vanes and loose barbs. Base at v=0, tip at v=1.
let atlas
export function featherMap(){
 if(atlas)return atlas
 let seed=4087
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 atlas=canvas(1024,(ctx,N)=>{
  for(let k=0;k<4;k++){
   const shaft=t=>128+Math.sin(t*3.1)*(k-1.5)*8
   ctx.save();ctx.translate(k*256,0)
   ctx.lineCap='round'
   for(const side of [-1,1]){
    const gaps=Array.from({length:9},()=>[random()*.86+.09,random()*.009+.002,.1+.56*random()])
    for(let i=0;i<710;i++){
     const t=i/710
     const a=shaft(t),y=990-972*t
     const taper=Math.pow(Math.sin(t*Math.PI),k===3?.78:.48)
     let width=taper*(105+side*(k-1.5)*6)*(1+.025*Math.sin(55*t+k)+.022*Math.sin(139*t)+.05*random())
     const fluff=(1-smooth(.05,.39,t))*(k===3?1:.55)
     const fall=width*(1.21+.47*fluff+.27*Math.sin(t*3.4)+.09*random())
     let notches=0
     for(const [start,size,power] of gaps)notches+=power*Math.exp(-(((t-start)/size)**2))
     const f=(1-notches)*(.93+.105*random()-.37*random()**4*(fluff+.39))
     const x=a+width*side*f,endY=y-Math.min(fall*f,(y-10)*.85)-fluff*34*random()
     const value=Math.floor(168+random()*71+6*Math.sin(t*103+k)+8*side+4*Math.sin(t*43+k))
     ctx.beginPath();ctx.moveTo(a-side*2,y)
     ctx.quadraticCurveTo(a+(x-a)*(.76+.11*random()),y+(endY-y)*(.39+.14*random()),x,endY)
     const grad=ctx.createLinearGradient(a,y,x,endY)
     for(const [q,m] of [[0,1.08],[.15,.88],[.78,1],[1,1.10]]){
      const col=Math.round(m*value)
      grad.addColorStop(q,'rgb('+col+','+col+','+col+')')
     }
     ctx.strokeStyle=grad
     ctx.lineWidth=(1.55+1.66*random())*(1-.39*fluff)
     ctx.stroke()
    }
   }
   for(let i=0;i<260;i++){
    const t=i/260
    ctx.beginPath();ctx.moveTo(shaft(t),990-972*t);ctx.lineTo(shaft(t+.004),990-972*(t+.004))
    ctx.strokeStyle='rgba(255,245,219,.68)';ctx.lineWidth=.62+3.5*(1-t)**1.7;ctx.stroke()
   }
   ctx.restore()
  }
 })
 atlas.anisotropy=4
 return atlas
}

export function vaneMaterial(){
 return new T.MeshPhysicalMaterial({map:featherMap(),alphaTest:.32,alphaToCoverage:true,
  roughness:.81,side:T.DoubleSide,vertexColors:true,sheen:.13,sheenColor:0xb9a999,sheenRoughness:.73})
}

// Grow small feather patches on the skinned surface, sharing the barycentric
// blend of the root triangle so the neck can turn without sliding the coat.
export function contour(body){
 const geom=body.geometry,idx=geom.index.array
 const {position,normal,skinIndex,skinWeight,uv}=geom.attributes
 const image=body.material.map.image,ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
 ctx.canvas.width=ctx.canvas.height=512
 ctx.drawImage(image,0,0,512,512)
 const pix=ctx.getImageData(0,0,512,512).data
 let seed=233
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 const points=[],ns=[],colors=[],coords=[],joints=[],weights=[],tri=[]
 const P=i=>v().fromBufferAttribute(position,i)
 const neckBones=[31,32,33],coatBones=[1,3,15,26,...neckBones,40]
 for(let i=0;i<idx.length;i+=3){
  const ids=[idx[i],idx[i+1],idx[i+2]]
  if(!ids.every(j=>coatBones.includes(skinIndex.getX(j))))continue
  const [a,b,d]=ids.map(P)
  const area=b.clone().sub(a).cross(d.clone().sub(a)).length()*.5
  const count=Math.floor(area*26000+rnd())
  for(let k=0;k<count;k++){
   const u=Math.sqrt(rnd()),w=rnd(),blend=[1-u,u*(1-w),u*w]
   const point=v(),n=v(),st=new T.Vector2(),boneWeights=new Map()
   ids.forEach((id,j)=>{
    point.addScaledVector(P(id),blend[j])
    n.addScaledVector(v().fromBufferAttribute(normal,id),blend[j])
    st.addScaledVector(new T.Vector2().fromBufferAttribute(uv,id),blend[j])
    for(let l=0;l<4;l++){
     const bone=skinIndex.getComponent(id,l)
     boneWeights.set(bone,(boneWeights.get(bone)||0)+skinWeight.getComponent(id,l)*blend[j])
    }
   })
   const {x,y,z}=point
   if(y<.109||y>.363||z<-.19||(z<-.156&&y<.198)||Math.abs(x)>.128||z>.15)continue
   const pixel=(Math.floor(clamp(st.y)*511)*512+Math.floor(clamp(st.x)*511))*4
   if(pix[pixel+3]<171)continue
   const neck=smooth(.011,.085,z),chest=smooth(.18,.29,y)*neck
   const shade=c(0xffffff).setRGB(pix[pixel]/255,pix[pixel+1]/255,pix[pixel+2]/255,T.SRGBColorSpace)
   shade.multiplyScalar(1.25+.36*rnd()).multiply(c(0xfff2d8))
   const sorted=[...boneWeights].sort((a,b)=>b[1]-a[1]).slice(0,4)
   const sum=sorted.reduce((a,b)=>a+b[1],0)
   n.normalize()
   const along=v((rnd()-.5)*.29,-.63-.38*chest,-.9+.54*neck+(rnd()-.5)*.18)
   along.addScaledVector(n,-along.dot(n)).normalize()
   const across=n.clone().cross(along).normalize()
   const length=(.008+.011*rnd())*(1+.19*neck),half=(.0011+.0017*rnd())*(1-.36*chest)
   const lift=.0014+.0019*rnd()+.002*(1-smooth(.125,.173,y)),curl=(rnd()-.5)*.003
   const ix=points.length/3
   for(let row=0;row<=2;row++){
    const f=row/2
    for(let b=-1;b<=1;b++){
     const off=point.clone().addScaledVector(along,length*f)
      .addScaledVector(across,b*half+curl*f*f)
      .addScaledVector(n,-.0016+lift*f+.001*Math.sin(f*Math.PI)-.00065*b*b)
     points.push(...off.toArray())
     ns.push(...n.clone().addScaledVector(across,b*.26).addScaledVector(along,-.11*f).normalize().toArray())
     colors.push(...shade.clone().multiplyScalar(.74+.37*f).toArray())
     coords.push((3.5+b*.49)/4,f)
     for(let l=0;l<4;l++){
      joints.push(sorted[l]?.[0]||0);weights.push((sorted[l]?.[1]||0)/sum)
     }
     if(row<2&&b<1){
      const j=ix+row*3+b+1
      tri.push(j,j+3,j+1,j+3,j+4,j+1)
     }
    }
   }
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,data,size] of [['position',points,3],['normal',ns,3],['color',colors,3],['uv',coords,2],['skinWeight',weights,4]])g.setAttribute(name,new T.Float32BufferAttribute(data,size))
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4))
 g.setIndex(tri)
 const down=new T.SkinnedMesh(g,vaneMaterial())
 down.name='Contour plumage'
 body.add(down)
 down.bind(body.skeleton,body.bindMatrix)
 down.frustumCulled=false;down.receiveShadow=true
}
