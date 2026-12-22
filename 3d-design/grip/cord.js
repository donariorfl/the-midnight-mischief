// One tube, with a three-strand profile. Shared material from the artist's harness.
import * as THREE from "three"
export function cord(curve, material, grip) {
  const length=curve.getLength(), pitch=.061, turns=length/pitch
  const n=Math.ceil(turns*16), sides=24, frames=curve.computeFrenetFrames(n,false)
  const pos=[],uv=[],indices=[],tint=[]
  for (let i=0;i<=n;i++) {
    const t=i/n,c=curve.getPointAt(t),v=frames.normals[i],w=frames.binormals[i]
    for(let j=0;j<=sides;j++){
      const u=j/sides, a=Math.PI*2*(u+t*turns)
      const lobe=Math.pow(.5+.5*Math.cos(u*6*Math.PI),.45)
      const r=.00581+.00109*lobe
      const p=c.clone().addScaledVector(v,Math.cos(a)*r).addScaledVector(w,Math.sin(a)*r)
      pos.push(...p.toArray())
      const tone=(.4+.6*lobe)*(.95+.045*Math.sin(9*u+2*t))
      tint.push(tone,tone,tone);uv.push(u, t*length/.048)
      if(i<n&&j<sides) {const k=i*(sides+1)+j; indices.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1)}
    }
  }
  const g=new THREE.BufferGeometry()
  for (const [k,data,size] of [['position',pos,3],['uv',uv,2],['color',tint,3]]) g.setAttribute(k,new THREE.Float32BufferAttribute(data,size))
  g.setIndex(indices);g.computeVertexNormals()
  const normal=g.attributes.normal
  for(let i=0;i<=n;i++){
    const a=i*(sides+1), b=a+sides
    const v=new THREE.Vector3().fromBufferAttribute(normal,a).add(new THREE.Vector3().fromBufferAttribute(normal,b)).normalize()
    normal.setXYZ(a,v.x,v.y,v.z);normal.setXYZ(b,v.x,v.y,v.z)
  }
  const m=material.clone()
  const pixels=new Uint8Array(256*256*4)
  let seed=46271
  function rand(){ seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296 }
  for (let y=0;y<256;y++) for(let x=0;x<256;x++){
    const u=x/256,v=y/256, angle=Math.PI*2*(u+.023*Math.sin(6*Math.PI*u)-v*.333333)
    const fiber=.89+.105*Math.sin(angle*39+.6*Math.cos(6*angle))+.073*Math.sin(75*angle+Math.sin(v*12.566))+.34*(rand()-.5)
    const i=4*(x+256*y)
    pixels.set([Math.min(255,203*fiber),Math.min(255,167*fiber),Math.min(255,126*fiber),255],i)
  }
  const map=new THREE.DataTexture(pixels,256,256)
  map.generateMipmaps=true;map.wrapS=map.wrapT=THREE.RepeatWrapping
  map.magFilter=THREE.LinearFilter;map.minFilter=THREE.LinearMipmapLinearFilter
  map.colorSpace=THREE.SRGBColorSpace;map.needsUpdate=true
  m.vertexColors=true;m.color.setRGB(1.11,1.01,1.02);m.roughness=.89
  m.map=map;m.roughnessMap=null;m.aoMap=null
  grip.traverse(obj=>{if(obj.isMesh && obj.material.name==='Oiled walnut')m.normalMap=obj.material.normalMap})
  m.normalScale.set(1.85,1.85)
  return new THREE.Mesh(g,m)
}
