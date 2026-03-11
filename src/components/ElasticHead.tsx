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

/*
 L'intention de placer l'objet Audio en dehors du composant React est d'éviter que la musique de fond ne soit coupée et redémarrée à chaque changement de personnage. Comme le changement de personnage entraîne un démontage/remontage du composant (changement de "key"), cette variable globale permet de maintenir la continuité de la musique.
 */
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

  /*
   Mon intention a été d'apporter une importance particulière au sound design. On stocke tous les effets sonores dans une référence (useRef) pour éviter qu'ils ne soient rechargés à chaque rendu. Les paramètres liés au volume et à la lecture sont configurés ici. La musique de fond est une boucle qui se joue en continu, le stretching a un son qui s'adapte à la vitesse du mouvement, le son de reset est joué lorsque l'utilisateur appuie sur la touche "Espace", les sons "mario_hello" et "luigi_time" sont joués lorsqu'ils apparaissent à l'écran, et les échantillons de voix sont utilisés aléatoirement lors des interactions.
   */
  const audio = useRef<{
    grab?: HTMLAudioElement[]
    boing?: HTMLAudioElement
    stretch?: HTMLAudioElement
    resetSound?: HTMLAudioElement
    marioHello?: HTMLAudioElement
    luigiHello?: HTMLAudioElement
    marioSamples?: HTMLAudioElement[]
    luigiSamples?: HTMLAudioElement[]
  }>({})

  useEffect(() => {
    audio.current.grab = [new Audio('/sounds/grab_1.mp3'), new Audio('/sounds/grab_2.mp3')]
    audio.current.grab.forEach(a => a.volume = 0.5)

    audio.current.boing = new Audio('/sounds/boing.mp3')
    audio.current.boing.volume = 0.9

    audio.current.resetSound = new Audio('/sounds/reset.wav')
    audio.current.resetSound.volume = 0.8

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
        audio.current.resetSound?.pause()
    }
  }, [])

  useEffect(() => {
    if (gameStarted && !isMuted) {
        bgm.play().catch(() => {})
    } else {
        bgm.pause()
    }
  }, [gameStarted, isMuted])

  /*
   L'objectif de ce bloc est de déclencher le retour du visage. Lorsqu'on appuie sur Espace, un son de réinitialisation est joué, et l'état "isResetting" est activé pendant 1.5 seconde. Cela va signaler à la boucle physique (useFrame) d'appliquer une tension extrême pour faire revenir les points à leurs états initiaux.
   */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        
        if (!isMuted && audio.current.resetSound) {
            audio.current.resetSound.currentTime = 0;
            audio.current.resetSound.play().catch(() => {});
        }

        isResetting.current = true
        
        if (resetTimeout.current) clearTimeout(resetTimeout.current)
        resetTimeout.current = setTimeout(() => {
          isResetting.current = false
        }, 1500) 
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isMuted])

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

  /*
   Ce bloc nettoie l'interaction. Il "lâche" les points attrapés, réinitialise le curseur de la souris à la normale, et stoppe le son de l'étirement caoutchouteux pour que le silence corresponde à l'arrêt du mouvement.
   */
    useEffect(() => {
    const handleGlobalDown = (e: PointerEvent) => {
      if (e.button === 0 || e.button === 2) {
        document.body.style.cursor = "url('/img/hand-cursor-closed.png') 16 16, grabbing";
      }
    }

    const handleGlobalUp = () => {
        document.body.style.cursor = "url('/img/hand-cursor-open.png') 16 16, auto";
        
        if (grabIndex !== null) {
            setGrabIndex(null)
            targetWorldPos.current = null
            initialGrabLocalPos.current = null
            
            if (audio.current.stretch) {
                audio.current.stretch.pause()
                audio.current.stretch.currentTime = 0
            }
        }
    }

    window.addEventListener('pointerdown', handleGlobalDown)
    window.addEventListener('pointerup', handleGlobalUp)
    
    return () => {
        window.removeEventListener('pointerdown', handleGlobalDown)
        window.removeEventListener('pointerup', handleGlobalUp)
    }
  }, [grabIndex])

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

  /*
   Pour permettre la déformation du maillage (mesh), on doit convertir la géométrie en "non-indexée". L'intention est de détacher les sommets (vertices) les uns des autres pour que lorsqu'on tire sur un point, il ne déchire pas les textures. On crée également les tableaux (positions, velocities, offsets) nécessaires à la physique de chaque point. Le but est de pouvoir étirer un ensemble de vertices en cliquant sur une zone du modèle.
   */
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

