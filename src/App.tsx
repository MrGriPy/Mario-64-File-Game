import React, { Suspense, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import Scene from './components/Scene'

export default function App() {
  /*
   L'intention ici est de centraliser l'état du jeu au plus haut niveau pour que l'interface HTML et la scène 3D soient synchronisées. On gère le statut du son (isMuted), le personnage actuellement affiché (currentCharacter) et si l'utilisateur a passé l'écran d'accueil (gameStarted).
   */
  const [isMuted, setIsMuted] = useState(false)
  const [currentCharacter, setCurrentCharacter] = useState<'mario' | 'luigi'>('mario')
  const [gameStarted, setGameStarted] = useState(false)
  const elasticity = 0.7

  return (
    <div className="app-root">
      {/*
       Le Canvas est le conteneur principal de React Three Fiber. L'attribut onContextMenu empêche l'apparition du menu contextuel du navigateur lorsqu'on fait un clic droit, permettant d'utiliser le clic droit exclusivement pour étirer le visage.
       */}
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

      {/*
       Cet écran permet présenter de le jeu et, surtout, de forcer une interaction utilisateur (le clic sur le bouton "JOUER"). Les navigateurs modernes bloquent l'audio automatique. Ce clic donne l'autorisation au navigateur de jouer la musique et les effets sonores sur l'écran de jeu suivant.
       */}
      {!gameStarted && (
        <div className="start-screen" style={{
          position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          backgroundColor: 'transparent', 
          zIndex: 10
        }}>
          <h1 style={{ 
            margin: '0 0 30px 0',
            fontSize: '42px',
            fontWeight: 600,
            color: '#ffce00',
            textTransform: 'uppercase',
            letterSpacing: '1px',
            textShadow: '2px 2px 0px #b84a00',
            lineHeight: 1.2,
            textAlign: 'center'
          }}>
            Super Mario 64 - File Select Game
          </h1>
          
          <button 
            onClick={() => setGameStarted(true)}
            style={{
              fontSize: '2rem', padding: '20px 50px', 
              cursor: 'pointer', background: '#e60012', color: 'white', 
              boxShadow: '0 4px 8px rgba(0,0,0,0.3)',
              border: '4px solid white', borderRadius: '50px', fontWeight: 'bold'
            }}
          >
            JOUER
          </button>
        </div>
      )}

      {/*
       Cette section s'affiche une fois le jeu lancé. Elle contient les instructions et les contrôles permettant de changer de personnage ou de couper le son.
       */}
      {gameStarted && (
        <div className="overlay">
          
          <div className="controls" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            
            <p className="hint" style={{ marginTop: '5px' }}>
              <h1>Comment jouer ?</h1>
              Clic Gauche maintenu pour pivoter la tête.<br />
              Clic Droit maintenu pour étirer le visage.<br />
              Barre Espace pressée pour réinitialiser.
            </p>

            {/*
             L'intention ici est de rendre le personnage actif visuellement évident. Le bouton du personnage sélectionné prend sa couleur emblématique (rouge ou vert) avec une bordure blanche, tandis que l'autre devient gris, simulant un état inactif.
             */}
            <div style={{ display: 'flex', gap: '10px' }}>
              <button 
                onClick={() => setCurrentCharacter('mario')} 
                style={{
                  width: '120px',
                  padding: '10px 16px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  backgroundColor: currentCharacter === 'mario' ? '#e60012' : '#555',
                  color: currentCharacter === 'mario' ? 'white' : '#ccc',
                  border: currentCharacter === 'mario' ? '2px solid white' : '2px solid transparent',
                  borderRadius: '8px',
                  transition: 'all 0.2s ease-in-out',
                  textAlign: 'center'
                }}
              >
                Mario
              </button>

              <button 
                onClick={() => setCurrentCharacter('luigi')} 
                style={{
                  width: '120px',
                  padding: '10px 16px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  backgroundColor: currentCharacter === 'luigi' ? '#43b047' : '#555',
                  color: currentCharacter === 'luigi' ? 'white' : '#ccc',
                  border: currentCharacter === 'luigi' ? '2px solid white' : '2px solid transparent',
                  borderRadius: '8px',
                  transition: 'all 0.2s ease-in-out',
                  textAlign: 'center'
                }}
              >
                Luigi
              </button>
            </div>

            <button 
              onClick={() => setIsMuted((v) => !v)} 
              style={{ 
                padding: '8px 16px', 
                cursor: 'pointer', 
                borderRadius: '8px',
                width: 'fit-content' 
              }}
            >
              {isMuted ? 'Unmute' : 'Mute'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}