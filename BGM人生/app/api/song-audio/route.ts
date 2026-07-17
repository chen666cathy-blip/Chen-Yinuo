/**
 * 歌曲音频预览代理 API
 * ==========================
 * 搜索多个来源获取歌曲的免费预览音频
 * 优先级: iTunes > 网易云 > 无（fallback）
 */

import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  const title = request.nextUrl.searchParams.get('title') || ''
  const artist = request.nextUrl.searchParams.get('artist') || ''

  if (!title) {
    return NextResponse.json({ error: '请提供歌曲名' }, { status: 400 })
  }

  // ============================================================
  // 1. 尝试 iTunes/Apple Music 预览（全球最大免费预览库）
  // ============================================================
  try {
    const query = encodeURIComponent(`${title} ${artist}`.trim())
    const itunesUrl = `https://itunes.apple.com/search?term=${query}&media=music&limit=3&country=CN`

    const res = await fetch(itunesUrl)
    const data = await res.json()

    if (data.results && data.results.length > 0) {
      // 找最匹配的结果（优先包含正确歌手的）
      let best = data.results[0]
      for (const r of data.results) {
        if (artist && r.artistName?.includes(artist.split(' ')[0])) {
          best = r; break
        }
      }

      if (best.previewUrl) {
        // 下载预览音频并转为 base64
        const audioRes = await fetch(best.previewUrl)
        const buffer = await audioRes.arrayBuffer()
        const base64 = Buffer.from(buffer).toString('base64')
        const mimeType = 'audio/mp4'

        return NextResponse.json({
          success: true,
          audioBase64: base64,
          mimeType,
          source: 'iTunes',
          trackName: best.trackName,
          artistName: best.artistName,
          artworkUrl: best.artworkUrl100,
          previewUrl: best.previewUrl,
        })
      }
    }
  } catch (e) {
    console.log('iTunes lookup failed, trying alternatives...')
  }

  // 无可用预览
  return NextResponse.json({
    success: false,
    message: '未找到该歌曲的免费预览音频',
  })
}
