import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Html, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import DrugBox3D from './DrugBox3D'
import { usePharmacyStore } from './store'
import { type PharmacyShelf } from './types/pharmacy'

function Sign({ position, children, color = '#eefaf8' }: { position: [number, number, number]; children: string; color?: string }) {
  const isAnyModalOpen = usePharmacyStore((state) => state.isAnyModalOpen)
  if (isAnyModalOpen) return null
  return <Html position={position} center distanceFactor={13} transform zIndexRange={[10, 0]}><div className="world-sign" style={{ background: color }}>{children}</div></Html>
}

function ProductBoxes({ shelf }: { shelf: PharmacyShelf }) {
  const slots = useMemo(() => shelf.stock.flatMap((item, index) => Array.from({ length: Math.min(item.quantity, 12) }, (_, n) => ({ item, index, n }))), [shelf.stock])
  return <>{slots.map(({ item, index, n }) => {
    const col = n % 4
    const row = Math.floor(n / 4)
    return <DrugBox3D key={`${shelf.id}-${item.id}-${n}`} item={item} position={[-0.57 + col * 0.36, 1.05 + (index % 3) * 0.55 + row * 0.17, 0.04]} />
  })}</>
}

function Shelf3D({ shelf, position, onOpen }: { shelf: PharmacyShelf; position: [number, number, number]; onOpen: () => void }) {
  return <group position={position} onClick={(event) => { event.stopPropagation(); onOpen() }}>
    <mesh position={[0, 1.25, -0.29]} castShadow><boxGeometry args={[1.58, 2.5, 0.08]} /><meshStandardMaterial color="#cad8d3" /></mesh>
    {[-0.77, 0.77].map((x) => <mesh key={x} position={[x, 1.25, 0]} castShadow><boxGeometry args={[0.1, 2.5, 0.68]} /><meshStandardMaterial color="#9eb5ac" /></mesh>)}
    {[0.68, 1.31, 1.94].map((y) => <mesh key={y} position={[0, y, 0.02]} castShadow><boxGeometry args={[1.52, 0.08, 0.68]} /><meshStandardMaterial color="#f8faf8" /></mesh>)}
    <mesh position={[0, 2.56, 0.03]}><boxGeometry args={[1.7, 0.32, 0.7]} /><meshStandardMaterial color={shelf.category === 'OTC' ? '#59a99b' : '#687ab8'} /></mesh>
    <Sign position={[0, 2.57, 0.41]}>{shelf.label}</Sign>
    <ProductBoxes shelf={shelf} />
    <mesh position={[0, 1.25, 0.36]}><boxGeometry args={[1.72, 2.5, 0.035]} /><meshBasicMaterial transparent opacity={0} /></mesh>
  </group>
}

