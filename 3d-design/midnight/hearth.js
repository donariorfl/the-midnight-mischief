import * as T from 'three'
import {v,c,pi,rand,noise,mix,smooth,clamp,batch,mesh,vertexColor} from './util.js'
const {sin,cos,abs,min,max,pow}=Math
export function hearth(scene,tx){
 const bricks=[],ice=[],grout=[]
 const rock=new T.MeshStandardMaterial({map:tx.rock,normalMap:tx.relief,normalScale:new T.Vector2(1.05,1.05),roughness:.79,vertexColors:true})
 const snow=new T.MeshStandardMaterial({normalMap:tx.snow,normalScale:new T.Vector2(.69,.69),roughness:.86,vertexColors:true})
 const dark=new T.MeshStandardMaterial({color:0x201a1b,roughness:.97,map:tx.rock})
 // Individual hand-sized bricks with softened corners, chipped silhouettes and soot below the rim.
 function block(x,y,z,L,H,D,spin,row){
   const near=row<3,n=near?8:3,phase=rand()*16
   const g=new T.BoxGeometry(L,H,D,n,near?5:2,n)
   const {position:p,uv,normal}=g.attributes
   const r=min(.013+rand()*.008,H*.24),lim=v(L,H,D).multiplyScalar(.5).subScalar(r)
   const base=c((row===0?['#bc6245','#a95641','#99513b','#c27250']:['#a9604b','#b27c5a','#81594e','#986447'])[Math.floor(rand()*4)])
   base.lerp(c(0x968778),.39);base.multiplyScalar(row===0?2.39:2.48)
   const cs=[]
   for(let i=0;i<p.count;i++){
     const q=v().fromBufferAttribute(p,i),b=q.clone().clamp(lim.clone().negate(),lim),d=q.clone().sub(b).normalize()
     const n=noise(q.x*23,q.y*32+phase,q.z*23),t=noise(q.x*54+phase,q.y*67,q.z*66)
     const damage=.0047*n+.0034*t+.0015*noise(q.x*111,q.z*111,q.y*111)-.008*max(0,t-.18)
     q.copy(b).addScaledVector(d,r+damage);p.setXYZ(i,...q.toArray())
     const sx=abs(normal.getX(i))>.72?D:L,sy=abs(normal.getY(i))>.72?D:H
     normal.setXYZ(i,...d.toArray());uv.setXY(i,phase+uv.getX(i)*sx*3.7,phase+uv.getY(i)*sy*3.7)
     const edge=smooth(0,.016,H*.5-abs(q.y))*.35+.65
     const f=max(.002,pow(clamp(1+(q.y+y)*1.04),3.25))
     const col=base.clone().multiplyScalar(f*(.94+.3*n+.21*t)*edge)
     if(row===0&&q.y>H*.5-.015)col.lerp(c(0xb6bfd8),.13*clamp(.6+n+t))
     cs.push(...col.toArray())
   }
   g.setAttribute('color',new T.Float32BufferAttribute(cs,3))
   g.rotateY(spin);g.translate(x,y,z);bricks.push(g)
 }
 for(let side=0;side<4;side++){
   const a=side*pi/2,dx=cos(a),dz=-sin(a),off=(x,z)=>[x*dx-z*dz,x*dz+z*dx]
   for(let j=0;j<9;j++){
     const cap=j===0,H=cap?.111:.089,width=cap?.192:.175
     let start=-.5-(j%2?width:0),end=.5+(j%2?0:width)
     let count=cap?5:5+(j%2)
     for(let i=0;i<count;i++){
       const next=i===count-1?end:mix(start,end,1/(count-i))+(rand()-.5)*.056
       const [x,z]=off((start+next)/2,-.5-width/2+(rand()-.5)*.006)
       block(x,-H/2-(cap?0:.112+.09*(j-1))+(rand()-.5)*.004,z,next-start-.003,H-.003,width+(rand()-.5)*.009,a+(rand()-.5)*.025,j)
       start=next
     }
   }
   const [gx,gz]=off(0,-.6)
   grout.push(new T.BoxGeometry(1.36,3.6,.157).rotateY(a).translate(gx,-1.82,gz))
   // Snow drifts on each rim. Thinner on the inside, torn and melted patches along the edge.
   const nx=134,ny=28,g=new T.PlaneGeometry(1,1,nx,ny),p=g.attributes.position
   const color=[]
   for(let i=0;i<p.count;i++){
     const u=p.getX(i),t=p.getY(i)+.5
     const X=u*1.36,ph=5.6*side
     let z=-.695+.183*t+.014*noise(15*X,ph,5)+.011*noise(41*X,ph,8)
     const [xw,zw]=off(X,z)
     const n=noise(xw*7,zw*7,3),m=noise(xw*28,zw*31,1),fine=noise(xw*87,zw*80,3)
     const depth=.008+n*.03+m*.014+fine*.009+.008*sin(X*7+ph)
     const border=smooth(0,.095,t)*smooth(1,.71,t)*smooth(.68,.64,abs(X))
     const heel=smooth(.24,.02,Math.hypot(xw+.62,zw-.24))
     const h=mix(-.027,(.006+depth)*(1-heel*.48),border)-.009*pow(t,3)
     p.setXYZ(i,xw,h,zw);g.attributes.uv.setXY(i,xw*2.25,zw*2.25)
     color.push(...c(0xc0cbe4).multiplyScalar((.61+n*.14+m*.19+fine*.32)*(.55+.45*border)*(1-heel*.32)).toArray())
   }
   g.setAttribute('color',new T.Float32BufferAttribute(color,3))
   const ix=g.index.array;for(let i=0;i<ix.length;i+=3){let a=ix[i];ix[i]=ix[i+1];ix[i+1]=a}
   g.computeVertexNormals();ice.push(g)
 }
 // Clumps caught on the exposed stone, with granular edges.
 for(let k=0;k<430;k++){
   const side=k%4,a=side*pi*.5,x=rand()*1.32-.66,z=-.506-rand()*.166
   const X=x*cos(a)+z*sin(a),Z=-x*sin(a)+z*cos(a)
   const r=(.003+.012*rand()**2)
   let g=new T.SphereGeometry(1,6,4);g.scale(r,.52*r,.73*r);g.rotateY(rand()*pi);g.translate(X,.003+rand()*.004,Z)
   vertexColor(g,p=>c(0xb4bfd3).multiplyScalar(.32+smooth(-.004,.012,p.y)*.49));ice.push(g)
 }
 batch(scene,bricks,rock);batch(scene,grout,dark);batch(scene,ice,snow)
 mesh(scene,new T.BoxGeometry(1.16,.03,1.16),new T.MeshBasicMaterial({color:0x010103}),[0,-3,0],false)
 // Ridge falls away quickly so the valley remains visible from the chimney.
 const roof=new T.PlaneGeometry(6,5,140,114);roof.rotateX(-pi/2)
 vertexColor(roof,(p,i)=>{
   let x=p.x,z=p.z,n=noise(4*x,4*z,1),f=noise(10*x,10*z,2),edge=max(abs(x),abs(z))
   const y=-.145-max(0,abs(z-.36)-.08)*.61-.06*abs(x)+.036*n+.018*f
   roof.attributes.position.setY(i,edge<.61?-3.65:y);roof.attributes.uv.setXY(i,x*1.2,z*1.2)
   return c(0x8593b5).multiplyScalar(.86+.26*n+.11*f)
 });roof.computeVertexNormals();mesh(scene,roof,snow)
 return roof
}
