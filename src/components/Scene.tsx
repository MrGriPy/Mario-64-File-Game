import React from 'react'
import { OrbitControls } from '@react-three/drei'
import ElasticHead from './ElasticHead'

type Props = {
  currentCharacter?: 'mario' | 'luigi'
  isMuted?: boolean
  elasticity?: number
  gameStarted?: boolean
}

export default function Scene({ currentCharacter = 'mario', isMuted = false, elasticity = 0.7, gameStarted = false }: Props) {
  const modelPath = `/models/${currentCharacter}_head/mariohead.obj`

  return (
    <>
      <ambientLight intensity={0.8} />
      <directionalLight position={[5, 5, 5]} intensity={1} />
      
      <ElasticHead 
        key={currentCharacter} // <--- CETTE LIGNE EST OBLIGATOIRE
        modelPath={modelPath} 
        character={currentCharacter}
        isMuted={isMuted} 
        elasticity={elasticity} 
        gameStarted={gameStarted}
      />
      
      <OrbitControls enablePan={false} enableZoom={false} makeDefault />
    </>
  )
}