// 主題的 3D 黏土圖示（第三版，icon_layers 3：01–11）。
// 每個圖示一張底圖（整個 1254×1254 畫框，白底）＋幾個會動的物件（各自裁成自己的範圍，位置照畫框 px）。
// 底圖是白底不是透明：整個圖示用 multiply 疊到背景上，白色就等於透明，白卡片、米色頁、滑過的灰色都不會露出方框。
// 動畫照設計稿的 GSAP timeline 改寫成 CSS（index.css 的 @keyframes ic-*），桌機滑過卡片、手機滑到畫面時各播一次。
// 檔案在 public/topic-icons/。
import type { CSSProperties } from 'react'

const FRAME = 1254
const SRC = '/topic-icons/'

/** 一層：box＝在畫框裡的範圍 [左, 上, 右, 下]（px），沒寫就是整個畫框（底圖）。
 *  anim＝@keyframes 名稱（ic-*），origin＝轉軸（這層自己範圍的 %），vars＝動畫參數（位移是畫框 px） */
type Layer = { file: string; box?: [number, number, number, number]; anim?: string; dur?: number; delay?: number; origin?: string; vars?: Record<string, string> }
/** content：圖形本身（含淡陰影）的範圍，tight 裁留白用 */
type Icon = { layers: Layer[]; content: [number, number, number, number] }

const ICONS: Record<string, Icon> = {
  數位科技: { content: [201, 196, 1011, 1095], layers: [
    { file: '01_base', anim: 'ic-lift', dur: .55, vars: { '--ty': '-26px' } },
    { file: '01_screen', box: [440, 272, 897, 757], anim: 'ic-screen', dur: .9 },                          // 螢幕放大、程式符號閃一閃
  ] },
  健康運動: { content: [203, 248, 1031, 1056], layers: [
    { file: '02_base', anim: 'ic-hop', dur: .7 },                                                            // 啞鈴舉一下
    { file: '02_heart', box: [598, 240, 905, 533], anim: 'ic-beat', dur: .85, delay: 250, origin: '50% 60%' }, // 愛心跳兩下
  ] },
  藝術手作: { content: [225, 243, 1031, 1057], layers: [
    { file: '03_base', anim: 'ic-stretch', dur: .5, origin: '50% 80%' },
    { file: '03_brush', box: [567, 233, 1041, 715], anim: 'ic-paint', dur: .82, delay: 80, origin: '80% 15%' }, // 畫筆刷一下
  ] },
  音樂表演: { content: [309, 253, 964, 1014], layers: [
    { file: '04_base', anim: 'ic-sway', dur: .68, vars: { '--r': '4deg' } },                                 // 麥克風左右晃
    { file: '04_note_left', box: [301, 276, 523, 535], anim: 'ic-float', dur: .6, delay: 80, vars: { '--ty': '-106px' } }, // 音符往上飄
    { file: '04_note_right', box: [654, 649, 966, 953], anim: 'ic-float', dur: .6, delay: 160, vars: { '--ty': '-132px' } },
  ] },
  飲食料理: { content: [268, 200, 928, 1071], layers: [
    { file: '05_base' },
    { file: '05_hat', box: [337, 182, 924, 634], anim: 'ic-puff', dur: .8, origin: '50% 82%' },              // 廚師帽像麵團蓬一下
  ] },
  語言文化: { content: [224, 272, 1009, 1045], layers: [
    { file: '06_base' },
    { file: '06_dialog_wen', box: [217, 257, 774, 789], anim: 'ic-rise', dur: .6, origin: '50% 75%' },       // 「文」泡泡彈出
    { file: '06_dialog_A', box: [497, 497, 994, 984], anim: 'ic-rise', dur: .6, delay: 340, origin: '50% 75%' }, // 「A」泡泡接著彈
  ] },
  旅遊走讀: { content: [213, 253, 1031, 1020], layers: [
    { file: '07_base', anim: 'ic-widen', dur: .55, origin: '50% 80%' },                                      // 地圖攤開
    { file: '07_pin', box: [553, 250, 868, 647], anim: 'ic-drop', dur: .72, delay: 200, origin: '50% 10%' },  // 定位點掉下來彈兩下
  ] },
  心靈人際: { content: [244, 231, 994, 1065], layers: [
    { file: '08_base' },
    { file: '08_heart_dialog', box: [427, 247, 864, 589], anim: 'ic-swell', dur: .52, delay: 320, origin: '50% 60%', vars: { '--s': '1.1' } },
    { file: '08_person_left', box: [312, 532, 653, 989], anim: 'ic-lean', dur: .6, origin: '50% 75%', vars: { '--tx': '-53px', '--r': '-1.5deg' } }, // 兩人往外靠一下
    { file: '08_person_right', box: [607, 562, 944, 1004], anim: 'ic-lean', dur: .6, delay: 60, origin: '50% 75%', vars: { '--tx': '53px', '--r': '1.5deg' } },
    { file: '08_rays', box: [241, 553, 324, 599], anim: 'ic-swell', dur: .46, delay: 350, vars: { '--s': '1.08' } },
  ] },
  生活財務: { content: [252, 298, 963, 1005], layers: [
    { file: '09_base', anim: 'ic-sway', dur: .63, vars: { '--r': '2.5deg' } },                                // 錢包晃
    { file: '09_coin', box: [248, 623, 585, 967], anim: 'ic-flip', dur: 1, delay: 60 },                       // 硬幣翻一圈
  ] },
  社區志工: { content: [266, 312, 985, 1017], layers: [
    { file: '10_base', anim: 'ic-lift', dur: .66, vars: { '--ty': '-66px' } },                                // 雙手往上托
    { file: '10_heart', box: [371, 310, 878, 733], anim: 'ic-heart-up', dur: .88, delay: 100, origin: '50% 60%' }, // 愛心往上跳
  ] },
  其他: { content: [303, 322, 963, 1017], layers: [
    { file: '11_base' },
    ...([[297, 317, 619, 639], [632, 317, 954, 639], [297, 647, 619, 969], [632, 647, 954, 969]] as const).map((box, i): Layer => (
      { file: `11_tile${i + 1}`, box: [...box], anim: 'ic-pop', dur: .5, delay: i * 100 })),                 // 四個方塊依序彈
  ] },
}

