import { Link } from 'react-router-dom'
import { Icon } from '../components/ui'

const CHOICES = [
  { to: '/topic', icon: 'interests', title: '依興趣找課', desc: '先選想學的主題（運動、手作、唱歌……），再看在哪裡上課。' },
  { to: '/area', icon: 'map', title: '依地區找課', desc: '先在地圖上選你住的區，再看附近有哪些課。' },
]

export function Home() {
  return (
    <main className="mx-auto max-w-[1180px] px-4 pb-12 sm:px-8">
      <h2 className="mt-3 mb-4 text-[26px] font-bold">你想怎麼找課？</h2>
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-10">
        {CHOICES.map((c) => (
          <div key={c.to}>
            <Link to={c.to} data-agent={c.to === '/topic' ? 'home-topic' : 'home-area'} className="flex min-h-[104px] items-center justify-center gap-3 rounded-[20px] border-[1.5px] border-ink
              bg-primary text-[26px] font-bold no-underline hover:brightness-95 sm:min-h-[140px] sm:text-[30px]">
              <Icon name={c.icon} className="text-[36px] sm:text-[48px]" />{c.title}
            </Link>
            <p className="mt-2">{c.desc}</p>
          </div>
        ))}
      </div>
      <Link to="/galaxy" className="mt-8 inline-flex min-h-tap items-center gap-2 font-bold">
        <Icon name="bubble_chart" />還沒想好？先看看有哪些課
      </Link>
    </main>
  )
}