/*
   Cette boucle est le "cœur" du composant. Elle est exécutée à chaque frame par React Three Fiber. Son rôle est de calculer en temps réel la physique des déformations et l'audio dynamique. La complexité et la longueur de ce bloc s'expliquent par le fait que nous manipulons un BufferGeometry brut dont chaque sommet doit être calculé individuellement sur les 3 axes (X, Y, Z). On utilise un "safeDelta" plafonné à 0.1. L'objectif est d'éviter que la physique ne "casse" ou n'explose si le navigateur lag ou si l'utilisateur change d'onglet (ce qui produirait un delta énorme au retour). Avant de gérer la déformation, on gère l'apparition du modèle global (scale et rotation). On utilise un "lerp" (Linear Interpolation) pour faire grandir la tête fluidement de 0 à 2, et la faire pivoter face caméra à chaque démarrage ou changement de personnage (ce qui permet une animation d'apparition sympathique).

   L'intention est de créer une immersion tactile. Si on tire sur le visage, on calcule la distance parcourue par la souris depuis la frame précédente. Concernant le son de l'étirement, plus on bouge vite, plus le volume monte et plus le "playbackRate" (l'accentuation du son) augmente. Si on s'arrête, le son s'estompe rapidement via un lerp.

   Le bloc définit les règles du jeu :
   En temps normal, le stiffness (ressort) est à 0. Les points bougent mais ne reviennent pas.
   Lorsque l'on reset (Barre Espace), le stiffness explose à 250.0 (tension extrême) et le damping (friction) diminue pour autoriser les rebonds (effet bouncy). On empêche la zone d'attraction (grabLocal) de s'éloigner à plus de 1.5 unité de son point d'origine. Sans ça, tirer la souris à l'autre bout de l'écran étirerait le visage de façon incontrôlable.

   Pour chaque sommet du maillage, on applique les lois de Newton :
   - Force de Rappel (Stiffness) : Pousse le point vers sa position d'origine (active uniquement au reset).
   - Force de la Souris : Si le point fait partie de la sélection (selectionMask), il est attiré vers la souris.
   
   On limite la vitesse (Clamp) car les points pourraient accumuler une vitesse infinie. On bride leur vitesse max à 3.0 avec la variable MAX_VELOCITY. On ajoute une écurité finale. Même avec beaucoup de vitesse, si un point dépasse une distance de 1.5 de son point d'origine, on le bloque mathématiquement et on tue sa vitesse. Si au moins un point a bougé (moved = true), on signale à Three.js de recalculer les normales et de renvoyer le nouveau maillage à la carte graphique (needsUpdate).
   */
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
        
        if (!isMuted && audio.current.stretch && targetWorldPos.current) {
            const dist = targetWorldPos.current.distanceTo(lastMousePos.current)
            const speed = dist / safeDelta
            
            if (speed > 0.5) {
                if (audio.current.stretch.paused) audio.current.stretch.play().catch(()=>{})
                audio.current.stretch.volume = Math.min(speed * 0.05, 0.6)
                audio.current.stretch.playbackRate = Math.max(0.8, Math.min(speed * 0.1, 2.0))
            } else {
                audio.current.stretch.volume = THREE.MathUtils.lerp(audio.current.stretch.volume, 0, 0.3)
                if (audio.current.stretch.volume < 0.01) audio.current.stretch.pause()
            }
            lastMousePos.current.copy(targetWorldPos.current)
        }
    }

    const { positions, original, velocities, count } = prepared
    const isReset = isResetting.current;
    
    const stiffness = isReset ? 250.0 : 0 
    const damping = isReset ? 0.85 : 0.9 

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

  /*
   L'intention globale de cette fonction est de "saisir" une portion du visage de façon intelligente et réaliste, en préparant les données dont la boucle physique (useFrame) aura besoin. On vérifie d'abord que l'action est bien un clic droit (e.button === 2). Ensuite, on crée un "dragPlane" : il s'agit d'une surface mathématique virtuelle et invisible, générée exactement au point d'impact et orientée face à la caméra. C'est sur ce mur invisible que les mouvements 2D de la souris seront traduits en coordonnées 3D.

   On convertit le point d'impact en coordonnées locales du modèle. Ensuite, on parcourt l'intégralité des positions originales (origin) du maillage. On calcule la distance (au carré, pour économiser les calculs de racines carrées) entre le clic et chaque sommet. Si un sommet se trouve dans un rayon donné (ici 2.0), il devient un "candidat" potentiel. Si on tirait sur tous les candidats, on risquerait d'embarquer la moitié de la tête (voire l'arrière du crâne).
   
   On trie donc la liste des candidats par distance (du plus proche au plus éloigné) et on limite la sélection absolue aux 150 sommets les plus proches (MAX_AFFECTED_VERTICES). Seuls ces points sont inscrits dans le "selectionMask" avec la valeur 1. Si l'on attirait bêtement les 150 points vers la coordonnée exacte de la souris, ils fusionneraient tous en un seul pixel (effet "boule de papier"). Pour éviter cela, on sauvegarde la distance exacte (l'offset X, Y, Z) entre chaque point et le curseur au moment T0 du clic. La physique utilisera cet offset pour tirer l'ensemble des points, déplaçant ainsi un bloc de chair qui respecte sa topologie d'origine.
   */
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