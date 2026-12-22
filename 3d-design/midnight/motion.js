import * as T from 'three'
import {smooth as S, v} from './util.js'
const {sin,exp}=Math
const windowed=(t,a,b,c,d)=>S(a,b,t)-S(c,d,t)
const kick=(t,k,f=20,d=7)=>t<k?0:sin((t-k)*f)*exp(-(t-k)*d)
// Offset, speed and time in metres and seconds. Adjacent arcs share velocities.
// The feet push off at 2.64. After the ballistic arc the line takes the load.
function path(t,keys){
 if(t<=keys[0][0])return keys[0][1]
 for(let i=1;i<keys.length;i++){
  const [b,y,dy]=keys[i]
  if(t>b)continue
  const [a,x,dx]=keys[i-1],h=b-a,u=(t-a)/h
  return x+(y-x)*u*u*(3-2*u)+h*u*(1-u)*((1-u)*dx-u*dy)
 }
 return keys.at(-1)[1]
}
export const timing={signals:[8.37,8.93],wait:9.52,finish:15.74,end:18.35}
const forward=[[2.03,0,0],[2.38,-.043,0],[2.54,-.015,.42],[2.64,.14,2.16],[2.94,.808,2.07],[3.16,1.08,.22],[3.56,.97,0],[4.1,1,0]]
// Vertical speed changes by 9.81 m/s per second until the line goes tight.
// The short recoil is followed by four lengths of rope paying out.
const height=[[2.48,0,0],[2.64,.029,1.24],[2.766,.1074,0],[3.09,-.405,-3.17],
 [3.205,-.59,0],[3.39,-.502,0],[3.64,-.598,-.32],[4.31,-.97,-.30],
 [4.59,-1.026,-.22],[5.34,-1.41,-.32],[5.63,-1.48,-.21],[6.35,-1.93,-.34],
 [6.61,-2,-.27],[7.48,-2.61,-.495],[7.83,-2.72,0]]
// The strokes overlap. A hand takes up slack before the load moves.
const strokes=[[9.52,.119,.41],[10.12,.108,.37],[10.65,.115,.39],[11.26,.093,.43],
 [11.99,.112,.38],[12.54,.107,.43],[13.19,.087,.41],[13.82,.096,.42],
 [14.47,.089,.39],[15.06,.074,.37]]
export function action(t,idle,drive=1,chart=null){
 let rise=0,heave=0,roll=0,left=0,right=0,load=0,swing=0
 ;(chart ? chart.strokes : strokes).forEach(([start,distance,length,side,quality],i)=>{
  const u=(chart ? chart.time : t)-start,k=(side ? side==='R' : i%2)?-1:1
  const hand=windowed(u,-.08,length,length+.04,length+.52)
  if(k<0)right+=hand
  else left+=hand
  rise+=distance*(.63*S(.048,length+.157,u)+.37*S(-.038,length+.32,u))
  const force=windowed(u,0,.155,length-.03,length+.2)
  load+=force
  heave+=kick(u,.08,12,4.7)*distance*1.38*(quality==='miss'?.6:1)
  const response=quality==='miss'?.72:quality==='late'?.82:quality==='good'?.92:1
  roll+=k*force*response
  swing+=k*kick(u,.17,7.15,2.8)*(quality==='miss'?1.32:quality==='late'?1.16:1)
 })
 // Fast pairs may overlap. Keep combined motion bounded.
 if(chart){
  const bound=(x,n)=>Math.max(-n,Math.min(n,x))
  left=bound(left,1);right=bound(right,1)
  heave=bound(heave,.18);roll=bound(roll,1);swing=bound(swing,1);load=bound(load,1)
 }
 heave*=drive;roll*=drive;swing*=drive;load*=drive
 const launch=path(t,forward),air=S(2.82,3.4,t),altitude=path(t,height)
 const drop=Math.max(0,-altitude/2.72),spring=windowed(t,2.53,2.78,2.82,3.24)
 const catchLine=kick(t,3.09,14.2,4.6)
 const crouch=windowed(t,2.11,2.482,2.49,2.65)
 const turn=windowed(t,.18,.52,1.69,1.97)
 const nod=windowed(t,.91,1.065,1.08,1.31)-.13*windowed(t,.74,.91,.91,1.02)-.12*windowed(t,1.17,1.33,1.33,1.56)
 const tug=kick(t,timing.signals[0],22,7)+kick(t,timing.signals[1],24,6.4)
 const settle=kick(t,15.48,5.56,1.42)
 const sway=.73*kick(t,3.08,6.48,2.24)+.46*swing+.66*settle
 const wait=idle%6.37
 const dart=(windowed(wait,.56,.65,1.04,1.15)-.72*windowed(wait,3.24,3.33,4.04,4.19))*(1-S(.02,.18,t)+S(17.12,18.2,t))
 const blink=Math.max(...[.145,1.048,2.445,3.129,15.52,16.83].map(at=>windowed(t,at,at+.043,at+.069,at+.146)),windowed(wait,2.48,2.54,2.55,2.63)*(1-turn),windowed(wait,5.14,5.19,5.2,5.29)*(1-turn))
 const hang=S(14.5,15.68,t),inspect=windowed(t,15.67,16.08,16.4,16.87)
 const peek=windowed(t,16.66,17.07,17.64,18.27)
 const lean=windowed(t,2.08,2.486,2.55,2.94)
 const fold=windowed(t,2.716,2.962,3.03,3.47)
 const feed=[3.29,4.39,5.42,6.46].reduce((sum,start,i)=>{
  const u=t-start
  return sum+(1-.075*i)*(windowed(u,0,.46,.46,.99)-.45*windowed(u,.54,.91,.91,1.19))
 },0)
 // The first swing is set by take-off velocity. As more line pays out
 // its natural frequency drops. Each release adds a smaller impulse.
 const pend=kick(t,3.095,6.84,1.08)+.34*kick(t,3.92,4.46,1.18)+.22*kick(t,4.85,3.87,1.23)
 const twist=kick(t,3.13,4.94,.74)-.28*kick(t,4.34,4.3,1.1)
 const deflect=.151*pend+.035*swing+.075*settle
 const trail=-.089*kick(t,3.126,5.54,.94)+.024*swing-.033*settle
 return {pend,twist,deflect,trail,t,idle,drive,altitude,spring,catchLine,rise,heave,roll,left,right,load,swing,launch,air,drop,crouch,turn,nod,tug,sway,dart,blink,settle,hang,inspect,peek,lean,fold,feed}
}

