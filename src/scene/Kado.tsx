import { RoundedBox } from '@react-three/drei'

/** Red box, green ribbon. */
export function Kado() {
  const red = <meshStandardMaterial color="#b81422" emissive="#5c040c" emissiveIntensity={0.7} roughness={0.32} metalness={0.1} />
  const green = <meshStandardMaterial color="#128a41" emissive="#043d1b" emissiveIntensity={0.8} roughness={0.28} metalness={0.25} />
  return (
    <group>
      <RoundedBox args={[0.58, 0.43, 0.58]} radius={0.035} smoothness={4}>
        {red}
      </RoundedBox>
      <RoundedBox args={[0.65, 0.13, 0.65]} radius={0.03} smoothness={4} position={[0, 0.255, 0]}>
        {red}
      </RoundedBox>
      {[0, Math.PI / 2].map((turn) => (
        <group key={turn} rotation={[0, turn, 0]}>
          <mesh>
            <boxGeometry args={[0.11, 0.44, 0.59]} />
            {green}
          </mesh>
          <mesh position={[0, 0.255, 0]}>
            <boxGeometry args={[0.11, 0.145, 0.665]} />
            {green}
          </mesh>
        </group>
      ))}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.105, 0.39, 0]} rotation={[Math.PI / 2.4, side * 0.5, 0]} scale={[1, 0.65, 1]}>
          <torusGeometry args={[0.105, 0.03, 10, 28]} />
          {green}
        </mesh>
      ))}
      <mesh position={[0, 0.345, 0]}>
        <sphereGeometry args={[0.057, 16, 12]} />
        {green}
      </mesh>
    </group>
  )
}
