import * as T from 'three'
import {v,c,pi,rand,noise,smooth,batch,mesh,group,vertexColor,soft,canvas} from './util.js'
const {cos,sin}=Math
export function night(scene,cam,tx){
 const sky=mesh(scene,new T.SphereGeometry(95,48,24),new T.ShaderMaterial({
  side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 dir;
   float hash(vec2 p){return fract(sin(dot(p,vec2(41.47,19.43)))*45234.93);}
   float noise(vec2 p){vec2 f=fract(p);p=floor(p);f=f*f*(3.-2.*f);return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.),f.x),f.y);}
   void main(){
     vec3 d=normalize(dir);vec2 p=vec2(atan(d.x,-d.z),d.y);vec2 q=p*vec2(5.,18.);
     float cloud=.53*noise(q)+.27*noise(q*2.5)+.14*noise(q*5.)+.06*noise(q*12.);
     float h=smoothstep(-.4,.08,d.y);
     vec3 col=mix(vec3(.029,.046,.094),vec3(.001,.003,.011),h);
     vec3 m=normalize(vec3(.0245,-.2394,-.9706));float r=distance(m,d);
     col*=.22+cloud*.93;
     col+=vec3(.066,.103,.215)*exp(-r*7.)*(.32+cloud);
     col+=vec3(.32,.44,.68)*exp(-r*40.);
     float disc=1.-smoothstep(.022,.024,length((p-vec2(.0252,-.2394))*vec2(.984,1.04)));
     float seas=noise(p*170.)*.27+noise(p*70.)*.4;
     col=mix(col,vec3(1.53,1.96,2.81)*(1.-seas),disc);
     for(int i=0;i<3;i++){
       float fj=float(i),x=p.x*(5.+fj*1.8)+fj*7.;
       float ridgeline=-.328-fj*.046+.042*sin(2.*x)+.085*(noise(vec2(x,1.))-.5)+.022*noise(vec2(x*9.,.5))+.009*noise(vec2(x*52.,.4));
       col=mix(col,vec3(.012,.021,.045)*(.89-fj*.32),1.-smoothstep(ridgeline-.004,ridgeline+.003,d.y));
     }
     gl_FragColor=vec4(col,1.);
   }`
 }),undefined,false);sky.renderOrder=-5
 const town=group(scene);town.rotation.y=.526;town.position.y=-.91
 const houses=[],tops=[],lights=[],pine=[]
 function box(A,w,h,d,x,y,z,roll=0,shade=1){
   const g=new T.BoxGeometry(w,h,d);g.rotateZ(roll);g.translate(x,y,z)
   A.push(vertexColor(g,()=>c(0xffffff).multiplyScalar(shade)))
 }
 for(let i=0;i<44;i++){
   let row=Math.floor(i/11),z=-4.4-row*2.33+rand()*.68,x=(i%11-5)*1.48+(rand()-.5)*1.35,w=1.05+rand()*.64,d=1.15+rand()*.9
   let y=-(1.13+rand()*.93)-row*.67
   const church=i===39
   if(church){x=3.56;y=-2.89;w=.64;d=.61}
   box(houses,w,3.5,d,x,y-1.75,z,0,.63+rand()*.37)
   if(church){
     const spire=new T.ConeGeometry(.56,1.36,4);spire.rotateY(pi/4);spire.translate(x,y+.66,z)
     tops.push(vertexColor(spire,()=>c(0x737680)))
   }else{
     const ang=.51+rand()*.33,span=w*.55
     for(const k of [-1,1]){
       box(tops,span/cos(ang),.07,d+.17,x+k*span/2,y+span*Math.tan(ang)/2,z,-k*ang,.6+rand()*.4)
     }
     let g=new T.CylinderGeometry(.5,.5,d,3);g.rotateX(pi/2);g.scale(w*1.14,span*Math.tan(ang)/.75,1);g.translate(x,y+span*Math.tan(ang)/3,z);houses.push(vertexColor(g,()=>c(0x949494)))
     box(houses,.18,.66,.2,x+w*.26,y+span*Math.tan(ang)*.46+.22,z-.25)
     box(tops,.21,.07,.24,x+w*.26,y+span*Math.tan(ang)*.46+.57,z-.25)
   }
   if(i%4===1){
      const windowX=x+w*.5+.011
      for(let k=0;k<2;k++)box(lights,.012,.127,.038,windowX,y-.21,z+k*.054,0,.57)
   }
   for(let k=-1;k<=1;k++)if(rand()>.61||church){
    const wx=x+k*w*.275,wy=y-.18-rand()*.05,wz=z+d*.5+.007
    for(const side of [-1,1])box(lights,.044,.142,.012,wx+side*.028,wy,wz,0,.42+rand()*.56)
   }
 }
 for(let i=0;i<90;i++){
   const x=rand()*18-9,z=-4-rand()*10,y=.31*z-.35-rand()*1.05
   for(let k=0;k<4;k++){
     const g=new T.ConeGeometry(.265-.043*k,.72,7);g.translate(x,y+k*.18,z);pine.push(g)
   }
 }
 const mat=(color,map=null)=>new T.MeshStandardMaterial({color,map,roughness:1,vertexColors:true})
 batch(town,houses,mat(0x5d5245,tx.rock),false);batch(town,tops,mat(0x8a95ae,tx.rock),false);batch(town,pine,new T.MeshStandardMaterial({color:0x080f18}),false)
 batch(town,lights,new T.MeshBasicMaterial({color:0xae6930,vertexColors:true}),false)
 scene.fog=new T.FogExp2(0x101a2b,.074)
 const flakes=new T.BufferGeometry(),a=[]
 for(let i=0;i<850;i++)a.push(rand()*10-5,rand()*6-2,rand()*10-7)
 flakes.setAttribute('position',new T.Float32BufferAttribute(a,3))
 const fall=new T.Points(flakes,new T.PointsMaterial({size:.018,map:soft,color:0xc8d8ff,transparent:true,opacity:.58,depthWrite:false}))
 scene.add(fall)
 return t=>{sky.position.copy(cam.position);const p=flakes.attributes.position
 for(let i=0;i<p.count;i++){
  p.setXYZ(i,a[3*i]+sin(.79*t+i)*.16,4-((4-a[3*i+1]+t*(.13+.09*(i%5)))%6),a[3*i+2]+.16*cos(i+t*.42))
 }p.needsUpdate=true}
}
