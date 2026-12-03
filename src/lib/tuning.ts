/**
 * The lighthouse light, as the owner set it with the sliders (the panel was removed afterwards).
 * Names match the shader uniforms: `terang` drives `tuneTerang`, and so on.
 */
export const tune = {
  // beam in the air
  terang: 0.25, // brightness
  lebar: 0.095, // half angle, radians
  panjang: 46, // length
  pudar: 0, // where the far end starts fading, 0..1
  pangkal: 6, // extra brightness near the lamp
  inti: 1.5, // sharp core
  selubung: 0.45, // soft sleeve
  kabut: 0.9, // mist texture
  angin: 2.7, // mist drift speed
  hangat: 0.5, // 0 cold white, 1 warm
  // turning
  putaran: 11, // seconds per turn
  miring: 0, // tilt, rise over run
  // glare
  tajam: 8, // higher is a shorter flash
  depan: 0.14, // thickening when pointed at us
  lampu: 3, // lamp point
  mekar: 1.2, // bloom
  selaput: 3.1, // screen veil
  // things the beam hits
  permukaan: 12, // surfaces
  sebar: 0.15, // footprint
  butiran: 2.4, // snowflakes
}
