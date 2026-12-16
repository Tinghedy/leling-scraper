// 主題的 2.5D 果凍圖示（Figma「info」檔，草頭娃娃 icon 01–11）。
// 每個圖示照 Figma 原本的畫框（約 1256×1256，健康運動較寬）和裡面圖形的位置畫，再整個等比縮成 size，
// 所以每個主題的圖形大小、留白都跟設計稿一致。檔案在 public/topic-icons/。
import type { CSSProperties, ReactNode } from 'react'

const BASE = 1256
const SRC = '/topic-icons/'

/** 一張圖：在畫框裡的位置（上、右、下、左，百分比） */
type Single = { file: string; w: number; h: number; inset: [number, number, number, number] }

const SINGLE: Record<string, Single> = {
  數位科技: { file: 'digital.webp', w: 1256, h: 1256, inset: [35.25, 24, 27.83, 22.77] },
  健康運動: { file: 'health.webp', w: 1347, h: 1171, inset: [32.33, 28.77, 17.62, 18.15] },
  藝術手作: { file: 'art.webp', w: 1256, h: 1256, inset: [27.31, 22.08, 18.62, 17.11] },
  音樂表演: { file: 'music.webp', w: 1256, h: 1256, inset: [28.11, 21.98, 18.86, 20.29] },
  語言文化: { file: 'language.webp', w: 1256, h: 1256, inset: [25.88, 19.58, 21.45, 19.02] },
  旅遊走讀: { file: 'travel.webp', w: 1256, h: 1256, inset: [22.05, 21.17, 21.73, 20.14] },
  心靈人際: { file: 'mind.webp', w: 1256, h: 1256, inset: [21.29, 25.64, 19.94, 25.88] },
  生活財務: { file: 'finance.webp', w: 1256, h: 1256, inset: [23.33, 22.61, 21.96, 29.47] },
  社區志工: { file: 'volunteer.webp', w: 1256, h: 1256, inset: [23.96, 20.7, 23.33, 20.29] },
  其他: { file: 'other.webp', w: 1256, h: 1256, inset: [26.36, 24.72, 23.92, 23.84] },
}

// ── 零件動畫 ─────────────────────────────────────────────────────────────
// 這 10 個圖示是描圖做的單張圖，沒有分開的零件。做法：同一張圖疊幾層——
// 底圖把會動的零件挖掉，零件層只留零件的形狀，動畫只動零件層；
// glow 是一圈柔邊的亮光疊層（radial 遮罩，平常透明，動的時候亮一下），底圖不挖。
// front：零件前面還壓著別的東西（例如愛心前的黃色握把），最後再把那塊原圖蓋回最上面。
// 形狀座標都是 Figma 畫框的 px（約 1256×1256，健康運動 1347×1171），跟著畫框一起縮放。
// 動作只放大（從零件內部放大，形狀一定蓋住原本挖掉的洞）或圓形原地小轉，不平移，才不會露出洞。
type Anim = 'spin' | 'beat' | 'pop' | 'bob' | 'glow' | 'squash' | 'rock' | 'nudge' | 'talk'
type ArtPart = { d: string; anim: Anim; origin: [number, number]; delay?: number; rot?: number; minus?: string }
type Glow = { at: [number, number, number, number]; delay?: number }
type Rig = { parts: ArtPart[]; glow?: Glow[]; front?: string }

