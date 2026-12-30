import { ArrowLeftRight, CalendarCheck, CalendarClock, ChartNoAxesColumn, Ellipsis, HandCoins, LayoutDashboard, PieChart, Settings, Target, Wallet } from 'lucide-react'

// Each page keeps one icon, in the tab bar, on More and in its own top bar.
export const PAGE_ICONS = { overview: LayoutDashboard, transactions: ArrowLeftRight, bills: CalendarClock, more: Ellipsis, accounts: Wallet, budgets: PieChart, goals: Target, owed: HandCoins, reports: ChartNoAxesColumn, summary: CalendarCheck, settings: Settings }
