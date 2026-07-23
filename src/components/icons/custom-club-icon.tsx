import { cn } from '@/lib/utils'

export function CustomClubIcon({ className, style, alt = 'Club Icon', ...props }: any) {
  return (
    <img 
      src="/club_icon.png" 
      alt={alt}
      className={cn("object-contain inline-block shrink-0 select-none pointer-events-none", className)}
      style={style}
      {...props}
    />
  )
}