const circ = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const ell = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`
const poly = (...pts: [number, number][]) => `M${pts.map(([x, y]) => `${Math.round(x)} ${Math.round(y)}`).join('L')}Z`
const rrect = (x0: number, y0: number, x1: number, y1: number, r: number) =>
  `M${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}Z`
/** 愛心：中線 cx、上下 top/bottom、半寬 w（留一點邊，比圖上的愛心稍大） */
const heart = (cx: number, top: number, bottom: number, w: number) => {
  const h = bottom - top, y = (f: number) => Math.round(top + f * h), l = cx - w, r = cx + w
  return `M${cx} ${y(.22)}C${cx - .12 * w} ${y(-.06)} ${l} ${y(-.06)} ${l} ${y(.34)}C${l} ${y(.62)} ${cx - .35 * w} ${y(.8)} ${cx} ${bottom}`
    + `C${cx + .35 * w} ${y(.8)} ${r} ${y(.62)} ${r} ${y(.34)}C${r} ${y(-.06)} ${cx + .12 * w} ${y(-.06)} ${cx} ${y(.22)}Z`
}
/** 胖星星：五個尖點，凹點往中心收 */
const star = (cx: number, cy: number, tips: [number, number][], k = .74) => {
  const pts: [number, number][] = []
  tips.forEach((t, i) => {
    const n = tips[(i + 1) % tips.length]
    pts.push(t, [cx + k * ((t[0] + n[0]) / 2 - cx), cy + k * ((t[1] + n[1]) / 2 - cy)])
  })
  return poly(...pts)
}
/** 齒輪：六個齒，齒尖半徑 R、齒根半徑 r */
const gear = (cx: number, cy: number, R: number, r: number, phase = -90) =>
  poly(...Array.from({ length: 72 }, (_, i): [number, number] => {
    const a = (i * 5 * Math.PI) / 180, rad = (r + R) / 2 + ((R - r) / 2) * Math.cos(6 * (a - (phase * Math.PI) / 180))
    return [cx + rad * Math.cos(a), cy + rad * Math.sin(a)]
  }))
const mirror = (pts: [number, number][], axis: number) => pts.map(([x, y]): [number, number] => [2 * axis - x, y])

const HAND_L: [number, number][] = [[262, 628], [338, 616], [382, 688], [440, 700], [520, 760], [600, 800], [618, 862], [618, 948], [468, 952], [328, 832], [266, 720]]
const DOTS_X = [762, 807, 852]
const OTHER_DOTS = [687, 757, 825]
const GRID: [number, number][] = [[440, 480], [527, 480], [440, 562], [527, 562]]

const RIGS: Record<string, Rig> = {
  數位科技: {
    parts: [{ d: gear(830, 780, 124, 98, -90), anim: 'spin', origin: [830, 780] }],                 // 齒輪轉一下
    glow: [{ at: [605, 632, 190, 125], delay: 250 }],                                                 // 螢幕 </> 亮一下
  },
  健康運動: {
    parts: [{ d: heart(757, 372, 702, 208), anim: 'beat', origin: [757, 540], minus: rrect(640, 626, 804, 960, 80) }], // 愛心跳兩下
    front: rrect(640, 626, 804, 960, 80),                                                              // 黃色握把壓在愛心前
  },
  藝術手作: {
    parts: [
      { d: circ(463, 527, 80), anim: 'pop', origin: [463, 527] },                                       // 顏料依序彈
      { d: circ(648, 472, 82), anim: 'pop', origin: [648, 472], delay: 120 },
      { d: circ(372, 670, 74), anim: 'pop', origin: [372, 670], delay: 240 },
      { d: circ(438, 820, 79), anim: 'pop', origin: [438, 820], delay: 360 },
    ],
  },
  音樂表演: {
    parts: [
      { d: poly([255, 345], [550, 345], [550, 680], [255, 680]), anim: 'bob', origin: [400, 620], rot: -7 },        // 左上音符
      { d: poly([760, 700], [992, 738], [992, 922], [822, 992], [666, 992], [666, 900], [735, 830]), anim: 'bob', origin: [820, 900], rot: 7, delay: 220 }, // 右下音符
      { d: star(405, 830, [[420, 695], [540, 800], [482, 950], [306, 934], [276, 778]]), anim: 'pop', origin: [405, 830], delay: 420 }, // 星星
    ],
  },
  語言文化: {
    parts: [
      { d: `${ell(490, 540, 248, 232)}${poly([280, 680], [400, 760], [300, 795], [275, 760])}`, anim: 'talk', origin: [300, 760],
        minus: ell(762, 755, 245, 222) },                                                              // 「文」泡泡（扣掉前面的 A）
      { d: `${ell(762, 755, 245, 222)}${poly([880, 900], [985, 895], [985, 980], [900, 960])}`, anim: 'talk', origin: [950, 950], delay: 330 }, // 「A」泡泡
    ],
  },
  旅遊走讀: {
    parts: [{ d: 'M776 664L654 512A148 148 0 1 1 900 512Z', anim: 'squash', origin: [776, 660] }],  // 定位針從針尖彈
    glow: [{ at: [465, 835, 120, 120], delay: 300 }],                                                  // 相機鏡頭閃一下
  },
  心靈人際: {
    parts: [
      { d: heart(527, 358, 532, 80), anim: 'beat', origin: [527, 450] },                                // 愛心
      ...DOTS_X.map((x, i): ArtPart => ({ d: circ(x, 527, 19), anim: 'pop', origin: [x, 527], delay: 150 + i * 130 })), // 「…」依序跳
    ],
  },
  生活財務: {
    parts: [
      { d: circ(545, 835, 132), anim: 'rock', origin: [545, 835] },                                     // 硬幣晃
      { d: circ(795, 670, 38), anim: 'pop', origin: [795, 670], delay: 300 },                           // 錢包扣子彈
    ],
  },
  社區志工: {
    parts: [
      { d: heart(629, 545, 694, 88), anim: 'beat', origin: [629, 620] },                                // 愛心
      { d: poly(...HAND_L), anim: 'nudge', origin: [560, 948], delay: 200 },                            // 兩手往上托
      { d: poly(...mirror(HAND_L, 627)), anim: 'nudge', origin: [694, 948], delay: 200 },
    ],
  },
  其他: {
    parts: [
      { d: star(772, 497, [[772, 410], [865, 475], [833, 575], [712, 575], [680, 475]]), anim: 'pop', origin: [772, 497] }, // 星星
      ...GRID.map(([x, y], i): ArtPart => ({ d: rrect(x - 38, y - 38, x + 38, y + 38, 16), anim: 'pop', origin: [x, y], delay: 120 + i * 90 })), // 四格
      ...OTHER_DOTS.map((x, i): ArtPart => ({ d: circ(x, 775, 25), anim: 'pop', origin: [x, 775], delay: 200 + i * 130 })), // 三點
    ],
  },
}

const layer: CSSProperties = { position: 'absolute', inset: 0, display: 'block' }
const cutOut = (w: number, h: number, d: string): CSSProperties => ({ ...layer, clipPath: `path(evenodd, 'M0 0H${w}V${h}H0Z${d}')` })

/** 會動的一層：transform 動這層，裡面的 clip-path 跟著一起動。--a 動畫名、--pd 這個零件自己的延遲 */
function PartLayer({ part, children, w, h }: { part: ArtPart; children: ReactNode; w: number; h: number }) {
  const inner = part.minus ? <span style={cutOut(w, h, part.minus)}>{children}</span> : children
  return (
    <span className="art-part"
      style={{ ...layer, transformOrigin: `${part.origin[0]}px ${part.origin[1]}px`,
        '--a': `art-${part.anim}`, '--pd': `${part.delay ?? 0}ms`, '--rot': `${part.rot ?? 0}deg` } as CSSProperties}>
      <span style={{ ...layer, clipPath: `path('${part.d}')` }}>{inner}</span>
    </span>
  )
}

/** 柔邊亮光：同一張圖疊一層，只留一圈橢圓（邊緣淡出），動畫讓它亮一下 */
function GlowLayer({ g, children }: { g: Glow; children: ReactNode }) {
  const [cx, cy, rx, ry] = g.at
  const m = `radial-gradient(${rx}px ${ry}px at ${cx}px ${cy}px, #000 45%, transparent 100%)`
  return (
    <span className="art-part art-glowlayer"
      style={{ ...layer, maskImage: m, WebkitMaskImage: m, '--a': 'art-glow', '--pd': `${g.delay ?? 0}ms` } as CSSProperties}>
      {children}
    </span>
  )
}