function PharmacyRoom({ shelves }: { shelves: PharmacyShelf[] }) {
  const setSelectedShelf = usePharmacyStore((s) => s.setSelectedShelf)
  const setRoom = usePharmacyStore((s) => s.setRoom)
  const mode = usePharmacyStore((s) => s.mode)
  const completeAssessment = usePharmacyStore((s) => s.completeAssessment)
  const examSubmitted = usePharmacyStore((s) => s.examSubmitted)
  const activePrescriptionId = usePharmacyStore((s) => s.activePrescriptionId)
  const otc = shelves.filter((s) => s.category === 'OTC')
  const rx = shelves.filter((s) => s.category === 'RX')
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow><planeGeometry args={[16, 14]} /><meshStandardMaterial color="#dce8e3" /></mesh>
    <mesh position={[0, 2.5, -7]} receiveShadow><boxGeometry args={[16, 5, 0.2]} /><meshStandardMaterial color="#f7faf8" /></mesh>
    <mesh position={[-8, 2.5, 0]} receiveShadow><boxGeometry args={[0.2, 5, 14]} /><meshStandardMaterial color="#f4f8f6" /></mesh>
    <mesh position={[8, 2.5, 0]} receiveShadow><boxGeometry args={[0.2, 5, 14]} /><meshStandardMaterial color="#f4f8f6" /></mesh>
    <mesh position={[-5.6, 2.5, 7]}><boxGeometry args={[4.8, 5, 0.2]} /><meshStandardMaterial color="#f4f8f6" /></mesh>
    <mesh position={[5.6, 2.5, 7]}><boxGeometry args={[4.8, 5, 0.2]} /><meshStandardMaterial color="#f4f8f6" /></mesh>
    <mesh position={[0, 1.35, 6.96]}><boxGeometry args={[6.2, 2.7, 0.12]} /><meshStandardMaterial color="#bfe3dc" transparent opacity={0.35} /></mesh>
    <Sign position={[0, 3.4, 6.8]}>PHARMACY</Sign>
    {otc.map((s, i) => <Shelf3D key={s.id} shelf={s} position={[i < 2 ? -5.1 : 5.1, 0, i % 2 ? 2.7 : 0.4]} onOpen={() => setSelectedShelf(s.id)} />)}
    {rx.map((s, i) => <Shelf3D key={s.id} shelf={s} position={[-5.4 + i * 2.7, 0, -5.8]} onOpen={() => setSelectedShelf(s.id)} />)}
    <Sign position={[0, 4.4, -6.7]}>RX 處方調劑區</Sign>
    <mesh position={[0, 0.58, -1.75]} castShadow><boxGeometry args={[10.4, 1.15, 1.05]} /><meshStandardMaterial color="#d7c8ad" /></mesh>
    <mesh position={[0, 1.2, -1.75]} castShadow><boxGeometry args={[10.6, 0.12, 1.12]} /><meshStandardMaterial color="#fffdf8" /></mesh>
    <Sign position={[0, 1.9, -1.65]}>調劑櫃檯</Sign>
    {mode === 'exam' && activePrescriptionId && <group position={[0, 1.34, -1.75]} onClick={(event) => { event.stopPropagation(); if (!examSubmitted) completeAssessment() }}>
      <mesh position={[0, 0.13, 0]} castShadow><boxGeometry args={[1.25, 0.22, 0.72]} /><meshStandardMaterial color={examSubmitted ? '#87958f' : '#173e39'} emissive={examSubmitted ? '#000000' : '#43d2ae'} emissiveIntensity={examSubmitted ? 0 : 0.65} /></mesh>
      <Sign position={[0, 0.4, 0]}>處方箋調劑終端機</Sign>
      <mesh position={[0, 0.13, 0.39]}><boxGeometry args={[1.3, 0.26, 0.08]} /><meshBasicMaterial transparent opacity={0} /></mesh>
    </group>}
    <group position={[6.8, 0, -5.2]} onClick={(e) => { e.stopPropagation(); setRoom('warehouse') }}>
      <mesh position={[0, 1.25, 0]}><boxGeometry args={[1.7, 2.5, 0.18]} /><meshStandardMaterial color="#7f9c91" /></mesh>
      <Sign position={[0, 2.7, 0]}>藥品倉庫</Sign>
      <mesh position={[0, 1.25, 0.13]}><boxGeometry args={[1.75, 2.55, 0.04]} /><meshBasicMaterial transparent opacity={0} /></mesh>
    </group>
  </>
}

