'use client'

import { useRef, useState, useEffect, useCallback } from 'react'

// ============================================================
// 类型
// ============================================================
interface AnalyzeResult {
  scene: string
  mood: { primary: string; keywords: string[]; intensity: string }
  colors: { from: string; to: string; accent: string }
  songs: { title: string; artist: string }[]
  quotes: string[]
}

interface Props {
  result: AnalyzeResult
  selectedQuote: string
  selectedSongIndex: number
  photoPreview: string
  onQuoteChange: (q: string) => void
  quotes: string[]
  onClose: () => void
}

interface Particle {
  x: number; y: number; size: number; speed: number
  opacity: number; life: number; maxLife: number
}

// ============================================================
// 粒子系统
// ============================================================
function createParticles(count: number, width: number, height: number): Particle[] {
  return Array.from({ length: count }, () => ({
    x: Math.random() * width, y: Math.random() * height,
    size: 1.5 + Math.random() * 3, speed: 0.3 + Math.random() * 0.8,
    opacity: 0.3 + Math.random() * 0.6, life: Math.random(),
    maxLife: 0.6 + Math.random() * 0.4,
  }))
}

// ============================================================
// 情绪 → 环境音乐（Fallback）
// ============================================================
const MOOD_AUDIO: Record<string, { freq: number; chord: number[]; type: OscillatorType; tempo: number }> = {
  '伤感':   { freq: 293.66, chord: [220, 293.66, 349.23], type: 'sine', tempo: 0.8 },
  '温暖':   { freq: 261.63, chord: [261.63, 329.63, 392], type: 'sine', tempo: 1.0 },
  '孤独':   { freq: 220, chord: [220, 261.63], type: 'sine', tempo: 0.6 },
  '浪漫':   { freq: 329.63, chord: [261.63, 329.63, 392], type: 'triangle', tempo: 1.2 },
  '平静':   { freq: 196, chord: [196, 246.94, 293.66], type: 'sine', tempo: 0.5 },
  '兴奋':   { freq: 523.25, chord: [392, 523.25, 659.25], type: 'triangle', tempo: 1.5 },
  '治愈':   { freq: 349.23, chord: [261.63, 349.23, 440], type: 'sine', tempo: 0.9 },
  '自由':   { freq: 392, chord: [293.66, 392, 493.88], type: 'triangle', tempo: 1.1 },
  '怀旧':   { freq: 293.66, chord: [220, 293.66, 349.23], type: 'sine', tempo: 0.7 },
  '思考':   { freq: 220, chord: [196, 220], type: 'sine', tempo: 0.5 },
  '期待':   { freq: 329.63, chord: [261.63, 329.63, 440], type: 'triangle', tempo: 1.3 },
  '迷茫':   { freq: 261.63, chord: [220, 261.63], type: 'sine', tempo: 0.6 },
}

