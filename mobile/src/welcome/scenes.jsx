// The drawings on the welcome screens, on a 320 x 290 sheet. The amounts are made up: 50,000 less 12,500 and 5,000 leaves 32,500.
// An outer g places a part and an inner one moves it. welcome.css has the movements, and data-on starts them when the page is reached.
import { Archive, Bus, Check, CloudOff, Fingerprint, ShoppingBasket, Utensils } from 'lucide-react'

const At = ({ x, y, turn = 0, move, wait = 0, children }) => <g transform={`translate(${x} ${y}) rotate(${turn})`}><g className={move} style={{ '--wait': `${wait}ms` }}>{children}</g></g>
const Glow = () => <><circle cx="160" cy="150" r="128" fill="#c5f4d8" opacity="0.06" /><circle cx="160" cy="150" r="92" fill="#c5f4d8" opacity="0.07" /></>
const Coin = () => <><circle r="17" fill="#f2c14e" /><circle r="12.5" fill="none" stroke="#c9942a" strokeWidth="1.5" /><text y="6" textAnchor="middle" fontSize="17" fontWeight="800" fill="#7a5410">₹</text></>
const Badge = ({ icon: Icon, tone = '#f6f7f3', ink = '#10483d', size = 23 }) => <g className="w-float"><circle r={size} fill={tone} /><Icon x={-size / 2} y={-size / 2} width={size} height={size} color={ink} strokeWidth={2} /></g>
const Tag = ({ width, dot, name, amount }) => (
  <g className="w-float"><rect x={-width / 2} y="-22" width={width} height="44" rx="14" fill="#f6f7f3" /><circle cx={-width / 2 + 17} cy="-7" r="4.5" fill={dot} />
    <text x={-width / 2 + 28} y="-3" fontSize="11.5" fontWeight="600" fill="#53655f">{name}</text><text x={-width / 2 + 13} y="14" fontSize="14" fontWeight="800" fill="#152c29">{amount}</text></g>
)
const Phone = ({ children }) => <g><rect x="-62" y="-122" width="124" height="244" rx="24" fill="#071f1a" /><rect x="-55" y="-115" width="110" height="230" rx="18" fill="#f6f7f3" /><rect x="-16" y="-109" width="32" height="7" rx="3.5" fill="#071f1a" />{children}</g>
const Note = ({ fill }) => <><rect x="-58" y="-34" width="116" height="68" rx="9" fill={fill} /><rect x="-50" y="-26" width="100" height="52" rx="5" fill="none" stroke="#10483d" strokeOpacity="0.3" strokeWidth="1.5" /><circle r="15" fill="#10483d" opacity="0.18" /><text y="7" textAnchor="middle" fontSize="20" fontWeight="800" fill="#10483d">₹</text></>