const pos = ([t, r, b, l]: number[]): CSSProperties => ({ position: 'absolute', top: `${t}%`, right: `${r}%`, bottom: `${b}%`, left: `${l}%` })
const fill: CSSProperties = { position: 'absolute', inset: 0, display: 'block', maxWidth: 'none', width: '100%', height: '100%' }
/** 外面再撐開一圈（Figma 給的負 inset，留給陰影、模糊） */
const bleed = (t: number, r: number, b: number, l: number): CSSProperties => ({ position: 'absolute', inset: `-${t}% -${r}% -${b}% -${l}%` })

/** 有遮罩的圖層：mask 尺寸、位置都是 Figma 畫框的 px（畫框整個縮放，所以照抄） */
const masked = (mask: string, x: number, y: number, w: number, h: number): CSSProperties => {
  const url = `url("${SRC}food/${mask}.svg")`
  return {
    maskImage: url, WebkitMaskImage: url, maskMode: 'alpha', maskComposite: 'intersect', WebkitMaskComposite: 'source-in',
    maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat',
    maskPosition: `${x}px ${y}px`, WebkitMaskPosition: `${x}px ${y}px`,
    maskSize: `${w}px ${h}px`, WebkitMaskSize: `${w}px ${h}px`,
  }
}
const img = (name: string) => <img alt="" src={`${SRC}food/${name}.svg`} style={{ ...fill, position: 'relative' }} loading="lazy" />

