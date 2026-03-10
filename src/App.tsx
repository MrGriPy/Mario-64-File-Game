import React, { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import Scene from './components/Scene'

export default function App() {
  const [isMuted, setIsMuted] = useState(false)
  const [currentCharacter, setCurrentCharacter] = useState<'mario' | 'luigi'>('mario')
  const [gameStarted, setGameStarted] = useState(false)
  const elasticity = 0.7

  return (
    <div className="app-root">
      {/* MODIFICATION ICI : Caméra reculée à 20 */}
      <Canvas camera={{ position: [0, 0, 20], fov: 50 }} onContextMenu={(e) => e.preventDefault()}>
          <Suspense fallback={null}>
            <Scene
              currentCharacter={currentCharacter}
              isMuted={isMuted}
              elasticity={elasticity}
              gameStarted={gameStarted}
            />
          </Suspense>
      </Canvas>

      {/* ÉCRAN D'ACCUEIL */}
      {!gameStarted && (
        <div className="start-screen" style={{
          position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          // MODIFICATION ICI : Fond transparent pour voir la scène derrière
          backgroundColor: 'transparent', 
          zIndex: 10
        }}>
          <button 
            onClick={() => setGameStarted(true)}
            style={{
              fontSize: '2rem', padding: '20px 50px', 
              cursor: 'pointer', background: '#e60012', color: 'white', 
              // Ajout d'une petite ombre pour que le bouton ressorte mieux sur le fond bleu
              boxShadow: '0 4px 8px rgba(0,0,0,0.3)',
              border: '4px solid white', borderRadius: '50px', fontWeight: 'bold'
            }}
          >
            JOUER
          </button>
        </div>
      )}

      {/* INTERFACE DE JEU */}
      {gameStarted && (
        <div className="overlay">
          <h1>Mario 64 - File Game</h1>
          <div className="controls">
            <button onClick={() => setIsMuted((v) => !v)}>{isMuted ? 'Unmute' : 'Mute'}</button>
            <button onClick={() => setCurrentCharacter((c) => (c === 'mario' ? 'luigi' : 'mario'))} style={{marginLeft:8}}>
              {currentCharacter === 'mario' ? 'Mario' : 'Luigi'}
            </button>
            <p className="hint">Clic Gauche maintenu pour pivoter la tête.<br />Clic Droit maintenu pour étirer le visage.<br />Barre Espace pressée pour réinitialiser.</p>
          </div>
        </div>
      )}
    </div>
  )
}