export function performanceRig(hero,hen,body,head,fan){
 const q=()=>new T.Quaternion(),bone=n=>hen.getObjectByName('CHICKEN_-'+n)
 const bones=body.skeleton.bones,base=bones.map(b=>[b,q(),v()])
 const chains=['L','R'].map((s,i)=>{
  const names=i?['Clavicle_07','UpperArm_08','Forearm_09','Hand_010','Thigh_016','Calf_017','HorseLink_018','Foot_019']:['Clavicle_011','UpperArm_012','Forearm_013','Hand_014','Thigh_028','Calf_029','HorseLink_030','Foot_031']
  const parts=names.map(n=>bone(s+'-'+n))
  return {parts}
 })
 const orient=(b,x=0,y=0,z=0)=>{
  const parent=b.parent.getWorldQuaternion(q()).invert().multiply(hero.quaternion)
  const delta=q().setFromEuler(new T.Euler(x,y,z,'YXZ'))
  b.quaternion.premultiply(parent.clone().multiply(delta).multiply(parent.invert()))
 }
 const spine=bone('Spine_01'),skull=bone('Head_05'),tail=bone('Tail_015')
 const neck=['Neck_02','Neck1_03','Neck2_04'].map(bone)
 // Sample the perch once before a possible seek into the middle of the animation.
 function cachePerch(){
  for(const chain of chains){
   chain.folded=chain.parts.slice(0,4).map(b=>b.quaternion.clone())
   chain.planted=chain.parts[7].getWorldPosition(v())
  }
 }
 function pose(m){
  for(const [b,r,p] of base){r.copy(b.quaternion);p.copy(b.position)}
  const {t,idle,air,crouch,turn,nod,sway,dart,heave,roll}=m
  const land=1-air,breathe=sin(idle*2.86+.24*sin(idle*3.9))
  const shoulder=windowed(t,.31,.69,1.8,2.12)
  const recoil=.48*kick(t,2.64,16,4.9)+.98*m.catchLine+heave+.48*m.settle
  const {inspect,peek,hang,lean,fold}=m
  const balance=.16*lean-.12*m.spring+.195*fold-.085*hang+.093*inspect
  const drift=hang*(.046*sin(2.33*idle)+.018*sin(3.88*idle))
  orient(spine,.011*breathe+balance-.085*shoulder+.042*nod-.09*recoil,-.107*shoulder+.062*inspect-.093*peek+drift,.022*breathe+.044*roll)
  orient(tail,-.095*shoulder-.228*crouch+.30*m.spring-.18*fold-.21*inspect+.21*recoil+.043*sin(3.15*idle+.72),.082*sin(idle*3.1)+.144*sway,.11*roll)
  const reach=windowed(t,1.83,2.12,2.48,2.75)
  const crane=windowed(t,.244,.61,1.71,2.03)
  const neckPitch=.873*land-.405*crane+.116*nod+.11*reach-.185*lean+.125*m.spring-.22*fold+.25*inspect-.175*peek+.063*hang+.26*m.pend+.21*m.twist+.057*air*sin(idle*2.15)+.056*dart+.092*recoil+.016*breathe
  for(let i=0;i<3;i++){
   const anticipate=windowed(t,.29-.046*i,.62-.05*i,1.77-.036*i,2.1-.05*i)
   orient(neck[i],neckPitch*[.49,.37,.14][i],-.224*anticipate-.035*dart-.104*peek+.062*inspect+drift,.022*anticipate-.036*hang)
  }
  // Stabilise gaze independently of the spine. The neck catches up after each saccade.
  const eyeTurn=windowed(t,.114,.407,1.637,1.882)
  const check=windowed(t,13.42,13.94,14.38,14.96)
  const glance=windowed(t,16.58,16.84,17.68,18.17)
  const tilt=windowed(t,17.02,17.29,17.55,17.98)
  const pitch=.483*land-.638*eyeTurn+.52*nod+.067*reach-.15*m.spring+.24*fold
    +.213*windowed(t,3.06,3.4,4.05,4.82)+.112*dart+.065*crouch+.148*recoil+.026*breathe+.165*m.pend-.28*m.twist+.34*check+.095*air
    +.52*inspect-.082*glance+.057*hang*sin(idle*2.57)
  const yaw=-.153-.526*eyeTurn-.11*kick(t,.371,20,11)+.167*dart-.17*check-.293*glance-.16*hang+.035*sin(idle*4.76)+.14*inspect+.088*sway-.52*m.twist
  const bank=-.36*land+.138*eyeTurn+.106*windowed(t,1.16,1.34,1.48,1.76)-.18*air-.09*dart+.20*tilt+.08*inspect+.079*sway
  const target=hero.quaternion.clone().multiply(q().setFromEuler(new T.Euler(pitch,yaw,bank,'YXZ')))
  skull.quaternion.copy(skull.parent.getWorldQuaternion(q()).invert().multiply(target).multiply(head.quaternion.clone().invert()))
  // The source hanging poses open both wings. Hold the folded perch pose relative
  // to the spine for the entire trip, including the watch reveal.
  fan(breathe,m)
  chains.forEach((chain,side)=>{
   const {parts}=chain
   for(let j=0;j<4;j++)parts[j].quaternion.copy(chain.folded[j])
   const sign=side?-1:1
   const [,,,,thigh,shin,hock,foot]=parts
   const plant=foot.getWorldPosition(v())
   // The near foot rolls off last. The toes trail, then tuck under the body.
   const u=t-side*.039
   const kickOff=windowed(u,2.535,2.71,2.75,3.04)
   const tuck=windowed(u,2.76,2.97,3.075,3.48)
   const paddle=kick(t,3.17+.23*side,9.32,1.23)+.53*kick(t,4.07+.215*side,8.7,1.72)
   const pedal=1.42*paddle+kick(u,3.09,12,3.75)+.26*air*sin(3.46*idle+side*2.25)
   const reachOut=side?-.16*inspect:.26*hang+.22*inspect-.23*peek
   const flex=.66*kickOff-.46*tuck+.119*sway+.27*pedal+reachOut
   orient(thigh,-.38*crouch+flex,.03*sign*air,.054*sign*fold)
   orient(shin,.74*crouch-.68*flex+.34*tuck-.41*pedal)
   orient(hock,-.36*crouch+.39*flex-.29*tuck+.51*pedal)
   orient(foot,.71*kickOff-.36*tuck+.1*sign*sway+.28*pedal-.19*inspect)
   if(u<2.65){
    const lock=1-S(2.55,2.65,u)
    plant.lerp(chain.planted,lock)
    foot.position.copy(foot.parent.worldToLocal(plant))
   }
  })
 }
 return {pose,cachePerch,restore(){for(const [b,r,p] of base){b.quaternion.copy(r);b.position.copy(p)}}}
}