// ============================================================
// 主组件
// ============================================================
export default function VideoGenerator({
  result, selectedQuote, selectedSongIndex, photoPreview,
  onQuoteChange, quotes, onClose,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const previewCanvasRef = useRef<HTMLCanvasElement>(null)
  const imageRef = useRef<HTMLImageElement | null>(null)
  const [phase, setPhase] = useState<'preview' | 'recording' | 'done'>('preview')
  const [progress, setProgress] = useState(0)
  const [videoUrl, setVideoUrl] = useState('')
  const [usingRealAudio, setUsingRealAudio] = useState(false)

  const W = 1080; const H = 1920; const DURATION = 20; const FPS = 30
  const song = result.songs[selectedSongIndex]

  // ---- 加载图片 ----
  useEffect(() => {
    const img = new Image(); img.crossOrigin = 'anonymous'
    if (photoPreview) { img.src = photoPreview }
    else {
      const c = document.createElement('canvas'); c.width = W; c.height = H
      const ctx = c.getContext('2d')!
      const g = ctx.createLinearGradient(0, 0, W, H)
      g.addColorStop(0, result.colors.from); g.addColorStop(1, result.colors.to)
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
      ctx.font = '200px serif'; ctx.textAlign = 'center'
      ctx.fillText('🎵', W / 2, H / 2 + 50)
      img.src = c.toDataURL()
    }
    img.onload = () => { imageRef.current = img; startPreview() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoPreview])

  // ---- 渲染单帧 ----
  const renderFrame = useCallback((
    ctx: CanvasRenderingContext2D, t: number, particles: Particle[]
  ) => {
    const progress = Math.max(0, Math.min(1, t / DURATION))
    const img = imageRef.current; const quote = selectedQuote
    ctx.clearRect(0, 0, W, H)

    // ═══ 1. 背景 ═══
    const bg2 = ctx.createLinearGradient(0, 0, 0, H)
    bg2.addColorStop(0, result.colors.from); bg2.addColorStop(1, result.colors.to)
    ctx.fillStyle = bg2; ctx.fillRect(0, 0, W, H)

    // ═══ 2. 电影遮幅（letterbox）═══
    const BAR = 100
    ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, W, BAR)
    ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, H - BAR, W, BAR)

    // ═══ 3. 照片 Ken Burns ═══
    if (img) {
      const scale = 1.0 + progress * 0.06
      const offsetX = progress * 5; const offsetY = -progress * 8
      const imgAreaY = BAR + 20; const imgAreaH = H - BAR * 2 - 40
      const areaW = W - 80; const areaH = imgAreaH
      const areaRatio = areaW / areaH

      ctx.save()
      const imgRatio = img.width / img.height
      let dw: number, dh: number
      // 「contain」模式：完整显示图片，不裁剪
      if (imgRatio > areaRatio) {
        // 图片比区域更宽 → 按宽度适配
        dw = areaW * scale
        dh = dw / imgRatio
      } else {
        // 图片比区域更高（竖屏照片）→ 按高度适配
        dh = areaH * scale
        dw = dh * imgRatio
      }
      // 居中放置
      const dx = (W - dw) / 2 - offsetX
      const dy = imgAreaY + (areaH - dh) / 2 - offsetY
      ctx.drawImage(img, dx, dy, dw, dh)

      // 底部遮罩（文字可读性）
      const gradH = areaH * 0.55
      const btGrad = ctx.createLinearGradient(0, imgAreaY + areaH - gradH, 0, imgAreaY + areaH)
      btGrad.addColorStop(0, 'transparent')
      btGrad.addColorStop(0.5, 'rgba(10,10,10,0.6)')
      btGrad.addColorStop(1, 'rgba(10,10,10,0.95)')
      ctx.fillStyle = btGrad; ctx.fillRect(30, imgAreaY + areaH - gradH, areaW, gradH)

      ctx.restore()
    }

    // ═══ 4. 灰尘微粒 ═══
    for (const p of particles) {
      p.y -= p.speed; p.life += 1 / (FPS * p.maxLife)
      if (p.life > 1) { p.y = H * 0.85; p.x = Math.random() * W; p.life = 0 }
      const a = p.life < 0.15 ? p.life / 0.15 * p.opacity
        : p.life > 0.85 ? (1 - p.life) / 0.15 * p.opacity : p.opacity
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(255,255,255,${a * 0.45})`; ctx.fill()
    }

    // ═══ 5. 光泄漏（偶发暖光扫过）═══
    const leakP = (t * 0.25) % 1
    if (leakP > 0.88 && leakP < 0.96) {
      const la = (leakP - 0.88) / 0.04
      const la2 = la < 0.5 ? la * 2 * 0.04 : (1 - la) * 2 * 0.04
      const lk = ctx.createLinearGradient(0, 0, W * 0.35, H)
      lk.addColorStop(0, `rgba(255,210,160,${la2})`); lk.addColorStop(1, 'transparent')
      ctx.fillStyle = lk; ctx.fillRect(0, 0, W, H)
    }

    // ═══ 6. 晕影 vignette ═══
    const vig = ctx.createRadialGradient(W/2, H/2, H*0.45, W/2, H/2, H*0.85)
    vig.addColorStop(0, 'transparent'); vig.addColorStop(1, 'rgba(0,0,0,0.5)')
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H)

    // ═══ 7. 语录 — 电影级排版 ═══
    if (quote) {
      const alpha = Math.min(1, Math.max(0, (t - 0.8) / 0.6))
      ctx.save(); ctx.globalAlpha = alpha
      const qy = H - BAR - 145; const maxW = W - 120

      // 左引号
      ctx.font = '120px Georgia,"Times New Roman",serif'
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.textAlign = 'left'
      ctx.fillText('"', 50, qy - 20)

      ctx.font = 'bold 48px "PingFang SC","Noto Serif SC","Microsoft YaHei",sans-serif'
      ctx.textAlign = 'center'
      ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 2
      ctx.fillStyle = '#ffffff'
      const lines = wrapText2(ctx, quote, maxW)
      const lh = 60
      const sy2 = qy - ((lines.length - 1) * lh) / 2
      lines.forEach((ln, i) => ctx.fillText(ln, W / 2, sy2 + i * lh))

      // 右引号
      const ly = sy2 + (lines.length - 1) * lh
      const lw2 = ctx.measureText(lines[lines.length - 1]).width
      ctx.font = '120px Georgia,"Times New Roman",serif'
      ctx.fillText('"', W / 2 + lw2 / 2 + 10, ly - 20)
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0
      ctx.restore()
    }

    // ═══ 8. 歌曲信息 — 电影字幕风 ═══
    if (song) {
      const alpha = Math.min(1, Math.max(0, (t - 1.5) / 0.5))
      ctx.save(); ctx.globalAlpha = alpha
      const sy3 = H - BAR - 40
      ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(W*0.3, sy3-16); ctx.lineTo(W*0.7, sy3-16); ctx.stroke()
      ctx.font = 'bold 34px "PingFang SC","Microsoft YaHei",sans-serif'
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff'
      ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 6
      ctx.fillText(`🎵 ${song.title}`, W/2, sy3+18); ctx.shadowBlur = 0
      ctx.font = '22px "PingFang SC","Microsoft YaHei",sans-serif'
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillText(song.artist, W/2, sy3+50)
      ctx.restore()
    }

    // ═══ 9. 水印 ═══
    ctx.font = '20px "PingFang SC","Microsoft YaHei",sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.textAlign = 'left'
    ctx.fillText('#BGM人生', 50, BAR + 36)
    ctx.textAlign = 'right'
    ctx.fillText(result.mood.keywords.slice(0,2).map(k=>`#${k}`).join(' '), W-50, BAR+36)

    // ═══ 10. 淡入淡出 ═══
    if (t < 0.4) { ctx.fillStyle=`rgba(0,0,0,${1-t/0.4})`; ctx.fillRect(0,0,W,H) }
    else if (t > DURATION-0.6) { ctx.fillStyle=`rgba(0,0,0,${(t-DURATION+0.6)/0.6})`; ctx.fillRect(0,0,W,H) }
  }, [result, selectedQuote, song])

  function wrapText2(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
    const lines: string[] = []; let cur = ''
    for (const c of text) {
      if (ctx.measureText(cur + c).width > maxW && cur.length > 0) { lines.push(cur); cur = c }
      else cur += c
    }
    if (cur) lines.push(cur)
    return lines
  }

  // ---- 预览 ----
  const startPreview = useCallback(() => {
    const c = previewCanvasRef.current; if (!c) return
    c.width = W; c.height = H
    const ctx = c.getContext('2d')!; const ps = createParticles(30, W, H)
    const st = performance.now()
    requestAnimationFrame(function loop() {
      renderFrame(ctx, ((performance.now() - st) / 1000) % DURATION, ps)
      requestAnimationFrame(loop)
    })
  }, [renderFrame])

  // ---- 导出视频（带音频）----
  const handleExport = useCallback(async () => {
    const canvas = canvasRef.current; if (!canvas) return
    canvas.width = W; canvas.height = H
    setPhase('recording')

    // 视频流
    const videoStream = canvas.captureStream(FPS)

    // 音频流：先尝试获取真实歌曲预览
    let audioStream: MediaStream
    let realAudio = false
    try {
      const res = await fetch(`/api/song-audio?title=${encodeURIComponent(song?.title || '')}&artist=${encodeURIComponent(song?.artist || '')}`)
      const data = await res.json()

      if (data.success && data.audioBase64) {
        const audioCtx = new AudioContext()
        const dest = audioCtx.createMediaStreamDestination()
        const bytes = Uint8Array.from(atob(data.audioBase64), c => c.charCodeAt(0))
        const audioBuffer = await audioCtx.decodeAudioData(bytes.buffer)
        const source = audioCtx.createBufferSource(); source.buffer = audioBuffer

        const gain = audioCtx.createGain()
        gain.gain.setValueAtTime(0, audioCtx.currentTime)
        gain.gain.linearRampToValueAtTime(0.25, audioCtx.currentTime + 0.3)
        gain.gain.linearRampToValueAtTime(0.25, audioCtx.currentTime + DURATION - 0.5)
        gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + DURATION)

        source.connect(gain); gain.connect(dest)
        source.start(audioCtx.currentTime); source.stop(audioCtx.currentTime + DURATION)
        audioStream = dest.stream
        realAudio = true
        setUsingRealAudio(true)
      } else {
        // Fallback：环境音乐
        audioStream = createAmbientStreamLocal(result.mood.primary)
        setUsingRealAudio(false)
      }
    } catch {
      audioStream = createAmbientStreamLocal(result.mood.primary)
      setUsingRealAudio(false)
    }

    // 合并音视频
    const combined = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...audioStream.getAudioTracks(),
    ])

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus' : 'video/webm'
    const recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 8000000 })
    const chunks: Blob[] = []
    recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data) }
    const done = new Promise<Blob>(r => { recorder.onstop = () => r(new Blob(chunks, { type: mimeType })) })
    recorder.start()

    // 渲染帧
    const ctx = canvas.getContext('2d')!; const ps = createParticles(30, W, H)
    const total = DURATION * FPS; const fd = 1000 / FPS
    for (let f = 0; f < total; f++) {
      renderFrame(ctx, f / FPS, ps)
      setProgress(Math.round((f / total) * 100))
      const dl = performance.now() + fd
      while (performance.now() < dl) { await new Promise(r => setTimeout(r, 1)) }
    }
    recorder.stop()
    const blob = await done; const url = URL.createObjectURL(blob)
    setVideoUrl(url); setPhase('done')

    // 下载
    const a = document.createElement('a'); a.href = url
    a.download = `BGM人生_${song?.title || result.scene}_${Date.now()}.webm`; a.click()
  }, [renderFrame, result, song])

  // ---- 文案复制 ----
  const handleCopy = () => {
    const text = `${selectedQuote}\n\n🎵 ${song?.title} — ${song?.artist}\n#BGM人生 ${result.mood.keywords.map(k => `#${k}`).join(' ')}`
    navigator.clipboard.writeText(text).then(() => alert('✅ 文案已复制！\n\n📱 打开抖音 → 发布 → 粘贴文案 → 选视频 → 发布！'))
  }

  // ---- 抖音/微信跳转 ----
  const openDouyin = () => {
    // 尝试唤起抖音 App
    window.open('snssdk1128://', '_self')
    setTimeout(() => window.open('https://www.douyin.com/', '_blank'), 500)
    alert('📱 发布指南：\n\n1. 打开抖音 → 点击 + 发布\n2. 选择刚才下载的视频\n3. 搜索BGM：' + (song?.title || '') + '（直接在抖音搜，或在汽水音乐App找，已同步到抖音音乐库）\n4. 粘贴文案（已复制）→ 发布！')
  }

  const openWechat = () => {
    window.open('weixin://', '_self')
    setTimeout(() => alert('💚 1. 打开微信 → 我 → 状态\n2. 点击背景图 → 从相册选择卡片\n3. 粘贴语录 → 设置状态！'), 500)
  }

  // ============================================================
  // UI
  // ============================================================
  return (
    <div className="fixed inset-0 z-50 flex flex-col animate-fade-in"
      style={{ background: 'rgba(250,245,255,0.97)', backdropFilter: 'blur(20px)' }}>
      {/* 顶栏 */}
      <div className="flex items-center justify-between p-5">
        <button onClick={onClose} className="px-5 py-2.5 rounded-full font-bold text-sm bg-white/90 border-2 border-purple-200 text-purple-400 hover:shadow-md transition-all active:scale-95">← 返回</button>
        <span className="text-sm font-extrabold" style={{ color: '#7c6ba0' }}>
          {phase === 'preview' ? '👀 预览' : phase === 'recording' ? `🎬 ${progress}%` : '✅ 完成'}
        </span>
        <div className="w-16" />
      </div>

      {/* 预览区 */}
      <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
        <canvas ref={previewCanvasRef} className={`max-h-full rounded-3xl ${phase !== 'preview' ? 'hidden' : ''}`}
          style={{ maxHeight: '60vh', boxShadow: '0 20px 60px rgba(168,85,247,0.2)' }} />
        <canvas ref={canvasRef} className="hidden" />

        {phase === 'recording' && (
          <div className="text-center animate-bounce-in">
            <div className="text-6xl mb-4 animate-spin-bounce">🎬</div>
            <p className="font-extrabold text-lg" style={{ color: '#2d1b69' }}>正在生成视频...</p>
            <p className="font-bold text-sm mt-1" style={{ color: '#a78bfa' }}>{progress}%</p>
            {usingRealAudio && <p className="text-xs mt-2" style={{ color: '#22c55e' }}>🎵 使用歌曲: {song?.title}</p>}
          </div>
        )}

        {phase === 'done' && videoUrl && (
          <video src={videoUrl} controls autoPlay loop className="max-h-full rounded-3xl"
            style={{ maxHeight: '60vh', boxShadow: '0 20px 60px rgba(236,72,153,0.25)' }} />
        )}
      </div>

      {/* 底部操作 */}
      <div className="p-5 space-y-3" style={{ background: 'linear-gradient(to top, rgba(255,255,255,0.95), transparent)' }}>
        {phase === 'preview' && (
          <>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {quotes.map((q, i) => (
                <button key={i} onClick={() => onQuoteChange(q)}
                  className={`shrink-0 px-5 py-2.5 rounded-full text-xs font-bold transition-all ${selectedQuote === q ? 'bg-pink-50 text-pink-500 border-2 border-pink-300 shadow-md' : 'bg-white/70 text-purple-300 border-2 border-purple-100'}`}>
                  {q.length > 12 ? q.slice(0, 12) + '...' : q}
                </button>
              ))}
            </div>
            <button onClick={handleExport}
              className="w-full py-4 rounded-full font-extrabold text-base text-white transition-all hover:scale-[1.02] active:scale-95"
              style={{ background: 'linear-gradient(135deg, #a855f7, #ec4899)', boxShadow: '0 8px 32px rgba(168,85,247,0.35)' }}>
              🎬 生成视频 + 下载
            </button>
          </>
        )}

        {phase === 'done' && (
          <div className="space-y-3">
            {/* 抖音发布 */}
            <button onClick={openDouyin}
              className="w-full py-4 rounded-full font-extrabold text-base text-white transition-all hover:scale-[1.02] active:scale-95 flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(135deg, #000000, #333333)', boxShadow: '0 4px 16px rgba(0,0,0,0.3)' }}>
              🎵 打开抖音发布
            </button>
            {/* 重新下载视频 */}
            {videoUrl && (
              <a href={videoUrl} download={`BGM人生_${song?.title || 'video'}.webm`}
                className="block w-full py-3.5 rounded-full font-bold text-sm text-center text-purple-500 bg-purple-50 border-2 border-purple-200 hover:bg-purple-100 transition-all active:scale-95">
                📥 重新下载视频（20秒）
              </a>
            )}
            {/* 下载照片 */}
            {photoPreview && (
              <a href={photoPreview} download="BGM人生_照片.jpg"
                className="block w-full py-3.5 rounded-full font-bold text-sm text-center text-pink-500 bg-pink-50 border-2 border-pink-200 hover:bg-pink-100 transition-all active:scale-95">
                🖼️ 下载原照片
              </a>
            )}
            {/* 复制文案 */}
            <button onClick={handleCopy}
              className="w-full py-3.5 rounded-full font-bold text-sm text-pink-500 bg-pink-50 border-2 border-pink-200 hover:bg-pink-100 transition-all active:scale-95">
              📋 复制文案（发抖音）
            </button>
            {/* 微信状态 */}
            <button onClick={openWechat}
              className="w-full py-3.5 rounded-full font-bold text-sm text-green-600 bg-green-50 border-2 border-green-200 hover:bg-green-100 transition-all active:scale-95">
              💚 保存图片 · 设微信状态
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================
// 环境音乐生成（fallback）
// ============================================================
function createAmbientStreamLocal(mood: string): MediaStream {
  const ctx = new AudioContext()
  const dest = ctx.createMediaStreamDestination()
  const master = ctx.createGain(); master.gain.value = 0.06; master.connect(dest)
  const audio = MOOD_AUDIO[mood] || MOOD_AUDIO['温暖']
  const now = ctx.currentTime
  audio.chord.forEach((freq, i) => {
    const o = ctx.createOscillator(); const g = ctx.createGain()
    o.type = audio.type; o.frequency.value = freq; o.detune.value = i * 3 - 3
    g.gain.setTargetAtTime(1 / audio.chord.length, now + 0.3, 0.5)
    g.gain.setTargetAtTime(0, now + 20 - 0.5, 0.3)
    o.connect(g); g.connect(master); o.start(now); o.stop(now + 20.5)
  })
  return dest.stream
}
