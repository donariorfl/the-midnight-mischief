import * as T from 'three'
import {v,mesh,tau,smooth,clamp,rand} from './util.js'
import {cord} from '../grip/cord.js'
// Parallel-transport a plied profile down the line. Fixed buffers and arc length UVs keep the braid stable.
export function makeLine(scene,grip){
 const N=284,S=15,M=(N+1)*(S+1),pos=new Float32Array(3*M),norm=new Float32Array(3*M),uv=new Float32Array(2*M),tint=new Float32Array(3*M),idx=[]
 const curve=new T.CatmullRomCurve3([v(),v(0,.1,0),v(0,.3,0)])
 const source=cord(curve,new T.MeshStandardMaterial(),grip)
 const mat=source.material;source.geometry.dispose()
 const g=new T.BufferGeometry(),table=[]
 for(let j=0;j<=S;j++){
  const u=j/S,lobe=Math.pow(.5+.5*Math.cos(u*tau*3),.45)
  table.push([Math.cos(tau*u),Math.sin(tau*u),.00578+.00116*lobe,.39+.59*lobe])
 }
 for(let i=0;i<=N;i++)for(let j=0;j<=S;j++){
  let k=i*(S+1)+j
  if(i<N&&j<S)idx.push(k,k+1,k+S+1,k+1,k+S+2,k+S+1)
  tint.fill(table[j][3],3*k,3*k+3)
 }
 for(let [key,data,n] of [['position',pos,3],['normal',norm,3],['color',tint,3],['uv',uv,2]])g.setAttribute(key,new T.BufferAttribute(data,n).setUsage(T.DynamicDrawUsage))
 g.setIndex(idx)
 const rope=mesh(scene,g,mat,undefined,false);rope.frustumCulled=false
 const points=Array.from({length:N+1},()=>v()),axis=v(),a=v(),b=v()
 function update(nodes,feed){
   curve.points=nodes;curve.updateArcLengths()
   const len=curve.getLength()
   for(let i=0;i<=N;i++)curve.getPointAt(i/N,points[i])
   a.set(0,0,1)
   for(let i=0;i<=N;i++){
     axis.subVectors(points[Math.min(N,i+1)],points[Math.max(0,i-1)]).normalize()
     if(Math.abs(axis.dot(a))>.999)a.set(1,0,0)
     a.addScaledVector(axis,-a.dot(axis)).normalize();b.crossVectors(axis,a)
     const s=len*i/N+feed,angle=tau*s/.061,co=Math.cos(angle),si=Math.sin(angle),p=points[i]
     for(let j=0;j<=S;j++){
       const k=i*(S+1)+j,[x,y,r]=table[j],u=co*x-si*y,w=si*x+co*y
       const shade=.19*Math.sin(3*j/S*tau),nu=u-w*shade,nw=w+u*shade
       for(let m=0;m<3;m++){
         const h=m===0?'x':m===1?'y':'z'
         pos[3*k+m]=p[h]+r*(a[h]*u+b[h]*w);norm[3*k+m]=a[h]*nu+b[h]*nw
       }
       uv[k*2]=j/S;uv[k*2+1]=s/.048
     }
   }
   for(const n of ['position','normal','uv'])g.attributes[n].needsUpdate=true
 }
 return {update,mat}
}
