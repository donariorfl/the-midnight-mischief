import * as T from 'three'
import {mesh,canvas,pi,tau} from './util.js'
export function dial(watch){
 const face=canvas(768,(x,n)=>{
  x.translate(n/2,n/2)
  const g=x.createRadialGradient(0,0,0,0,0,384);g.addColorStop(0,'#e8d8af');g.addColorStop(.85,'#cfaf76');g.addColorStop(1,'#665039')
  x.fillStyle=g;x.fillRect(-384,-384,768,768);x.strokeStyle='#392313';x.fillStyle='#392313';x.textAlign='center';x.textBaseline='middle'
  for(let r of [369,357,321,215,205,32]){x.lineWidth=3;x.beginPath();x.arc(0,0,r,0,tau);x.stroke()}
  for(let i=0;i<60;i++){x.fillRect(-2,-355,i%5?4:8,i%5?19:32);if(!(i%5)){x.font='bold 60px Georgia';x.fillText(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][i/5]||'',0,-269)}x.rotate(tau/60)}
  x.font='bold 32px Georgia';x.fillText('✦',0,-115)
  x.font='22px Georgia';x.fillText('M M   •   2 6',0,110)
  for(const [a,w,h] of [[-.68,23,160],[.9,15,246]]){x.save();x.rotate(a);x.beginPath();x.moveTo(0,-h);x.lineTo(-w,-h*.4);x.lineTo(0,38);x.lineTo(w,-h*.4);x.closePath();x.fill();x.restore()}
 })
 const gold=new T.MeshStandardMaterial({color:0xe4a44b,metalness:.77,roughness:.31})
 // The case itself sits in both feet.
 watch.getObjectByName('Loot_Chain').visible=false
 mesh(watch,new T.CircleGeometry(.0558,80),new T.MeshStandardMaterial({map:face,roughness:.47}),[0,-.145,.0119])
 mesh(watch,new T.TorusGeometry(.0557,.0028,12,72),gold,[0,-.145,.0128])
 mesh(watch,new T.SphereGeometry(.0038,12,8),gold,[0,-.145,.013])
}
