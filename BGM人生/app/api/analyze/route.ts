/**
 * BGM人生 — AI 分析 API（v2.1）
 * =================================
 * 模型: 智谱 GLM-4V-Plus（支持图片+文字）
 * API: OpenAI 兼容格式
 */

import { NextRequest, NextResponse } from 'next/server'

// ============================================================
// 配置
// ============================================================
const ZHIPU_BASE = 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
const VISION_MODEL = 'glm-4v-plus'    // 图片分析
const TEXT_MODEL = 'glm-4-flash'       // 纯文字（更快更便宜）

// ============================================================
// 偏好 Prompt 片段
// ============================================================
const PREFERENCE_PROMPTS: Record<string, string> = {
  auto: '根据内容自由判断推荐什么语种和风格的歌曲',
  chinese: '专注推荐华语流行歌曲。覆盖各年代：周杰伦、陈奕迅、林俊杰、孙燕姿、蔡健雅、五月天、苏打绿、告五人、草东没有派对、万能青年旅店、张悬、落日飞车、deca joins、许嵩、毛不易、邓紫棋、张惠妹、王菲、李荣浩等',
  western: '专注推荐欧美流行/独立/摇滚歌曲：Taylor Swift、Coldplay、Billie Eilish、Lana Del Rey、The Weeknd、Frank Ocean、Kendrick Lamar、Arctic Monkeys、Tame Impala、Phoebe Bridgers、Bon Iver、Radiohead、Adele、Ed Sheeran、Olivia Rodrigo等',
  kpop: '专注推荐K-Pop韩流：BTS、BLACKPINK、IU、NewJeans、TWICE、DAY6、LE SSERAFIM、aespa、SEVENTEEN、BIGBANG、泰妍、Heize、Crush、Zion.T等',
  japanese: '专注推荐日系歌曲：米津玄师、YOASOBI、RADWIMPS、宇多田光、椎名林檎、ONE OK ROCK、Official髭男dism、Aimer、LiSA、King Gnu、藤井风、Vaundy等',
  classical: '专注推荐纯音乐/古典：坂本龙一、久石让、Ludovico Einaudi、Max Richter、Ólafur Arnalds、Yiruma、Hans Zimmer、Joe Hisaishi、Nils Frahm等',
  any: '不限语种风格，只要氛围对，什么语种都可以推荐',
}

const QUOTE_STYLE_PROMPTS: Record<string, string> = {
  auto: '根据场景自动匹配语录风格',
  healing: '生成温暖治愈风格的语录，给人安慰和力量',
  painful: '生成扎心风格的语录，一针见血，让人心酸但觉得"说得太对了"',
  motivational: '生成励志风格的语录，给人勇气和力量',
  romantic: '生成浪漫风格的语录，关于爱情、心动、想念',
  wisdom: '生成人生感悟风格的语录，有哲理、有深度',
  daily: '生成日常烟火气风格的语录，平凡但有温度',
}

// ============================================================
// System Prompt
// ============================================================
function buildSystemPrompt(preference: string, quoteStyle: string): string {
  return `你是一个世界顶级的音乐策展人和内容创作者。你拥有无与伦比的共情能力。

## 任务
1. 分析输入内容中的场景、情绪、氛围
2. 推荐5首最契合的歌曲
3. 创作5句不同感觉的原创语录

## 音乐推荐（极其重要！严禁编造！）
- ${PREFERENCE_PROMPTS[preference] || PREFERENCE_PROMPTS.auto}
- ⚠️ **严禁幻觉！每首歌的歌名、歌手、专辑必须100%真实且三者匹配！**
- ⚠️ **如果对某首歌的歌手/专辑不确定，宁可少推荐一首也不要瞎编！**
- ⚠️ **常见错误示例（严禁出现）：把A的歌说成B唱的、编造不存在的专辑名、搞错发行年份**
- ⚠️ **推荐前在心里确认：这首歌真实存在吗？歌手确实唱过这首歌吗？**
- 🔥 **歌曲配比：约60%近年新歌（2024-2026）+ 约40%经典回忆杀**
- 🔥 **核心标准：每首歌都要能戳中人内心最柔软的地方，让人听完心头一颤、情绪翻涌**
- 🔥 **经典回忆杀不是老掉牙的歌，而是那些"一听就回到某个夏天/某个人/某个瞬间"的歌**（如周杰伦《晴天》、SHE《Super Star》、陈奕迅《十年》、孙燕姿《遇见》这类级别的）
- 🔥 **5首歌=5个不同歌手！风格各异**（流行/说唱/民谣/摇滚/R&B各一）
- 🔥 **优先推荐抖音热门BGM**
- 每首歌解释：为什么这首歌能戳中此刻的情绪？哪句歌词最让人破防？

## 语录创作
- ${QUOTE_STYLE_PROMPTS[quoteStyle] || QUOTE_STYLE_PROMPTS.auto}
- 必须是100%原创！不抄袭网上已有内容
- 每句30字以内，适合视频标题或卡片文案
- 要有"一句话击中灵魂"的感觉，不要陈词滥调

## 输出格式（严格JSON，不要markdown代码块）
{
  "scene": "一句话描述画面（15字以内）",
  "mood": {
    "primary": "主要情绪（孤独/浪漫/温暖/伤感/平静/兴奋/怀旧/治愈/自由/迷茫/思考/期待）",
    "keywords": ["关键词1", "关键词2", "关键词3", "关键词4"],
    "intensity": "强/中/弱"
  },
  "songs": [
    {
      "title": "歌曲名",
      "artist": "歌手名",
      "album": "专辑名",
      "year": "发行年份",
      "reason": "推荐理由（2-3句）",
      "bestLine": "最能击中此刻的一句歌词"
    }
  ],
  "quotes": ["语录1", "语录2", "语录3", "语录4", "语录5"]
}

直接返回JSON，不要加任何markdown标记或额外文字。`
}