function WarehouseRoom({ shelves }: { shelves: PharmacyShelf[] }) {
  const setRoom = usePharmacyStore((s) => s.setRoom)
  return <>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]} receiveShadow><planeGeometry args={[14, 12]} /><meshStandardMaterial color="#e2e9e6" /></mesh>
    {[[0, 2.4, -6], [-7, 2.4, 0], [7, 2.4, 0], [0, 2.4, 6]].map((p, i) => <mesh key={i} position={p as [number, number, number]}><boxGeometry args={i % 2 === 0 ? [14, 4.8, 0.2] : [0.2, 4.8, 12]} /><meshStandardMaterial color="#f5f8f7" /></mesh>)}
    <Sign position={[0, 4, -5.8]}>倉庫 STORAGE</Sign>
    {[-4.2, -1.4, 1.4, 4.2].map((x, i) => <group key={x} position={[x, 0, -1]}>
      <mesh position={[0, 1.3, 0]} castShadow><boxGeometry args={[1.5, 2.6, 0.8]} /><meshStandardMaterial color="#8ea9a0" /></mesh>
      {[0.6, 1.25, 1.9].map((y) => <mesh key={y} position={[0, y, 0.43]}><boxGeometry args={[1.35, 0.08, 0.1]} /><meshStandardMaterial color="#ecf4f0" /></mesh>)}
      {[0, 1, 2].map((j) => <mesh key={j} position={[-0.4 + j * 0.4, 0.9 + (j % 2) * 0.65, 0.5]} castShadow><boxGeometry args={[0.24, 0.32, 0.2]} /><meshStandardMaterial color={['#5da7a0', '#e7a74c', '#6d7dc4'][(i + j) % 3]} /></mesh>)}
    </group>)}
    <Sign position={[0, 2.6, 2.5]}>{`教材備貨區 · ${shelves.length} 座藥架可上架`}</Sign>
    <group position={[0, 0, 5.7]} onClick={(e) => { e.stopPropagation(); setRoom('pharmacy') }}>
      <mesh position={[0, 1.2, 0]}><boxGeometry args={[2.3, 2.4, 0.12]} /><meshStandardMaterial color="#71968a" /></mesh><Sign position={[0, 2.55, 0]}>返回藥局</Sign>
      <mesh position={[0, 1.2, 0.12]}><boxGeometry args={[2.4, 2.5, 0.04]} /><meshBasicMaterial transparent opacity={0} /></mesh>
    </group>
  </>
}

function WalkController({ teleport }: { teleport: [number, number, number] | null }) {
  const controls = useRef<any>(null)
  const keys = useRef<Record<string, boolean>>({})
  const { camera } = useThree()
  useEffect(() => {
    const down = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = true }
    const up = (e: KeyboardEvent) => { keys.current[e.key.toLowerCase()] = false }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [])
  useEffect(() => {
    if (!teleport) return
    camera.position.set(...teleport); controls.current?.target.set(teleport[0], 1.3, teleport[2] - 2.3); controls.current?.update()
  }, [teleport, camera])
  useFrame((_, delta) => {
    const forward = Number(keys.current.w || keys.current.arrowup) - Number(keys.current.s || keys.current.arrowdown)
    const side = Number(keys.current.d || keys.current.arrowright) - Number(keys.current.a || keys.current.arrowleft)
    if (!forward && !side) return
    const direction = new THREE.Vector3()
    camera.getWorldDirection(direction); direction.y = 0; direction.normalize()
    const right = new THREE.Vector3().crossVectors(direction, camera.up).normalize().negate()
    camera.position.addScaledVector(direction, forward * 3.2 * delta).addScaledVector(right, side * 3.2 * delta)
    controls.current?.target.addScaledVector(direction, forward * 3.2 * delta).addScaledVector(right, side * 3.2 * delta)
  })
  return <OrbitControls ref={controls} enablePan={false} minDistance={3.5} maxDistance={16} maxPolarAngle={Math.PI / 2.03} target={[0, 1.3, 3]} />
}

export default function PharmacyScene({ teleport }: { teleport: [number, number, number] | null }) {
  const room = usePharmacyStore((s) => s.room)
  const shelves = usePharmacyStore((s) => s.shelves)
  return <Canvas shadows camera={{ position: [0, 4.4, 10], fov: 50 }} dpr={[1, 1.6]}>
    <color attach="background" args={['#eaf2f0']} />
    <ambientLight intensity={1.35} /><directionalLight position={[-5, 9, 6]} intensity={2.2} castShadow shadow-mapSize={[1024, 1024]} />
    <hemisphereLight args={['#e6f5f2', '#97a79f', 0.5]} />
    {room === 'pharmacy' ? <PharmacyRoom shelves={shelves} /> : <WarehouseRoom shelves={shelves} />}
    <WalkController teleport={teleport} />
  </Canvas>
}

