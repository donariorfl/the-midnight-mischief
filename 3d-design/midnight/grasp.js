import * as T from 'three'
import {v,smooth} from './util.js'

const Q=()=>new T.Quaternion()
const at=b=>b.getWorldPosition(v())
const turn=(x,y,z)=>Q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const rotation=b=>b.getWorldQuaternion(Q())
function pose(b,world,k){
 const local=rotation(b.parent).invert().multiply(world)
 b.quaternion.slerp(local,k)
 b.updateWorldMatrix(false,false)
}
function aim(b,child,to,k){
 const base=at(b)
 const delta=Q().setFromUnitVectors(at(child).sub(base).normalize(),to.clone().sub(base).normalize())
 pose(b,delta.multiply(rotation(b)),k)
}
// Project a rear-facing pole perpendicular to the leg so the hock stays
// behind the foot as the bird turns. Keep both segments at their rest lengths.
function place(shin,hock,foot,target,k,pole){
 const a=at(shin),b=at(hock),c=at(foot)
 const l=a.distanceTo(b),r=b.distanceTo(c)
 const n=target.clone().sub(a),d=T.MathUtils.clamp(n.length(),Math.abs(l-r)+.0001,l+r-.0001)
 n.normalize()
 const x=(l*l+d*d-r*r)/(2*d)
 const plane=pole.addScaledVector(n,-pole.dot(n)).normalize()
 const joint=a.addScaledVector(n,x).addScaledVector(plane,Math.sqrt(Math.max(0,l*l-x*x)))
 aim(shin,hock,joint,k)
 aim(hock,foot,target,k)
}
// `hold` is read every frame: for the watch it stays empty (the case rim is the hold); for a won item the scene sets
// `custom` and where the two feet go (`spread` apart, `lift` above the centre, in the case's frame), how far the feet
// turn (`radial`) and how far the toes close (`curl`, 1 = around a thin rim).
export function grasp(body,watch,hold={}){
 const {bones,boneInverses}=body.skeleton
 const rest=boneInverses.map(matrix=>Q().setFromRotationMatrix(new T.Matrix4().extractRotation(matrix.clone().invert())))
 const scale=1.23
 watch.scale.setScalar(scale)
 const {sin}=Math
 return (m,hero)=>{
  const k=smooth(7.86,8.62,m.t)
  watch.visible=k>.98&&hero.visible
  if(!k)return
  const {idle,sway,swing,inspect,heave,roll,hang}=m
  // The two calves carry one rigid case. Its rim is the shared target of
  // both ankles. Each claw wraps over the edge in the local dial frame.
  const pivot=at(bones[3]).lerp(at(bones[15]),.5)
  const facing=.59+.33*(1-hang)+.09*sin(2.1*idle)+.18*sway
  const q=turn(-.21+.11*sway-.09*inspect+.033*sin(3.6*idle),facing,.09*roll+.14*swing-.06*inspect+.04*sin(3.85*idle))
  const center=pivot.add(v(.033+.02*sway,-.254+.014*heave+.013*inspect,.066+.01*sin(3*idle)))
  const point=(x,y,z)=>v(x,y,z).multiplyScalar(scale).applyQuaternion(q).add(center)
  watch.quaternion.copy(q)
  watch.position.copy(point(0,.145,0))
  let residual=0
  for(const [j,side] of [[5,1],[17,-1]]){
   const palm=bones[j],radial=-side*(hold.custom?hold.radial:.51)
   const grip=q.clone().multiply(turn(0,0,radial))
   const ankle=(hold.custom?v(hold.x0+side*hold.spread,hold.lift+(hold.dy?hold.dy[side===1?0:1]:0),hold.z).multiplyScalar(scale).applyQuaternion(q):v(0,.080,-.008).multiplyScalar(scale).applyQuaternion(grip)).add(center)
   const pole=v(side*.16,-.15,-1).applyQuaternion(hero.quaternion)
   place(bones[j-2],bones[j-1],palm,ankle,k,pole)
   residual=Math.max(residual,at(palm).distanceTo(ankle))
   const align=side===1?-.02:.34
   pose(palm,grip.clone().multiply(turn(0,align,0)).multiply(rest[j]),k)
   for(let toe=0;toe<4;toe++){
    const root=j+1+2*toe,tip=root+1,back=toe===0
    const dir=toe===1?1:toe===3?-1:0
    const close=smooth(8.03+.025*toe,8.57+.025*toe,m.t)
    const squeeze=.045*roll*side+.027*sin(idle*4.8+toe)
    const a=grip.clone().multiply(turn(0,align,0))
    const curl=(back?-1.04:toe===2?1.28:1.03)*(hold.custom?hold.curl:1)
    const q1=a.clone().multiply(turn(curl+squeeze,0,-side*dir*.12))
    pose(bones[root],q1.multiply(rest[root]),close)
    const q2=a.clone().multiply(turn((back?-1.95:1.99)*(hold.custom?hold.curl:1)+squeeze,0,-side*dir*.25))
    pose(bones[tip],q2.multiply(rest[tip]),close)
   }
  }
  return residual
 }
}
