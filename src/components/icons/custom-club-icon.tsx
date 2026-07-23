import { cn } from '@/lib/utils'

export function CustomClubIcon({ className, style, alt = 'Club Icon', ...props }: any) {
  return (
    <img 
      src="/club_icon.png" 
      alt={alt}
      className={cn("w-5 h-5 object-contain inline-block shrink-0 select-none pointer-events-none", className)}
      style={style}
      {...props}
    />
  )
}
