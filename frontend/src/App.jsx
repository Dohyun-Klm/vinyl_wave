import Header from './components/Header'
import Turntable from './components/Turntable'
import ControlPanel from './components/ControlPanel'
import './styles/vinyl-player.css'
import { useState } from 'react'

function App() {
  const [isPlaying, setIsPlaying] = useState(false)

  const handlePlayToggle = () => {
    setIsPlaying(prev => !prev)
  }

  return (
    <div id="app-root">
      {/* 상단 로고 */}
      <Header />

      {/* 중앙 턴테이블 */}
      <Turntable 
        isPlaying={isPlaying}
        onPlayToggle={handlePlayToggle}
      />

      {/* 재생 컨트롤 영역 */}
      <ControlPanel />
    </div>
  )
}

export default App