/** 整個畫框大小的一層：把同一個零件的幾張圖包在一起，動畫只動這一層（零件位置照 Figma 的百分比，不受影響） */
const Part = ({ anim, origin, delay = 0, children }: { anim: string; origin: string; delay?: number; children: ReactNode }) => (
  <span className="art-part"
    style={{ position: 'absolute', inset: 0, display: 'block', transformOrigin: origin, '--a': `art-${anim}`, '--pd': `${delay}ms` } as CSSProperties}>
    {children}
  </span>
)

/** 飲食料理：廚師帽＋刀叉，好幾層加遮罩。分成 shadow／hat／fork／knife 四個零件，hat、fork、knife 各自有小動作（index.css 的 @keyframes art-*） */
function Food() {
  return (
    <>
      <div style={pos([78.71, 35.17, 17.62, 35.33])}><div style={bleed(69.57, 8.65, 69.57, 8.65)}>{img('41bf2ee677a2d253')}</div></div>
      <Part anim="puff" origin="50% 71%">
        <div style={pos([25.31, 27.03, 28.78, 23])}><img alt="" src={`${SRC}food/f20b6433f1ed521b.svg`} style={fill} loading="lazy" /></div>
        <div style={pos([25.31, 27.03, 28.78, 23])}><img alt="" src={`${SRC}food/e297503d321e90ee.svg`} style={fill} loading="lazy" /></div>
        <div style={{ ...pos([24.32, 27.19, 39, 22.73]), ...masked('a023d51f98c306ea', 3.4, 12.4, 626.6, 575.7) }}>
          <div style={bleed(5.22, 3.82, 5.22, 3.82)}>{img('591fc47d92c1086f')}</div>
        </div>
        <div style={pos([53.75, 37, 29.19, 32.3])}><img alt="" src={`${SRC}food/438cef381496b1bc.svg`} style={fill} loading="lazy" /></div>
        <div style={pos([53.75, 37, 43.38, 32.3])}><div style={bleed(47.22, 4.42, 47.23, 4.42)}>{img('4ecb91d42c250f4b')}</div></div>
        <div style={pos([62.84, 37, 29.67, 32.3])}><img alt="" src={`${SRC}food/9dcf3c5cdc69575a.svg`} style={fill} loading="lazy" /></div>
        <div style={pos([55.95, 37.96, 42.26, 33.41])}><div style={bleed(89.2, 5.57, 89.21, 5.57)}>{img('c73074a1954c5f02')}</div></div>
      </Part>
      <Part anim="tap-r" origin="31% 84%" delay={150}>
        <div style={pos([50.27, 63.4, 15.28, 14.23])}><img alt="" src={`${SRC}food/dc116fe2a0c38373.svg`} style={fill} loading="lazy" /></div>
        <div style={{ ...pos([47.45, 75.28, 27.83, 13.56]), ...masked('fadb7acd7b104ee9', 8.4, 35.4, 280.6, 432) }}>
          <div style={bleed(7.74, 17.14, 7.74, 17.14)}>{img('aaaf83de2d4165ec')}</div>
        </div>
      </Part>
      <Part anim="tap-l" origin="67% 84%" delay={150}>
        <div style={pos([49.6, 20.52, 15.55, 61.01])}><img alt="" src={`${SRC}food/2db8ed78ae88de0e.svg`} style={fill} loading="lazy" /></div>
        <div style={{ ...pos([45.06, 22.65, 30.22, 66.19]), ...masked('9dbd03e7374dfb98', -64.9, 57, 231.6, 437) }}>
          <div style={bleed(7.74, 17.14, 7.74, 17.14)}>{img('643650d9a9b4fa62')}</div>
        </div>
      </Part>
    </>
  )
}

