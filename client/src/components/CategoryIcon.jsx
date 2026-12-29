import { ArrowLeftRight, HandCoins, Book, Briefcase, Bus, Car, Clapperboard, Coins, CreditCard, Dumbbell, Fuel, Gift, GraduationCap, HeartPulse, House, Landmark, PawPrint, Percent, Plane, ShoppingBag, ShoppingBasket, Smartphone, Tag, Users, Utensils, Zap } from 'lucide-react'

export const ICONS = {
  tag: Tag, utensils: Utensils, 'shopping-basket': ShoppingBasket, bus: Bus, car: Car, fuel: Fuel, house: House, zap: Zap, 'shopping-bag': ShoppingBag, 'heart-pulse': HeartPulse,
  clapperboard: Clapperboard, users: Users, landmark: Landmark, plane: Plane, briefcase: Briefcase, percent: Percent, coins: Coins, gift: Gift, book: Book,
  'graduation-cap': GraduationCap, dumbbell: Dumbbell, smartphone: Smartphone, 'paw-print': PawPrint
}
export function CategoryIcon({ name, type, className = 'size-[18px]' }) {
  const Icon = type === 'transfer' ? ArrowLeftRight : type === 'repayment' ? CreditCard : type === 'payback' ? HandCoins : ICONS[name] ?? Tag
  return <Icon className={`shrink-0 ${className}`} strokeWidth={1.8} aria-hidden="true" />
}