// ============================================================
// 情绪配色（糖果色系）
// ============================================================
const MOOD_COLORS: Record<string, { from: string; to: string; accent: string }> = {
  '孤独':   { from: '#818cf8', to: '#c4b5fd', accent: '#a78bfa' },
  '浪漫':   { from: '#f472b6', to: '#c084fc', accent: '#e879f9' },
  '温暖':   { from: '#fb923c', to: '#fbbf24', accent: '#fcd34d' },
  '伤感':   { from: '#818cf8', to: '#93c5fd', accent: '#a5b4fc' },
  '平静':   { from: '#6ee7b7', to: '#a7f3d0', accent: '#86efac' },
  '兴奋':   { from: '#f472b6', to: '#fbbf24', accent: '#fb923c' },
  '怀旧':   { from: '#d4a574', to: '#fde68a', accent: '#fcd34d' },
  '治愈':   { from: '#a7f3d0', to: '#bae6fd', accent: '#7dd3fc' },
  '自由':   { from: '#7dd3fc', to: '#a5f3fc', accent: '#67e8f9' },
  '迷茫':   { from: '#c4b5fd', to: '#e9d5ff', accent: '#d8b4fe' },
  '思考':   { from: '#a78bfa', to: '#c4b5fd', accent: '#b09cf8' },
  '期待':   { from: '#f9a8d4', to: '#fde68a', accent: '#fbbf24' },
}

// ============================================================
// 调用智谱 API
// ============================================================
async function callZhipu(
  model: string,
  systemPrompt: string,
  userContent: any, // string (text) or array (vision)
  apiKey: string,
) {
  const messages: any[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userContent },
  ]

  const res = await fetch(ZHIPU_BASE, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: 0.9,
      max_tokens: 2048,
    }),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`智谱API错误 (${res.status}): ${err}`)
  }

  const data = await res.json()
  return data.choices[0].message.content
}

// ============================================================
// POST /api/analyze
// ============================================================
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { type, content, preference = 'auto', quoteStyle = 'auto' } = body

    if (!type || !content) {
      return NextResponse.json({ error: '请提供 type 和 content' }, { status: 400 })
    }
    if (!['photo', 'text'].includes(type)) {
      return NextResponse.json({ error: 'type 必须是 photo 或 text' }, { status: 400 })
    }

    const apiKey = process.env.ZHIPU_API_KEY
    if (!apiKey) {
      return NextResponse.json({ error: '未配置 ZHIPU_API_KEY' }, { status: 500 })
    }

    // 构建 Prompts
    const systemPrompt = buildSystemPrompt(preference, quoteStyle)
    const model = type === 'photo' ? VISION_MODEL : TEXT_MODEL

    // 构建用户消息
    let userContent: any
    if (type === 'photo') {
      userContent = [
        {
          type: 'image_url',
          image_url: { url: `data:image/jpeg;base64,${content}` },
        },
        {
          type: 'text',
          text: '请分析这张照片的氛围，推荐5首最契合的歌曲，并创作5句原创语录。直接返回JSON。',
        },
      ]
    } else {
      userContent = `用户写下了这样一句话，描述他/她此刻的场景：\n\n"${content}"\n\n请感受这句话背后的氛围和情绪，推荐5首最契合的歌曲，并创作5句原创语录。直接返回JSON。`
    }

    // 调用智谱 API
    const rawText = await callZhipu(model, systemPrompt, userContent, apiKey)

    // 清理 JSON
    let cleaned = rawText.trim()
    if (cleaned.startsWith('```json')) cleaned = cleaned.slice(7)
    else if (cleaned.startsWith('```')) cleaned = cleaned.slice(3)
    if (cleaned.endsWith('```')) cleaned = cleaned.slice(0, -3)
    cleaned = cleaned.trim()

    // 解析
    let result: any
    try {
      result = JSON.parse(cleaned)
    } catch {
      return NextResponse.json(
        { error: 'AI 返回解析失败，请重试', raw: rawText.slice(0, 300) },
        { status: 500 },
      )
    }

    // 附加配色
    const primary = result.mood?.primary || ''
    let colors = { from: '#a78bfa', to: '#f9a8d4', accent: '#c084fc' } as any
    for (const [k, v] of Object.entries(MOOD_COLORS)) {
      if (primary.includes(k) || k.includes(primary)) { colors = v; break }
    }
    result.colors = colors

    // 附加搜索链接
    result.songs = (result.songs || []).map((song: any) => ({
      ...song,
      searchLinks: {
        qishui: `https://www.qishui.com/search?q=${encodeURIComponent(song.title + ' ' + song.artist)}`,
        douyin: `https://www.douyin.com/search/${encodeURIComponent(song.title + ' ' + song.artist + ' BGM')}`,
        netease: `https://music.163.com/#/search/m/?s=${encodeURIComponent(song.title + ' ' + song.artist)}`,
        qq: `https://y.qq.com/n/ryqq/search?w=${encodeURIComponent(song.title + ' ' + song.artist)}`,
        spotify: `https://open.spotify.com/search/${encodeURIComponent(song.title + ' ' + song.artist)}`,
      },
    }))

    return NextResponse.json(result)

  } catch (error: any) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: error.message || '分析失败' },
      { status: 500 },
    )
  }
}
