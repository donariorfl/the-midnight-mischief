import * as T from 'three'
import { ImprovedNoise } from 'three/addons/math/ImprovedNoise.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
export const v=(...a)=>new T.Vector3(...a),c=x=>new T.Color(x),pi=Math.PI,tau=pi*2, mix=(a,b,t)=>a+(b-a)*t,clamp=x=>Math.max(0,Math.min(1,x)),smooth=(a,b,x)=>{let t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
let seed=241226
export const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296)
const perlin=new ImprovedNoise()
export const noise=(x,y,z)=>perlin.noise(x+72.25,y+42.86,z+19.12)
export const mesh=(parent,geo,mat,at=[0,0,0],shadow=true)=>{const m=new T.Mesh(geo,mat);m.position.set(...at);m.castShadow=shadow;m.receiveShadow=true;parent.add(m);return m}
export function group(parent,at=[0,0,0]){const g=new T.Group();g.position.set(...at);parent.add(g);return g}
export function batch(parent,geos,mat,shadow=true){
  const g=mergeGeometries(geos);geos.forEach(x=>x.dispose());return mesh(parent,g,mat,undefined,shadow)
}
export function vertexColor(g,fn){
 const a=g.attributes.position,cs=new Float32Array(a.count*3)
 for(let i=0;i<a.count;i++)fn(v().fromBufferAttribute(a,i),i).toArray(cs,i*3)
 g.setAttribute('color',new T.BufferAttribute(cs,3));return g
}
export function canvas(size,draw){const el=document.createElement('canvas');el.width=el.height=size;draw(el.getContext('2d'),size);const t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;return t}
export const soft=canvas(128,(ctx,n)=>{const g=ctx.createRadialGradient(64,64,0,64,64,64);for(const [k,a] of [[0,1],[.22,.69],[.6,.18],[1,0]])g.addColorStop(k,'rgba(255,255,255,'+a+')');ctx.fillStyle=g;ctx.fillRect(0,0,n,n)})
export function shadow(parent,x,y,z,w,h,alpha){const s=mesh(parent,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:0x05030a,transparent:true,map:soft,depthWrite:false,opacity:alpha}),[x,y,z],false);s.rotation.x=-pi/2;return s}
export async function tex(src,color=false){const t=await new T.TextureLoader().loadAsync(src);if(color)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t}
