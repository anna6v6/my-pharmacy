import { useEffect, useMemo, useState } from 'react'
import { Html } from '@react-three/drei'
import * as THREE from 'three'
import { drugBrandSubtitle, drugColor, drugDisplayName, type DrugSpec } from './types/pharmacy'
import { usePharmacyStore } from './store'

type DrugBox3DProps = {
  item: DrugSpec
  position: [number, number, number]
}

type CachedPhotoTexture = {
  texture: THREE.Texture | null
  promise: Promise<THREE.Texture>
  references: number
}

const photoTextureCache = new Map<string, CachedPhotoTexture>()
const labelTextureCache = new Map<string, THREE.CanvasTexture>()
const materialCache = new WeakMap<THREE.Texture, Map<string, THREE.Material[]>>()

function acquirePhotoTexture(url: string): { promise: Promise<THREE.Texture>; release: () => void } {
  let cached = photoTextureCache.get(url)
  if (!cached) {
    const loader = new THREE.TextureLoader()
    loader.setCrossOrigin('anonymous')
    let resolveLoad!: (texture: THREE.Texture) => void
    let rejectLoad!: (error: unknown) => void
    const promise = new Promise<THREE.Texture>((resolve, reject) => { resolveLoad = resolve; rejectLoad = reject })
    const entry: CachedPhotoTexture = { texture: null, references: 0, promise }
    loader.load(url, (texture) => {
      if (photoTextureCache.get(url) !== entry) {
        texture.dispose()
        resolveLoad(texture)
        return
      }
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
      texture.wrapS = THREE.ClampToEdgeWrapping
      texture.wrapT = THREE.ClampToEdgeWrapping
      const image = texture.image as { naturalWidth?: number; naturalHeight?: number; width?: number; height?: number }
      const imageWidth = image.naturalWidth || image.width || 1
      const imageHeight = image.naturalHeight || image.height || 1
      const faceAspect = 0.25 / 0.28
      const imageAspect = imageWidth / imageHeight
      if (imageAspect > faceAspect) {
        texture.repeat.x = faceAspect / imageAspect
        texture.offset.x = (1 - texture.repeat.x) / 2
      } else {
        texture.repeat.y = imageAspect / faceAspect
        texture.offset.y = (1 - texture.repeat.y) / 2
      }
      texture.needsUpdate = true
      entry.texture = texture
      resolveLoad(texture)
    }, undefined, (error) => {
      if (photoTextureCache.get(url) === entry) photoTextureCache.delete(url)
      rejectLoad(error)
    })
    entry.promise = promise
    cached = entry
    photoTextureCache.set(url, cached)
  }

  cached.references += 1
  const entry = cached
  let released = false
  return {
    promise: entry.texture ? Promise.resolve(entry.texture) : entry.promise,
    release: () => {
      if (released) return
      released = true
      entry.references -= 1
      if (entry.references <= 0 && photoTextureCache.get(url) === entry) {
        photoTextureCache.delete(url)
        entry.texture?.dispose()
      }
    },
  }
}

function wrapText(context: CanvasRenderingContext2D, value: string, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word
    if (context.measureText(candidate).width <= maxWidth) {
      line = candidate
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const character of word) {
      const next = line + character
      if (context.measureText(next).width > maxWidth && line) {
        lines.push(line)
        line = character
      } else line = next
    }
  }
  if (line) lines.push(line)
  return lines
}

