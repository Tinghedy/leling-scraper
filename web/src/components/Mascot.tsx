// 草頭娃娃（AI 小幫手的吉祥物）：三種狀態，動畫寫在 index.css 的 .mascot-*。
// idle 待命（慢慢飄）、think 處理中（擺頭＋放大鏡閃光＋光圈）、done 找到了（跳一下＋綠色勾勾＋紙花，只播一次）。
// 圖是裝飾（旁邊一定有字說明現在在幹嘛），alt 留空。

export type Mood = 'idle' | 'think' | 'done'

const CONFETTI: [string, string, string, string][] = [
  // 顏色、形狀（圓角方塊或圓）、往哪飛 dx、dy
  ['#F6E7B0', '3px', '-70px', '-60px'], ['#E4DDF7', '50%', '70px', '-70px'], ['#DDEFE4', '3px', '-90px', '10px'],
  ['#F8E1D3', '50%', '95px', '0px'], ['#DCE8F5', '3px', '-30px', '-95px'], ['#F6E7B0', '50%', '35px', '-100px'],
]

export function Mascot({ mood = 'idle', size = 190 }: { mood?: Mood; size?: number }) {
  const img = <img src="/mascot.png" alt="" width={size} height={Math.round(size * 1.01)} className="block h-auto w-full" draggable={false} />
  return (
    <div aria-hidden="true" className="relative" style={{ width: size }}>
      {mood === 'idle' && <div className="mascot-float">{img}</div>}
      {mood === 'think' && (
        <>
          <span className="mascot-ring absolute inset-[4%] rounded-full border-[3px] border-[#D9CFF5]" />
          <span className="mascot-ring absolute inset-[4%] rounded-full border-[3px] border-[#D9CFF5] [animation-delay:.8s]" />
          <div className="mascot-sway relative">
            {img}
            {/* 放大鏡上掃過的一道光 */}
            <span className="absolute top-[35.5%] left-[53%] aspect-square w-[25%] overflow-hidden rounded-full">
              <span className="mascot-glint absolute top-[-30%] left-0 h-[160%] w-[35%]
                bg-[linear-gradient(90deg,rgba(255,255,255,0),rgba(255,255,255,0.9),rgba(255,255,255,0))]" />
            </span>
          </div>
        </>
      )}
      {mood === 'done' && (
        <>
          {CONFETTI.map(([bg, r, dx, dy], i) => (
            <span key={i} className="mascot-burst absolute top-[40%] left-[47%] size-3"
              style={{ background: bg, borderRadius: r, '--dx': dx, '--dy': dy } as React.CSSProperties} />
          ))}
          <div className="mascot-hop relative">{img}</div>
          {/* 綠色勾勾：用形狀表示「好了」，不靠顏色也看得懂 */}
          <span className="mascot-pop absolute top-[2%] right-[-2%] grid aspect-square w-[26%] place-items-center rounded-full border-[3px] border-white bg-[#2F7A4B]">
            <svg width="55%" height="55%" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7" />
            </svg>
          </span>
        </>
      )}
    </div>
  )
}