const pct = (v: number) => `${(v / FRAME) * 100}%`

/** size：整個畫框縮成幾 px。tight：裁掉畫框四周的留白，只留圖形本身（放在標題旁邊用） */
export function TopicArt({ topic, size, className = '', style, tight = false }: { topic: string; size: number; className?: string; style?: CSSProperties; tight?: boolean }) {
  const icon = ICONS[topic] ?? ICONS['其他']
  const k = size / FRAME
  const [x0, y0, x1, y1] = tight ? icon.content : [0, 0, FRAME, FRAME]
  return (
    <span aria-hidden="true" className={`pointer-events-none block ${className}`}
      style={{ width: (x1 - x0) * k, height: (y1 - y0) * k, mixBlendMode: 'multiply', ...style }}>
      <span style={{ position: 'relative', display: 'block', width: FRAME, height: FRAME, transformOrigin: '0 0',
        transform: `translate(${-x0 * k}px, ${-y0 * k}px) scale(${k})` }}>
        {icon.layers.map((l) => {
          const [bx0, by0, bx1, by1] = l.box ?? [0, 0, FRAME, FRAME]
          return (
            <img key={l.file} alt="" src={`${SRC}${l.file}.webp`} draggable={false} loading="lazy"
              className={l.anim ? 'art-part' : undefined}
              style={{ position: 'absolute', left: pct(bx0), top: pct(by0), width: pct(bx1 - bx0), height: pct(by1 - by0), maxWidth: 'none',
                transformOrigin: l.origin ?? '50% 50%',
                ...(l.anim && { '--a': l.anim, '--dur': `${l.dur ?? .8}s`, '--pd': `${l.delay ?? 0}ms` }), ...l.vars } as CSSProperties} />
          )
        })}
      </span>
    </span>
  )
}
