import { CategoryIcon } from './CategoryIcon.jsx'

// An icon on a soft disc of its own colour. The name always stands beside it.
export const Glyph = ({ name, type, colour, className = 'size-9' }) => (
  <span className={`glyph grid shrink-0 place-items-center rounded-full ${className}`} style={{ '--glyph': colour }}><CategoryIcon name={name} type={type} /></span>
)