function getLabelTexture(item: DrugSpec): THREE.CanvasTexture {
  const color = drugColor(item)
  const key = [item.genericName, item.brandName ?? '', item.dosage, item.dosageForm, color, item.category].join('|')
  const existing = labelTextureCache.get(key)
  if (existing) return existing

  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const context = canvas.getContext('2d')
  if (!context) throw new Error('無法建立藥盒標籤畫布')

  const rx = item.category === 'RX'
  context.fillStyle = rx ? '#fffdfb' : color
  context.fillRect(0, 0, 512, 512)
  context.strokeStyle = rx ? '#d9655d' : 'rgba(255,255,255,0.88)'
  context.lineWidth = 14
  context.strokeRect(16, 16, 480, 480)
  context.fillStyle = rx ? '#d9655d' : 'rgba(255,255,255,0.94)'
  context.fillRect(30, 30, 452, 18)
  if (rx) context.fillRect(30, 48, 18, 434)

  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = rx ? '#ba4f4a' : '#fff'
  context.font = 'bold 24px Arial, sans-serif'
  context.fillText(item.category, 256, 88)

  const genericName = item.genericName.trim() || '未命名藥品'
  let fontSize = 48
  let lines: string[] = []
  do {
    context.font = `bold ${fontSize}px Arial, "Noto Sans TC", sans-serif`
    lines = wrapText(context, genericName, 420)
    if (lines.length <= 3 || fontSize <= 26) break
    fontSize -= 2
  } while (fontSize > 24)
  context.fillStyle = '#263b36'
  context.font = `bold ${fontSize}px Arial, "Noto Sans TC", sans-serif`
  const lineHeight = fontSize * 1.18
  const titleStart = 244 - ((lines.length - 1) * lineHeight) / 2
  lines.slice(0, 3).forEach((line, index) => context.fillText(line, 256, titleStart + index * lineHeight, 420))

  context.fillStyle = '#72827c'
  context.font = '22px Arial, "Noto Sans TC", sans-serif'
  context.fillText(drugBrandSubtitle(item), 256, 322, 420)

  context.strokeStyle = rx ? '#efd9d6' : 'rgba(255,255,255,0.72)'
  context.lineWidth = 2
  context.beginPath()
  context.moveTo(82, 350)
  context.lineTo(430, 350)
  context.stroke()
  context.fillStyle = '#526a63'
  context.font = 'bold 27px Arial, sans-serif'
  context.fillText(item.dosage || '未標示劑量', 256, 390, 420)
  context.font = '23px Arial, "Noto Sans TC", sans-serif'
  context.fillText(item.dosageForm || '未標示劑型', 256, 432, 420)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  labelTextureCache.set(key, texture)
  return texture
}

function getBoxMaterials(item: DrugSpec, labelTexture: THREE.Texture): THREE.Material[] {
  const color = drugColor(item)
  let byColor = materialCache.get(labelTexture)
  if (!byColor) {
    byColor = new Map()
    materialCache.set(labelTexture, byColor)
  }
  const cached = byColor.get(color)
  if (cached) return cached
  const side = new THREE.MeshStandardMaterial({ color, roughness: 0.65 })
  const label = new THREE.MeshStandardMaterial({ map: labelTexture, roughness: 0.72 })
  const materials = [side, side, side, side, label, label]
  byColor.set(color, materials)
  return materials
}

export default function DrugBox3D({ item, position }: DrugBox3DProps) {
  const [hovered, setHovered] = useState(false)
  const isAnyModalOpen = usePharmacyStore((state) => Boolean(
    state.selectedShelfId || state.showTeacherPanel || state.showCart || state.assessmentReport || state.room === 'warehouse',
  ))
  const [photoTexture, setPhotoTexture] = useState<THREE.Texture | null>(null)
  const labelTexture = useMemo(() => getLabelTexture(item), [item.genericName, item.brandName, item.dosage, item.dosageForm, item.category, item.boxColor])
  const frontTexture = photoTexture ?? labelTexture
  const materials = getBoxMaterials(item, frontTexture)

  useEffect(() => {
    setPhotoTexture(null)
    if (!item.photoUrl) return
    const handle = acquirePhotoTexture(item.photoUrl)
    let mounted = true
    void handle.promise.then((texture) => { if (mounted) setPhotoTexture(texture) }).catch(() => {
      if (mounted) setPhotoTexture(null)
    })
    return () => { mounted = false; handle.release() }
  }, [item.photoUrl])

  return <mesh position={position} castShadow material={materials} onPointerOver={(event) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = 'help' }} onPointerOut={() => { setHovered(false); document.body.style.cursor = 'auto' }}>
    <boxGeometry args={[0.25, 0.28, 0.24]} />
    {hovered && !isAnyModalOpen && <Html position={[0, 0.24, 0]} center distanceFactor={8} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}><span className="product-tip-visible"><strong>{drugDisplayName(item)}</strong><small>{drugBrandSubtitle(item)} · ∞ 常駐供應</small></span></Html>}
  </mesh>
}
