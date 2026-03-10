import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader'
import * as THREE from 'three'

type Props = {
  modelPath: string
  character?: 'mario' | 'luigi'
  isMuted?: boolean
  elasticity?: number
  gameStarted?: boolean
}

// --- MUSIQUE GLOBALE ---
const bgm = new Audio('/sounds/file-select.mp3')
bgm.loop = true
bgm.volume = 0.35

export default function ElasticHead({ modelPath, character = 'mario', isMuted = false, elasticity = 0.99, gameStarted = false }: Props) {
  const groupRef = useRef<THREE.Group | null>(null)
  const meshRef = useRef<THREE.Mesh | null>(null)
  const [loadedGroup, setLoadedGroup] = useState<THREE.Group | null>(null)
  
  const [grabIndex, setGrabIndex] = useState<number | null>(null)
  const targetWorldPos = useRef<THREE.Vector3 | null>(null)
  const initialGrabLocalPos = useRef<THREE.Vector3 | null>(null)
  const dragPlane = useRef(new THREE.Plane())
  
  const grabOffsets = useRef<Float32Array | null>(null)
  const selectionMask = useRef<Int8Array | null>(null)
  const isResetting = useRef(false)
  const resetTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  
  const lastMousePos = useRef(new THREE.Vector3())
  const { camera } = useThree()

  const audio = useRef<{
    grab?: HTMLAudioElement[]
    boing?: HTMLAudioElement
    stretch?: HTMLAudioElement
    marioHello?: HTMLAudioElement
    luigiHello?: HTMLAudioElement
    marioSamples?: HTMLAudioElement[]
    luigiSamples?: HTMLAudioElement[]
  }>({})

  // --- 1. SETUP AUDIO ---
  useEffect(() => {
    audio.current.grab = [new Audio('/sounds/grab_1.mp3'), new Audio('/sounds/grab_2.mp3')]
    audio.current.grab.forEach(a => a.volume = 0.5)

    audio.current.boing = new Audio('/sounds/boing.mp3')
    audio.current.boing.volume = 0.9

    // STRETCH : Loop activé
    audio.current.stretch = new Audio('/sounds/stretch.mp3')
    audio.current.stretch.loop = true 
    audio.current.stretch.volume = 0.0

    audio.current.marioHello = new Audio('/sounds/mario/mario_hello.mp3')
    audio.current.marioHello.volume = 0.8
    audio.current.luigiHello = new Audio('/sounds/luigi/luigi_time.mp3')
    audio.current.luigiHello.volume = 0.8

    audio.current.marioSamples = [
      new Audio('/sounds/mario/mario_boing.mp3'),
      new Audio('/sounds/mario/mario_doh.mp3'),
      new Audio('/sounds/mario/mario_haha.mp3'),
      new Audio('/sounds/mario/mario_oof.mp3')
    ]
    audio.current.marioSamples.forEach(a => a.volume = 0.8)

    audio.current.luigiSamples = [
      new Audio('/sounds/luigi/luigi_aha.mp3'),
      new Audio('/sounds/luigi/luigi_hehe.mp3'),
      new Audio('/sounds/luigi/luigi_hey.mp3'),
      new Audio('/sounds/luigi/luigi_wow.mp3')
    ]
    audio.current.luigiSamples.forEach(a => a.volume = 0.8)

    return () => {
        audio.current.marioHello?.pause()
        audio.current.luigiHello?.pause()
        audio.current.stretch?.pause()
    }
  }, [])

  // --- 2. GESTION MUSIQUE ---
  useEffect(() => {
    if (gameStarted && !isMuted) {
        bgm.play().catch(() => {})
    } else {
        bgm.pause()
    }
  }, [gameStarted, isMuted])

  // --- 3. RESET (ESPACE) ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        isResetting.current = true
        if (!isMuted) audio.current.boing?.play().catch(() => {})
        
        if (resetTimeout.current) clearTimeout(resetTimeout.current)
        resetTimeout.current = setTimeout(() => {
          isResetting.current = false
        }, 1500) 
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMuted])

  // --- 4. HELLO ---
  useEffect(() => {
    if (!gameStarted) return;
    
    if (groupRef.current) {
        groupRef.current.rotation.y = -Math.PI * 1.5
    }
    camera.position.set(0, 0, 20)
    camera.lookAt(0, 0, 0)

    const timer = setTimeout(() => {
        if (!isMuted) {
          if (character === 'mario') {
              audio.current.marioHello?.play().catch(() => {})
          } else {
              audio.current.luigiHello?.play().catch(() => {})
          }
        }
    }, 100)
    return () => clearTimeout(timer)
  }, [gameStarted, character]) 

  // --- GLOBAL POINTER UP ---
  useEffect(() => {
    const handleGlobalUp = () => {
        if (grabIndex !== null) {
            setGrabIndex(null)
            targetWorldPos.current = null
            initialGrabLocalPos.current = null
            document.body.style.cursor = 'auto'
            
            // Arrêt net du son stretch quand on lâche
            if (audio.current.stretch) {
                audio.current.stretch.pause()
                audio.current.stretch.currentTime = 0
            }
        }
    }
    window.addEventListener('pointerup', handleGlobalUp)
    return () => window.removeEventListener('pointerup', handleGlobalUp)
  }, [grabIndex])

  // --- CHARGEMENT ---
  useEffect(() => {
    let cancelled = false
    const lastSlash = modelPath.lastIndexOf('/')
    const dir = modelPath.substring(0, lastSlash + 1)
    const filename = modelPath.substring(lastSlash + 1)
    const mtlFilename = filename.replace(/\.obj$/i, '.mtl')
    
    const loadWithTextures = async () => {
      try {
        let mtlText = await fetch(dir + mtlFilename).then(r => r.text())
        const materials: Record<string, THREE.Material> = {}
        const textureLoader = new THREE.TextureLoader()
        const lines = mtlText.split('\n')
        let currentMtl = ''
        let currentKd = { r: 1, g: 1, b: 1 }
        let currentTexture = ''
        
        const saveMaterial = async () => {
           if (!currentMtl) return;
           const mat = new THREE.MeshPhongMaterial({
             color: new THREE.Color(currentKd.r, currentKd.g, currentKd.b),
             shininess: 10,
             side: THREE.DoubleSide,
             flatShading: true
           })
           if (currentTexture) {
             try {
               const texture = await new Promise<THREE.Texture | null>((resolve) => {
                 textureLoader.load(dir + currentTexture, (tex) => { tex.colorSpace = THREE.SRGBColorSpace; resolve(tex) }, undefined, () => resolve(null))
               })
               if (texture) { mat.map = texture; if (character !== 'luigi') mat.color.setHex(0xffffff) }
             } catch (e) {}
           }
           materials[currentMtl] = mat
        }

        for (const line of lines) {
          const trimmed = line.trim()
          const parts = trimmed.split(/\s+/)
          if (parts[0] === 'newmtl') { await saveMaterial(); currentMtl = parts[1] || ''; currentKd = { r: 1, g: 1, b: 1 }; currentTexture = '' } 
          else if (parts[0] === 'Kd') { currentKd = { r: parseFloat(parts[1]) || 1, g: parseFloat(parts[2]) || 1, b: parseFloat(parts[3]) || 1 } } 
          else if (parts[0] === 'map_Kd') { currentTexture = parts.slice(1).join(' ').trim() }
        }
        await saveMaterial()

        if (!cancelled) {
          const objLoader = new OBJLoader()
          objLoader.load(modelPath, (group) => {
             if (cancelled) return
             group.traverse((child: any) => {
               if (child.isMesh) {
                 if (child.material.name && materials[child.material.name]) child.material = materials[child.material.name]
                 else if (Array.isArray(child.material)) { child.material = child.material.map((m: any) => materials[m.name] || m) }
               }
             })
             setLoadedGroup(group)
          })
        }
      } catch (e) { console.error(e) }
    }
    loadWithTextures()
    return () => { cancelled = true }
  }, [modelPath, character])

  const prepared = useMemo(() => {
    if (!loadedGroup) return null
    let srcMesh: THREE.Mesh | undefined
    loadedGroup.traverse((child: any) => { if (child.isMesh && child.geometry && !srcMesh) srcMesh = child })
    if (!srcMesh) return null

    let geom = (srcMesh.geometry as THREE.BufferGeometry).clone()
    if ((geom as any).index) geom = (geom as any).toNonIndexed()

    const posAttr = geom.getAttribute('position')
    const count = posAttr.count
    const original = new Float32Array(posAttr.array as any)
    const positions = new Float32Array(original)
    const velocities = new Float32Array(count * 3)
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    
    selectionMask.current = new Int8Array(count)
    grabOffsets.current = new Float32Array(count * 3)

    return { geom, original, positions, velocities, count, material: srcMesh.material }
  }, [loadedGroup])


  // --- BOUCLE D'ANIMATION ---
  useFrame((state, delta) => {
    const safeDelta = Math.min(delta, 0.1)

    if (groupRef.current) {
        const targetScale = gameStarted ? 2 : 0 
        const targetRotationY = 0 
        const lerpSpeed = safeDelta * 3
        groupRef.current.scale.x = THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, lerpSpeed)
        groupRef.current.scale.y = THREE.MathUtils.lerp(groupRef.current.scale.y, targetScale, lerpSpeed)
        groupRef.current.scale.z = THREE.MathUtils.lerp(groupRef.current.scale.z, targetScale, lerpSpeed)
        groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetRotationY, safeDelta * 2.5)
    }

    if (!prepared || !meshRef.current) return

    if (grabIndex !== null && dragPlane.current) {
        const intersection = new THREE.Vector3()
        state.raycaster.ray.intersectPlane(dragPlane.current, intersection)
        targetWorldPos.current = intersection
        
        // --- SON STRETCH ADAPTATIF ---
        if (!isMuted && audio.current.stretch && targetWorldPos.current) {
            const dist = targetWorldPos.current.distanceTo(lastMousePos.current)
            const speed = dist / safeDelta
            
            // Seuil de vitesse (0.5). Si on bouge plus vite que ça, le son joue.
            if (speed > 0.5) {
                if (audio.current.stretch.paused) audio.current.stretch.play().catch(()=>{})
                
                // Volume proportionnel (max 0.6)
                audio.current.stretch.volume = Math.min(speed * 0.05, 0.6)
                
                // Pitch varie selon vitesse
                audio.current.stretch.playbackRate = Math.max(0.8, Math.min(speed * 0.1, 2.0))
            } else {
                // Arrêt rapide si on arrête de bouger la souris (lerp 0.3)
                // C'est ici que ça change tout : le son meurt vite si la main est fixe
                audio.current.stretch.volume = THREE.MathUtils.lerp(audio.current.stretch.volume, 0, 0.3)
                
                if (audio.current.stretch.volume < 0.01) {
                    audio.current.stretch.pause()
                }
            }
            lastMousePos.current.copy(targetWorldPos.current)
        }
    }

    const { positions, original, velocities, count } = prepared
    const isReset = isResetting.current;
    
    // Stiffness 300 pour le claquement retour
    const stiffness = isReset ? 300.0 : 0 
    const damping = isReset ? 0.65 : 0.9 

    let grabLocal: THREE.Vector3 | null = null
    if (targetWorldPos.current && meshRef.current && initialGrabLocalPos.current) {
      const rawGrabLocal = meshRef.current.worldToLocal(targetWorldPos.current.clone())
      const dragVector = new THREE.Vector3().subVectors(rawGrabLocal, initialGrabLocalPos.current)
      dragVector.clampLength(0, 1.5) 
      grabLocal = initialGrabLocalPos.current.clone().add(dragVector)
    }

    let moved = false
    const MAX_VELOCITY = 3.0 

    for (let i = 0; i < count; i++) {
      const ix = i * 3
      const rx = original[ix] - positions[ix]
      const ry = original[ix + 1] - positions[ix + 1]
      const rz = original[ix + 2] - positions[ix + 2]

      velocities[ix] += rx * stiffness * safeDelta
      velocities[ix + 1] += ry * stiffness * safeDelta
      velocities[ix + 2] += rz * stiffness * safeDelta

      if (grabLocal && selectionMask.current && selectionMask.current[i] === 1 && grabOffsets.current) {
           const mouseForce = 120 
           const targetX = grabLocal.x + grabOffsets.current[ix]
           const targetY = grabLocal.y + grabOffsets.current[ix+1]
           const targetZ = grabLocal.z + grabOffsets.current[ix+2]

           velocities[ix] += (targetX - positions[ix]) * mouseForce * safeDelta
           velocities[ix + 1] += (targetY - positions[ix + 1]) * mouseForce * safeDelta
           velocities[ix + 2] += (targetZ - positions[ix + 2]) * mouseForce * safeDelta
      }

      if (!isReset) {
          velocities[ix] = THREE.MathUtils.clamp(velocities[ix], -MAX_VELOCITY, MAX_VELOCITY)
          velocities[ix + 1] = THREE.MathUtils.clamp(velocities[ix + 1], -MAX_VELOCITY, MAX_VELOCITY)
          velocities[ix + 2] = THREE.MathUtils.clamp(velocities[ix + 2], -MAX_VELOCITY, MAX_VELOCITY)
      }

      positions[ix] += velocities[ix] * safeDelta
      positions[ix + 1] += velocities[ix + 1] * safeDelta
      positions[ix + 2] += velocities[ix + 2] * safeDelta
      
      velocities[ix] *= damping
      velocities[ix + 1] *= damping
      velocities[ix + 2] *= damping

      const offX = positions[ix] - original[ix]
      const offY = positions[ix+1] - original[ix+1]
      const offZ = positions[ix+2] - original[ix+2]
      const offDistSq = offX*offX + offY*offY + offZ*offZ
      const maxD = 1.5 
      
      if (offDistSq > maxD * maxD) {
          const ratio = maxD / Math.sqrt(offDistSq)
          positions[ix] = original[ix] + offX * ratio
          positions[ix+1] = original[ix+1] + offY * ratio
          positions[ix+2] = original[ix+2] + offZ * ratio
          velocities[ix] = 0; velocities[ix+1] = 0; velocities[ix+2] = 0;
      }
      
      if (Math.abs(velocities[ix]) > 0.001) moved = true
    }

    if (moved) {
        meshRef.current.geometry.attributes.position.needsUpdate = true
        meshRef.current.geometry.computeVertexNormals()
    }
  })

  const onPointerDown = (e: any) => {
    if (e.button !== 2) return; 
    e.stopPropagation()
    if (!prepared || !meshRef.current || !selectionMask.current || !grabOffsets.current) return
    const point = e.point.clone()
    targetWorldPos.current = point
    const normal = new THREE.Vector3()
    camera.getWorldDirection(normal)
    normal.negate() 
    dragPlane.current.setFromNormalAndCoplanarPoint(normal, point)
    const localPoint = meshRef.current.worldToLocal(point.clone())
    initialGrabLocalPos.current = localPoint.clone()
    
    // On initialise la dernière position connue de la souris
    lastMousePos.current.copy(point)

    const MAX_AFFECTED_VERTICES = 150; 
    const candidates = [];
    const pos = prepared.positions;
    const origin = prepared.original; 

    for(let i=0; i<prepared.count; i++) {
        selectionMask.current[i] = 0;
        const dx = origin[i*3] - localPoint.x
        const dy = origin[i*3+1] - localPoint.y
        const dz = origin[i*3+2] - localPoint.z
        const dSq = dx*dx + dy*dy + dz*dz
        if (dSq < 2.0 * 2.0) {
            candidates.push({ index: i, dist: dSq });
        }
    }

    candidates.sort((a, b) => a.dist - b.dist);

    const countToSelect = Math.min(candidates.length, MAX_AFFECTED_VERTICES);
    for (let k = 0; k < countToSelect; k++) {
        const idx = candidates[k].index;
        selectionMask.current[idx] = 1;
        grabOffsets.current[idx*3] = pos[idx*3] - localPoint.x;
        grabOffsets.current[idx*3+1] = pos[idx*3+1] - localPoint.y;
        grabOffsets.current[idx*3+2] = pos[idx*3+2] - localPoint.z;
    }
    
    setGrabIndex(candidates.length > 0 ? candidates[0].index : 0)
    
    if (!isMuted) {
        audio.current.grab?.[Math.floor(Math.random() * 2)].play().catch(() => {})
        
        // On prépare le son stretch (volume 0 pour commencer)
        if (audio.current.stretch) {
            audio.current.stretch.currentTime = 0
            audio.current.stretch.volume = 0
            audio.current.stretch.play().catch(()=>{})
        }
    }

    if (!isMuted && Math.random() < 0.45) {
      let samples = character === 'luigi' ? audio.current.luigiSamples : audio.current.marioSamples;
      if (samples && samples.length > 0) {
        const a = samples[Math.floor(Math.random() * samples.length)]
        a.currentTime = 0; a.play().catch(()=>{})
      }
    }
    document.body.style.cursor = 'grabbing'
  }

  if (!prepared) return null

  return (
    <group ref={groupRef} position={[0, -0.5, 0]} scale={[0, 0, 0]} rotation={[0, -Math.PI * 1.5, 0]}>
      <mesh
        ref={meshRef}
        geometry={prepared.geom}
        material={prepared.material}
        onPointerDown={onPointerDown}
      />
    </group>
  )
}