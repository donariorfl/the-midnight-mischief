import * as T from 'three'
import {v,soft,smooth} from './util.js'

// Each puff retains the world position at emission, even when the head pivots.
export function trail(scene){
 const particles=Array.from({length:32},()=>{
  const puff=new T.Sprite(new T.SpriteMaterial({map:soft,transparent:true,depthWrite:false,color:0xc2c8d6}))
  scene.add(puff)
  return puff
 })
 const samples=[]
 let last=-1
 return (tip,{t,idle,air,drop,rise},heat)=>{
  if(t<last||!samples.length||idle-samples.at(-1).time>.14||idle<samples.at(-1).time)samples.length=0
  last=t
  if(samples.at(-1)?.time!==idle)samples.push({p:tip.clone(),time:idle,strength:(1-.65*air)*(1-drop+rise)*(.72+heat*.16)})
  while(samples.length>2&&samples[1].time<idle-1.54)samples.shift()
  let k=samples.length-1
  const phase=(idle*particles.length/1.47)%1
  for(let i=0;i<particles.length;i++){
   const f=(i+phase)/particles.length,age=1.47*f,birth=idle-age
   while(k>0&&samples[k].time>birth)k--
   const p=particles[i],a=samples[k],b=samples[k+1]||a
   p.position.copy(a.p).lerp(b.p,Math.max(0,(birth-a.time)/(b.time-a.time||1)))
   p.position.add(v(f*(.046+.029*Math.sin(8*f-idle*2.66))+.009*f*Math.sin(17*f+idle*2),
     .164*f+.024*f*f,.024*f*Math.cos(6*f-idle*2.34)))
   p.scale.setScalar(.007+.055*f+.025*f*f)
   p.material.opacity=.097*(1-f)**1.45*a.strength
   p.visible=p.material.opacity>.001
  }
 }
}

// A small finger release during the handoff lets the other glove take the weight.
// Shared morph geometry keeps the seams and leather panels moving together.
export function grips(left,right){
 for(const hand of [left,right])hand.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry
  if(!g.morphAttributes.position){
   const p=g.attributes.position,relax=new Float32Array(p.count*3)
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const fingers=smooth(-.016,.02,x)*smooth(-.051,-.029,y)
    const thumb=smooth(.002,.022,z)*smooth(-.024,.02,y)
    relax[3*i]=fingers*(.005+.004*smooth(.019,-.03,y))-.003*thumb
    relax[3*i+1]=fingers*.08*y+.005*thumb
    relax[3*i+2]=.005*thumb-.004*fingers
   }
   g.morphTargetsRelative=true
   g.morphAttributes.position=[new T.BufferAttribute(relax,3)]
  }
  o.updateMorphTargets()
 })
 return (hand,amount)=>hand.traverse(o=>{if(o.isMesh)o.morphTargetInfluences[0]=amount})
}