/** 飲食料理圖形在畫框裡的位置（上、右、下、左 %），裁留白用 */
const FOOD_INSET = [24.3, 20.5, 15.3, 13.6]

/** size：畫框（1256 那邊）縮成幾 px；健康運動畫框較寬，會照比例寬一點。
 *  tight：裁掉畫框四周的留白，只留圖形本身（放在標題旁邊用；size 一樣是指整個畫框，圖形本身會比較小） */
export function TopicArt({ topic, size, className = '', style, tight = false }: { topic: string; size: number; className?: string; style?: CSSProperties; tight?: boolean }) {
  const single = SINGLE[topic] ?? (topic === '飲食料理' ? null : SINGLE['其他'])
  const w = single?.w ?? 1254
  const h = single?.h ?? 1254
  const k = size / BASE
  const [t, r, b, l] = tight ? (single?.inset ?? FOOD_INSET) : [0, 0, 0, 0]
  const outerW = w * k * (1 - (l + r) / 100), outerH = h * k * (1 - (t + b) / 100)
  return (
    <span aria-hidden="true" className={`pointer-events-none block ${tight ? 'overflow-visible' : ''} ${className}`} style={{ width: outerW, height: outerH, ...style }}>
      <span style={{ position: 'relative', display: 'block', width: w, height: h, transformOrigin: '0 0',
        transform: `translate(${(-w * k * l) / 100}px, ${(-h * k * t) / 100}px) scale(${k})` }}>
        {single ? (() => {
          const image = <span style={pos(single.inset)}><img alt="" src={SRC + single.file} style={fill} loading="lazy" /></span>
          const rig = RIGS[topic]
          if (!rig) return image
          // 底圖：一層一層挖掉會動的零件（每層挖一個，疊起來就是全部挖掉，零件彼此重疊也不會挖錯）
          const base = rig.parts.reduceRight<ReactNode>((acc, p) => <span style={cutOut(w, h, p.d)}>{acc}</span>, image)
          return (
            <>
              {base}
              {rig.parts.map((p, i) => <PartLayer key={i} part={p} w={w} h={h}>{image}</PartLayer>)}
              {rig.front && <span style={{ ...layer, clipPath: `path('${rig.front}')` }}>{image}</span>}
              {rig.glow?.map((g, i) => <GlowLayer key={`g${i}`} g={g}>{image}</GlowLayer>)}
            </>
          )
        })() : <Food />}
      </span>
    </span>
  )
}
