export function hasWebGL(createCanvas: () => HTMLCanvasElement): boolean {
  try {
    return Boolean(createCanvas().getContext('webgl2'))
  } catch {
    return false
  }
}
