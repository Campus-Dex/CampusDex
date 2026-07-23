import { cn } from '@/lib/utils'

export function CustomClubIcon({ className, style, alt = 'Club Icon', ...props }: any) {
  return (
    <img 
      src="/club_icon.png" 
      alt={alt}
      className={cn("w-6 h-6 object-contain inline-block shrink-0 select-none pointer-events-none transition-all dark:brightness-200 dark:contrast-125", className)}
      style={style}
      {...props}
    />
  )
}
