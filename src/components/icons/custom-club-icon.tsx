import { cn } from '@/lib/utils'

export function CustomClubIcon({ className, alt, style, ...props }: any) {
  return (
    <img 
      src="/club_icon.png" 
      alt={alt || "Club Icon"}
      className={cn("object-contain shrink-0 select-none pointer-events-none", className)}
      style={style}
      {...props}
    />
  )
}
