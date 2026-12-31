import { Banknote, ChevronRight, Landmark } from 'lucide-react'
import { Link } from 'react-router'
import { Money } from '../../components/Money.jsx'

// "HDFC Savings account" reads as "HDFC" in a narrow list, unless another account would then look the same.
export function shortNames(accounts) {
  const cut = name => name.replace(/(\s+(savings|current|salary|bank|account|a\/c))+$/i, '') || name
  const short = accounts.map(a => /^savings account$/i.test(a.name) ? 'Savings' : cut(a.name))
  return new Map(accounts.map((a, i) => [a.id, short.filter(s => s === short[i]).length > 1 ? a.name : short[i]]))
}
// The largest banks, then cash. What does not fit is counted.
export function pickAccounts(accounts, room) {
  const sorted = [...accounts].sort((a, b) => b.balancePaise - a.balancePaise)
  const banks = sorted.filter(a => a.type !== 'cash')
  const cash = sorted.filter(a => a.type === 'cash')
  if (accounts.length <= room) return { shown: [...banks, ...cash], more: 0 }
  const top = banks.slice(0, room - Math.min(1, cash.length))
  const shown = [...top, ...cash.slice(0, room - top.length)]
  return { shown, more: accounts.length - shown.length }
}
export function InAccounts({ accounts, room, className, listClassName }) {
  const { shown, more } = pickAccounts(accounts, room)
  const names = shortNames(accounts)
  return (
    <Link to="/accounts" data-testid="in-accounts" className={`block text-[13px] leading-[18px] ${className}`}>
      <span className="flex items-center justify-between font-semibold text-mint">In accounts<ChevronRight className="size-[15px]" aria-hidden="true" /></span>
      <ul className={`mt-1.5 ${listClassName}`}>
        {shown.map(a => {
          const Icon = a.type === 'cash' ? Banknote : Landmark
          return <li key={a.id} className="flex items-center gap-1"><Icon className="size-3.5 shrink-0 text-[#bcd3c8]" aria-hidden="true" /><span className="min-w-0 flex-1 truncate text-[#d5e4dc]">{names.get(a.id)}</span> <Money paise={a.balancePaise} className="font-semibold" /></li>
        })}
      </ul>
      {more > 0 && <span className="mt-1 block font-semibold text-mint">+{more} more</span>}
    </Link>
  )
}
