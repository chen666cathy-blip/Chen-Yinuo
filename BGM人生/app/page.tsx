'use client'

import { useState, useRef, useCallback } from 'react'
import { toPng } from 'html-to-image'
import VideoGenerator from '@/components/VideoGenerator'

// ============================================================
// 类型
// ============================================================
type InputMode = 'photo' | 'text'
type MusicPref = 'auto' | 'chinese' | 'western' | 'kpop' | 'japanese' | 'classical' | 'any'
type QuoteStyle = 'auto' | 'healing' | 'painful' | 'motivational' | 'romantic' | 'wisdom' | 'daily'

interface Song {
  title: string; artist: string; album: string; year: string
  reason: string; bestLine: string
  searchLinks: { qishui: string; douyin: string; netease: string; qq: string; spotify: string }
}

interface AnalyzeResult {
  scene: string
  mood: { primary: string; keywords: string[]; intensity: string }
  colors: { from: string; to: string; accent: string }
  songs: Song[]
  quotes: string[]
}

// ============================================================
// 浮动 Emoji（模拟物理感的装饰元素）
// ============================================================
const FLOATIES = ['🎵','🎶','🎧','💿','🎹','🎼','✨','🫧','🎀','💜','🌸','🎤','🪩','🎸']

function Floaty({ emoji, style, className }: { emoji: string; style: React.CSSProperties; className: string }) {
  return (
    <span className={`pointer-events-none select-none absolute text-2xl sm:text-3xl opacity-40 ${className}`}
      style={style}>
      {emoji}
    </span>
  )
}

// ============================================================
// 常量
// ============================================================
const MUSIC_PREFS: { value: MusicPref; label: string; emoji: string }[] = [
  { value: 'auto', label: '交给AI', emoji: '🤖' },
  { value: 'chinese', label: '华语', emoji: '🎤' },
  { value: 'western', label: '欧美', emoji: '🎸' },
  { value: 'kpop', label: 'K-Pop', emoji: '🎹' },
  { value: 'japanese', label: '日系', emoji: '🗼' },
  { value: 'classical', label: '纯音', emoji: '🎼' },
  { value: 'any', label: '混搭', emoji: '🎲' },
]

const QUOTE_STYLES: { value: QuoteStyle; label: string; emoji: string }[] = [
  { value: 'auto', label: 'AI匹配', emoji: '✨' },
  { value: 'healing', label: '治愈', emoji: '🌿' },
  { value: 'painful', label: '扎心', emoji: '💔' },
  { value: 'motivational', label: '励志', emoji: '🔥' },
  { value: 'romantic', label: '浪漫', emoji: '🌹' },
  { value: 'wisdom', label: '感悟', emoji: '🤔' },
  { value: 'daily', label: '日常', emoji: '😌' },
]

// ============================================================
// 工具
// ============================================================
function compressImage(file: File, maxWidth = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement('canvas')
        let { width, height } = img
        if (width > maxWidth) { height = (height * maxWidth) / width; width = maxWidth }
        canvas.width = width; canvas.height = height
        canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', 0.85).split(',')[1])
      }
      img.onerror = reject
      img.src = reader.result as string
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function moodEmoji(primary: string): string {
  const map: Record<string, string> = {
    '孤独': '🌙','浪漫': '💕','温暖': '☀️','伤感': '🌧️','平静': '🌿',
    '兴奋': '🎉','怀旧': '📻','治愈': '🫂','自由': '🕊️','迷茫': '🌫️','思考': '💭','期待': '✨',
  }
  for (const [k, v] of Object.entries(map)) { if (primary.includes(k) || k.includes(primary)) return v }
  return '🎵'
}