export const WalletScene = () => (
  <>
    <Glow />
    <At x={134} y={122} turn={-13} move="w-rise" wait={80}><Note fill="#8fdcb2" /></At>
    <At x={182} y={118} turn={9} move="w-rise" wait={180}><Note fill="#c5f4d8" /></At>
    <At x={98} y={129} move="w-drop" wait={520}><Coin /></At>
    <At x={136} y={125} move="w-drop" wait={680}><Coin /></At>
    <At x={229} y={128} move="w-drop" wait={840}><Coin /></At>
    <rect x="66" y="136" width="188" height="118" rx="20" fill="#1c7a66" />
    <rect x="66" y="136" width="188" height="118" rx="20" fill="#071f1a" opacity="0.12" />
    <path d="M66 162a18 18 0 0 1 18-18h152a18 18 0 0 1 18 18v74a18 18 0 0 1-18 18H84a18 18 0 0 1-18-18z" fill="#23907a" />
    <rect x="75" y="153" width="170" height="92" rx="12" fill="none" stroke="#c5f4d8" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="5 5" />
    <path d="M254 180h-34a18 18 0 0 0 0 36h34z" fill="#14574a" /><circle cx="223" cy="198" r="7" fill="#f2c14e" />
    <At x={64} y={68} move="w-pop" wait={1150}><Tag width={92} dot="#e8765f" name="Bills" amount="₹12,500" /></At>
    <At x={258} y={62} move="w-pop" wait={1300}><Tag width={84} dot="#5b8fe0" name="Goals" amount="₹5,000" /></At>
    <At x={134} y={254} move="w-pop" wait={1500}><g className="w-float"><rect x="-84" y="-25" width="168" height="50" rx="16" fill="#c5f4d8" /><text x="-68" y="-5" fontSize="12" fontWeight="700" fill="#10483d">Free to spend</text><text x="-68" y="15" fontSize="18" fontWeight="800" fill="#0d2a24">₹32,500</text></g></At>
  </>
)
export const EntryScene = () => (
  <>
    <Glow />
    <At x={160} y={148} move="w-rise">
      <Phone>
        <rect x="-46" y="-90" width="92" height="56" rx="11" fill="#fde6e0" /><text x="-36" y="-71" fontSize="10.5" fontWeight="700" fill="#152c29">Amount</text>
        <g className="w-type"><text x="-36" y="-46" fontSize="23" fontWeight="800" fill="#c63c28">−₹120</text></g>
        <text x="-46" y="-13" fontSize="10.5" fontWeight="700" fill="#152c29">Category</text>
        {[['Dining', -27, 8, 38, true], ['Groceries', 21, 8, 50], ['Transport', -21, 32, 50], ['Health', 27, 32, 38]].map(([name, x, y, w, on]) => <g key={name}><rect className={on ? 'w-choose' : undefined} x={x - w / 2} y={y - 10} width={w} height="20" rx="10" fill={on ? '#10483d' : '#ebeee7'} /><text className={on ? 'w-chosen' : undefined} x={x} y={y + 3.5} textAnchor="middle" fontSize="8.5" fontWeight="700" fill={on ? '#f6f7f3' : '#152c29'}>{name}</text></g>)}
        <g className="w-press"><rect x="-46" y="66" width="92" height="30" rx="10" fill="#10483d" /><text y="85.5" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#f6f7f3">Save expense</text></g>
      </Phone>
    </At>
    <At x={58} y={84} move="w-pop" wait={450}><Badge icon={Utensils} tone="#c5f4d8" size={26} /></At>
    <At x={266} y={118} move="w-pop" wait={600}><Badge icon={ShoppingBasket} tone="#f2c14e" ink="#5f420b" /></At>
    <At x={62} y={196} move="w-pop" wait={750}><Badge icon={Bus} tone="#9cc3ff" ink="#17376b" /></At>
    <At x={228} y={226} move="w-pop" wait={1750}><circle className="w-ring" r="24" fill="none" stroke="#c5f4d8" strokeWidth="3" /><circle r="24" fill="#c5f4d8" stroke="#10483d" strokeWidth="4" /><Check x={-14} y={-14} width={28} height={28} color="#10483d" strokeWidth={3} /></At>
  </>
)
export const SafeScene = () => (
  <>
    <Glow />
    <circle className="w-orbit" cx="160" cy="150" r="118" fill="none" stroke="#c5f4d8" strokeOpacity="0.4" strokeWidth="1.5" strokeDasharray="3 9" strokeLinecap="round" />
    <At x={160} y={148} move="w-rise">
      <Phone>
        {[-84, 62, 80].map((y, i) => <rect key={y} x="-42" y={y} width={[52, 84, 60][i]} height="9" rx="4.5" fill="#dbe0d8" />)}
        <path d="M0 -58 42 -42V-6C42 21 24 37 0 47-24 37-42 21-42-6V-42Z" fill="#23907a" /><path d="M0 -58 42 -42V-6C42 21 24 37 0 47Z" fill="#10483d" opacity="0.28" />
        <g className="w-shut"><path d="M-11 -8V-18a11 11 0 0 1 22 0v10" fill="none" stroke="#f6f7f3" strokeWidth="5.5" strokeLinecap="round" /></g>
        <rect x="-18" y="-9" width="36" height="29" rx="7" fill="#f6f7f3" /><circle cy="3" r="3.5" fill="#10483d" /><path d="M0 4v6" stroke="#10483d" strokeWidth="3" strokeLinecap="round" />
      </Phone>
    </At>
    <At x={52} y={102} move="w-pop" wait={500}><Badge icon={Fingerprint} tone="#c5f4d8" size={26} /></At>
    <At x={270} y={96} move="w-pop" wait={680}><Badge icon={CloudOff} tone="#9cc3ff" ink="#17376b" /></At>
    <At x={262} y={214} move="w-pop" wait={860}><Badge icon={Archive} tone="#f2c14e" ink="#5f420b" size={26} /></At>
  </>
)
