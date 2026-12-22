import * as T from 'three'
import {mesh,v,tau,smooth,noise} from './util.js'

// Fit the turned hem to a loop of landmarks on Chicken_Body, from under the
// throat around the nape. These vertices move with the original skin weights.
// The fabric between that loop and the jaw stretches as the head turns.
const landmarks=[1783,1782,1786,1789,1787,1791,1792,207,454,2233,2106,2232,2105,2102]

const {cos,sin,exp}=Math
const gauss=x=>exp(-x*x)
export function neck(h,body,material,cut,capNormals){
 const N=208,M=42
 const g=new T.PlaneGeometry(1,1,N,M),{position:p,uv}=g.attributes
 const tint=new Float32Array(p.count*3)
 const guides=landmarks.map(()=>v())
 const transform=new T.Matrix4(),center=v(),lateral=v(),fore=v()
 const columns=[]
 for(let i=0;i<=N;i++){
  const a=i/N*tau
  const top=cut(a),profile=[]
  for(let k=0;k<=M;k++){
   const t=k/M,f=t+.034*sin(3*a+1.2)*sin(Math.PI*t)+.019*sin(6*a+.9)*sin(2.8*t)
   const r=2.6*gauss((f-.65)/.089)-1.25*gauss((f-.74)/.043)+3.4*gauss((f-.84)/.069)
   const fold=r*.43+.53*sin(7*a+3*f)*sin(t*Math.PI)
   const shade=(.88+.17*noise(cos(a)*14,sin(a)*14,t*14))*(1-.38*gauss((f-.742)/.05))*(1-.63*smooth(.88,1,t))
   const id=i+k*(N+1)
   tint.fill(shade,id*3,id*3+3)
   uv.setXY(id,(a+.013*sin(5*a)+.024*sin(2*a))/tau*4.2,-t*.95)
   const wave=sin(t*Math.PI)
   const flare=2.8*wave*(1-t)
   const rib=3.4*wave*t+fold+1.4*t-6*smooth(.9,1,t)
   profile.push({id,t,flare,rib})
  }
  columns.push({a,top,profile})
 }
 g.setAttribute('color',new T.BufferAttribute(tint,3))
 p.setUsage(T.DynamicDrawUsage)
 const knit=material.clone()
 knit.normalScale.set(.46,.46)
 const sleeve=mesh(h,g,knit)
 sleeve.frustumCulled=false
 const point=v(),anchor=v(),radial=v(),out=v()
 return ()=>{
  transform.copy(h.matrixWorld).invert().multiply(body.matrixWorld)
  center.set(0,0,0)
  for(let j=0;j<guides.length;j++){
   body.getVertexPosition(landmarks[j],guides[j]).applyMatrix4(transform)
   center.add(guides[j])
  }
  center.multiplyScalar(1/guides.length)
  // Fit an ellipse to the moving skin. The first harmonic keeps the tilt
  // of the neck while filtering isolated feather tips out of the seam.
  fore.set(0,0,0);lateral.set(0,0,0)
  for(let j=0;j<guides.length;j++){
   const angle=j*tau/guides.length
   fore.addScaledVector(guides[j],cos(angle)*2/guides.length)
   lateral.addScaledVector(guides[j],sin(angle)*2/guides.length)
  }
  for(const {a,top,profile} of columns){
   const front=smooth(-.43,1,cos(a))
   anchor.copy(center).addScaledVector(fore,cos(a)).addScaledVector(lateral,sin(a))
   anchor.lerp(top,.34+.095*front)
   const c=cos(a)
   anchor.x=.32*anchor.x+.68*(1.4+27*sin(a))
   anchor.y=.38*anchor.y+.62*(373+3*c+21*smooth(.04,1,-c))
   anchor.z=.32*anchor.z+.68*(111+24*c)
   anchor.y+=1.4*front
   radial.subVectors(anchor,center).normalize()
   out.set(sin(a),-.83*cos(a),cos(a)).normalize()
   for(const {id,t,flare,rib} of profile){
    point.lerpVectors(top,anchor,t)
    point.addScaledVector(out,flare)
    point.z-=1.4*front*t*(1-t)*4
    point.x*=1-.093*front*t
    point.y+=front*(1.1+2*sin(a))*t*t
    point.addScaledVector(radial,rib)
    p.setXYZ(id,point.x,point.y,point.z)
   }
  }
  p.needsUpdate=true;g.computeVertexNormals()
  // The lower patch runs downwards, so its winding reverses at the join.
  const normal=g.attributes.normal
  for(let i=0;i<=N;i++){
   const join=out.fromBufferAttribute(capNormals,i).negate()
   for(let k=0;k<4;k++){
    const id=i+k*(N+1)
    point.fromBufferAttribute(normal,id).lerp(join,1-smooth(0,4,k)).normalize()
    normal.setXYZ(id,point.x,point.y,point.z)
   }
  }
 }
}