// ============================================================
// 主页面
// ============================================================
export default function HomePage() {
  const [mode, setMode] = useState<InputMode>('photo')
  const [musicPref, setMusicPref] = useState<MusicPref>('auto')
  const [quoteStyle, setQuoteStyle] = useState<QuoteStyle>('auto')
  const [photoPreview, setPhotoPreview] = useState('')
  const [photoBase64, setPhotoBase64] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<AnalyzeResult | null>(null)
  const [selectedQuote, setSelectedQuote] = useState('')
  const [selectedSongIndex, setSelectedSongIndex] = useState(0)
  const [showCard, setShowCard] = useState(false)
  const [showVideo, setShowVideo] = useState(false)

  // ---- 点击涟漪 ----
  const handleRipple = useCallback((e: React.MouseEvent) => {
    const ripple = document.createElement('div')
    ripple.className = 'ripple'
    ripple.style.left = `${e.clientX - 15}px`
    ripple.style.top = `${e.clientY - 15}px`
    ripple.style.width = '30px'; ripple.style.height = '30px'
    document.body.appendChild(ripple)
    ripple.onanimationend = () => ripple.remove()
  }, [])

  // ---- 照片上传 ----
  const handlePhotoSelect = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) { setError('请选择图片文件'); return }
    setError(''); setPhotoPreview(URL.createObjectURL(file))
    try { setPhotoBase64(await compressImage(file)) } catch { setError('图片处理失败') }
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) handlePhotoSelect(f)
  }, [handlePhotoSelect])

  // ---- 提交分析 ----
  const handleAnalyze = async () => {
    setError(''); setResult(null); setShowCard(false); setShowVideo(false)
    if (mode === 'photo' && !photoBase64) { setError('请先选择一张照片 📷'); return }
    if (mode === 'text' && !text.trim()) { setError('写一句话描述你的心情'); return }
    setLoading(true)
    try {
      const res = await fetch('/api/analyze', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: mode, content: mode === 'photo' ? photoBase64 : text.trim(), preference: musicPref, quoteStyle }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '分析失败')
      setResult(data)
      if (data.quotes?.length > 0) setSelectedQuote(data.quotes[0])
    } catch (err: any) { setError(err.message || '网络错误') }
    finally { setLoading(false) }
  }

  // ============================================================
  // UI
  // ============================================================
  return (
    <main className="min-h-screen relative" onClick={handleRipple}>
      {/* ---- 浮动装饰 ---- */}
      {FLOATIES.map((e, i) => (
        <Floaty key={i} emoji={e}
          className={['float-a','float-b','float-c'][i % 3]}
          style={{
            left: `${8 + (i * 13) % 84}%`,
            top: `${5 + (i * 17) % 88}%`,
            animationDelay: `${i * 0.7}s`,
            fontSize: `${1.2 + (i % 3) * 0.8}rem`,
          }} />
      ))}

      <div className="mx-auto max-w-2xl px-5 py-10 pb-32">

        {/* ======== 标题区（chunky typography × raw） ======== */}
        <header className="mb-10 text-center animate-slide-up">
          <h1 className="text-6xl sm:text-8xl font-black tracking-tighter mb-2 select-none"
            style={{ color: 'var(--ink)', letterSpacing: '-0.03em' }}>
            BGM<span style={{ color: '#a855f7' }}>人生</span>
          </h1>
          <p className="text-base sm:text-lg font-medium opacity-50">
            给你的此刻配上一首最搭的歌
          </p>
          {/* 交互彩蛋：点击标题 */}
          <p className="text-xs opacity-25 mt-1 select-none">↑ 点标题试试 ↑</p>
        </header>

        {/* ======== 模式切换（大块按钮） ======== */}
        <div className="flex gap-3 mb-8 animate-slide-up stagger-1">
          {(['photo','text'] as InputMode[]).map(m => {
            const active = mode === m
            return (
              <button key={m} onClick={() => { setMode(m); setError('') }}
                className={`flex-1 py-5 font-bold text-lg transition-all btn-bounce
                  ${active ? 'bg-white border-2 border-purple-400 text-purple-600 shadow-[4px_6px_0_rgba(168,85,247,0.3)]' : 'bg-white/50 border-2 border-transparent text-purple-300 hover:bg-white/80'}`}
                style={{ borderRadius: '4px 20px 4px 20px' }}>
                {m === 'photo' ? '📷 拍张照' : '✍️ 写句话'}
              </button>
            )
          })}
        </div>

        {/* ======== 偏好（小标签云） ======== */}
        <div className="flex flex-wrap gap-2 mb-5 animate-slide-up stagger-2">
          <span className="text-xs font-bold opacity-30 self-center mr-1">🎧</span>
          {MUSIC_PREFS.map(p => (
            <button key={p.value} onClick={() => setMusicPref(p.value)}
              className={`px-4 py-2 text-sm font-bold transition-all btn-bounce
                ${musicPref === p.value
                  ? 'bg-purple-100 text-purple-700 border-2 border-purple-400'
                  : 'bg-white/60 text-purple-300 border-2 border-transparent hover:bg-white'}`}
              style={{ borderRadius: '20px 4px 20px 4px' }}>
              {p.emoji}{p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 mb-8 animate-slide-up stagger-3">
          <span className="text-xs font-bold opacity-30 self-center mr-1">💬</span>
          {QUOTE_STYLES.map(q => (
            <button key={q.value} onClick={() => setQuoteStyle(q.value)}
              className={`px-4 py-2 text-sm font-bold transition-all btn-bounce
                ${quoteStyle === q.value
                  ? 'bg-pink-100 text-pink-700 border-2 border-pink-400'
                  : 'bg-white/60 text-purple-300 border-2 border-transparent hover:bg-white'}`}
              style={{ borderRadius: '4px 20px 4px 20px' }}>
              {q.emoji}{q.label}
            </button>
          ))}
        </div>

        {/* ======== 输入区 ======== */}
        <div className="mb-6 animate-slide-up stagger-4">
          {mode === 'photo' ? (
            <div onDrop={handleDrop} onDragOver={e => e.preventDefault()}
              onClick={() => fileInputRef.current?.click()}
              className="card-raw relative aspect-[4/3] flex flex-col items-center justify-center cursor-pointer overflow-hidden group"
              style={{ borderRadius: '8px 32px 8px 32px' }}>
              {photoPreview ? (
                <>
                  <img src={photoPreview} alt="" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  <div className="absolute bottom-4 flex gap-2">
                    <span className="px-4 py-2 bg-white/90 text-xs font-bold text-purple-500"
                      style={{ borderRadius: '20px 4px 20px 4px' }}>🔄 换照片</span>
                    <a href={photoPreview} download="BGM人生_照片.jpg" onClick={e => e.stopPropagation()}
                      className="px-4 py-2 bg-white/90 text-xs font-bold text-pink-500 hover:bg-pink-50 transition-all"
                      style={{ borderRadius: '4px 20px 4px 20px' }}>💾 下载</a>
                  </div>
                </>
              ) : (
                <div className="text-center p-8">
                  <div className="text-6xl mb-4 float-b">📸</div>
                  <p className="font-bold text-purple-400 text-lg">点击或拖拽上传照片</p>
                  <p className="text-sm opacity-40 mt-1">支持 JPG / PNG，自动压缩</p>
                </div>
              )}
              <input ref={fileInputRef} type="file" accept="image/*" onChange={e => { const f = e.target.files?.[0]; if (f) handlePhotoSelect(f) }} className="hidden" />
            </div>
          ) : (
            <textarea value={text} onChange={e => setText(e.target.value)}
              placeholder={`描述你的此刻...\n\n比如：深夜一个人走在雨中 🌧️`}
              maxLength={200} rows={4}
              className="w-full bg-white border-2 border-purple-100 p-5 text-lg font-medium resize-none
                focus:outline-none focus:border-purple-400 transition-colors placeholder:text-purple-300"
              style={{ borderRadius: '8px 32px 8px 32px' }} />
          )}
        </div>

        {/* ======== 分析按钮 ======== */}
        <button onClick={handleAnalyze} disabled={loading}
          className="w-full py-5 font-black text-xl text-white transition-all btn-bounce
            hover:shadow-[0_8px_0_rgba(168,85,247,0.4)] active:shadow-none active:translate-y-1"
          style={{
            borderRadius: '4px 32px 4px 32px',
            background: 'linear-gradient(135deg, #a855f7 0%, #ec4899 100%)',
            boxShadow: loading ? 'none' : '0 4px 0 rgba(168,85,247,0.3)',
            opacity: loading ? 0.7 : 1,
          }}>
          {loading ? '⏳ 正在感受你的世界...' : '🎵 给此刻配一首BGM'}
        </button>

        {error && (
          <div className="mt-4 p-5 bg-red-50 border-2 border-red-200 text-red-500 font-bold text-center"
            style={{ borderRadius: '20px 4px 20px 4px' }}>
            {error}
          </div>
        )}

        {/* ================================================================ */}
        {/*                         结果展示                                  */}
        {/* ================================================================ */}
        {result && !showVideo && (
          <div className="mt-8 space-y-6 animate-fade-in">

            {/* ---- 情绪头 ---- */}
            <div className="text-center animate-slide-up">
              <span className="text-7xl block mb-3 float-c">{moodEmoji(result.mood.primary)}</span>
              <h2 className="text-4xl font-black tracking-tight"
                style={{
                  background: `linear-gradient(135deg, ${result.colors.from}, ${result.colors.to})`,
                  WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                }}>
                {result.scene}
              </h2>
              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {result.mood.keywords.map(kw => (
                  <span key={kw} className="px-3 py-1 text-xs font-bold bg-white border-2 border-purple-200 text-purple-500"
                    style={{ borderRadius: '20px 4px 20px 4px' }}>{kw}</span>
                ))}
              </div>
            </div>

            {/* ---- 歌曲列表（可点击选中，有拖拽感）---- */}
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider opacity-30 mb-3 px-1">
                🎧 选一首你喜欢的歌
              </h3>
              <div className="space-y-3">
                {result.songs.map((song, i) => (
                  <div key={i} onClick={() => setSelectedSongIndex(i)}
                    className={`card-raw p-5 animate-slide-up cursor-pointer ${selectedSongIndex === i ? 'selected' : ''}`}
                    style={{
                      borderRadius: selectedSongIndex === i ? '8px 28px 8px 28px' : '4px 16px 4px 16px',
                      animationDelay: `${i * 0.08}s`,
                    }}>
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <span className="text-3xl">{['🎵','🎶','🎼','🎹','🎧'][i]}</span>
                        <div>
                          <p className="font-extrabold text-lg flex items-center gap-2">
                            {song.title}
                            {selectedSongIndex === i && (
                              <span className="text-xs px-2 py-0.5 font-black bg-purple-600 text-white"
                                style={{ borderRadius: '20px 4px 20px 4px' }}>选了</span>
                            )}
                          </p>
                          <p className="text-sm font-medium opacity-50">{song.artist} · {song.album || ''} · {song.year || ''}</p>
                        </div>
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed mb-2 opacity-70">{song.reason}</p>
                    <p className="text-sm italic px-4 py-2 bg-purple-50 opacity-60" style={{ borderRadius: '4px 16px 4px 16px' }}>
                      "{song.bestLine}"
                    </p>
                    <div className="flex gap-2 mt-3 flex-wrap">
                      {[
                        { label: '🎵 汽水音乐', color: '#f97316', url: song.searchLinks.qishui },
                        { label: '抖音', color: '#000', url: song.searchLinks.douyin },
                        { label: '网易云', color: '#ef4444', url: song.searchLinks.netease },
                      ].map(l => (
                        <a key={l.label} href={l.url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
                          className="text-xs px-3 py-1.5 font-bold transition-all hover:scale-105"
                          style={{ background: `${l.color}12`, color: l.color, borderRadius: '20px 4px 20px 4px' }}>
                          {l.label}
                        </a>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ---- 语录选择 ---- */}
            <div>
              <h3 className="text-sm font-black uppercase tracking-wider opacity-30 mb-3 px-1">
                💬 挑一句戳中你的语录
              </h3>
              <div className="space-y-2">
                {result.quotes.map((q, i) => (
                  <button key={i} onClick={() => setSelectedQuote(q)}
                    className={`w-full text-left p-4 font-medium transition-all
                      ${selectedQuote === q
                        ? 'bg-pink-50 border-2 border-pink-400 text-pink-700 shadow-[3px_4px_0_rgba(236,72,153,0.2)]'
                        : 'bg-white border-2 border-transparent opacity-60 hover:opacity-100 hover:border-purple-100'
                      }`}
                    style={{ borderRadius: selectedQuote === q ? '8px 24px 8px 24px' : '4px 16px 4px 16px' }}>
                    "{q}"
                  </button>
                ))}
              </div>
            </div>

            {/* ---- 操作 ---- */}
            <div className="flex gap-3 pt-4">
              <button onClick={() => setShowCard(true)}
                className="flex-1 py-4 font-bold text-lg bg-white border-2 border-purple-300 text-purple-600
                  hover:shadow-[4px_6px_0_rgba(168,85,247,0.2)] transition-all btn-bounce"
                style={{ borderRadius: '4px 24px 4px 24px' }}>
                🖼️ 生成卡片
              </button>
              <button onClick={() => setShowVideo(true)}
                className="flex-1 py-4 font-bold text-lg text-white transition-all btn-bounce
                  hover:shadow-[4px_6px_0_rgba(168,85,247,0.3)]"
                style={{
                  borderRadius: '4px 24px 4px 24px',
                  background: 'linear-gradient(135deg, #a855f7, #ec4899)',
                }}>
                🎬 生成视频
              </button>
            </div>

            <button onClick={() => { setResult(null); setPhotoPreview(''); setPhotoBase64(''); setText('') }}
              className="w-full py-3 text-sm font-bold opacity-30 hover:opacity-60 transition-opacity">
              再来一次 🔄
            </button>
          </div>
        )}

        {/* ======== 音乐卡片弹窗 ======== */}
        {showCard && result && (
          <div className="fixed inset-0 z-50 bg-black/20 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setShowCard(false)}>
            <div className="max-w-sm w-full animate-slide-up" onClick={e => e.stopPropagation()}>
              <MusicCard result={result} selectedQuote={selectedQuote} selectedSongIndex={selectedSongIndex} photoPreview={photoPreview} />
              <div className="flex gap-3 mt-3">
                <button onClick={() => setShowCard(false)}
                  className="flex-1 py-4 font-bold bg-white border-2 border-purple-200 text-purple-400"
                  style={{ borderRadius: '4px 20px 4px 20px' }}>关闭</button>
                <button onClick={() => {
                  const el = document.getElementById('music-card')
                  if (!el) return
                  toPng(el, { quality: 0.95, pixelRatio: 2 })
                    .then(dataUrl => {
                      const a = document.createElement('a')
                      a.href = dataUrl
                      a.download = `BGM人生_${result.scene}_${Date.now()}.png`
                      a.click()
                    })
                    .catch(() => alert('保存失败，请截图保存'))
                }}
                  className="flex-1 py-4 font-bold text-white"
                  style={{ borderRadius: '4px 20px 4px 20px', background: '#a855f7' }}>
                  💾 保存卡片到电脑
                </button>
                <button onClick={() => {
                  alert('💚 打开微信 → 我 → 状态 → 从相册选择卡片图 → 粘贴语录')
                }}
                  className="flex-1 py-4 font-bold text-white"
                  style={{ borderRadius: '4px 20px 4px 20px', background: '#22c55e' }}>
                  💚 发微信
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======== 视频生成弹窗 ======== */}
        {showVideo && result && (
          <VideoGenerator
            result={result} selectedQuote={selectedQuote} selectedSongIndex={selectedSongIndex}
            photoPreview={photoPreview} onQuoteChange={setSelectedQuote}
            quotes={result.quotes} onClose={() => setShowVideo(false)} />
        )}
      </div>
    </main>
  )
}

// ============================================================
// 音乐卡片
// ============================================================
function MusicCard({ result, selectedQuote, selectedSongIndex, photoPreview }: {
  result: AnalyzeResult; selectedQuote: string; selectedSongIndex: number; photoPreview: string
}) {
  return (
    <div className="aspect-square w-full bg-white overflow-hidden shadow-2xl"
      style={{ borderRadius: '12px 36px 12px 36px' }}>
      <div className="h-[55%] relative overflow-hidden">
        {photoPreview ? (
          <img src={photoPreview} alt="" className="absolute inset-0 w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center"
            style={{ background: `linear-gradient(135deg, ${result.colors.from}, ${result.colors.to})` }}>
            <span className="text-7xl">🎵</span>
          </div>
        )}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, white 0%, transparent 60%)' }} />
      </div>
      <div className="p-5 bg-white">
        <p className="text-xl font-black leading-snug mb-3">"{selectedQuote}"</p>
        {result.songs[selectedSongIndex] && (
          <div className="flex items-center gap-3 mb-4">
            <span className="text-3xl">🎵</span>
            <div>
              <p className="font-extrabold">{result.songs[selectedSongIndex].title}</p>
              <p className="text-sm opacity-50">{result.songs[selectedSongIndex].artist}</p>
            </div>
          </div>
        )}
        <div className="flex gap-2 flex-wrap">
          <span className="px-3 py-1 text-xs font-bold bg-purple-100 text-purple-600"
            style={{ borderRadius: '20px 4px 20px 4px' }}>#BGM人生</span>
          {result.mood.keywords.slice(0, 2).map(kw => (
            <span key={kw} className="px-3 py-1 text-xs font-bold bg-pink-50 text-pink-500"
              style={{ borderRadius: '4px 20px 4px 20px' }}>#{kw}</span>
          ))}
        </div>
      </div>
    </div>
  )
}
