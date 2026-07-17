import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'BGM人生 — AI 给你的日常场景配乐',
  description: '拍一张照片，或写一句话，AI 为你推荐最契合此刻的歌曲',
  openGraph: {
    title: 'BGM人生 — AI 给你的日常场景配乐',
    description: '拍一张照片，或写一句话，AI 为你推荐最契合此刻的歌曲',
    type: 'website',
    locale: 'zh_CN',
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
