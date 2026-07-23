import { cn } from '@/lib/utils'

export function CustomClubIcon({ className, style, alt = 'Club Icon', ...props }: any) {
  return (
    <img 
      src="/club-icon.ico" 
      alt={alt}
      className={cn("w-8.5 h-8.5 object-contain inline-block shrink-0 select-none pointer-events-none transition-all scale-150 dark:brightness-200 dark:contrast-125", className)}
      style={style}
      {...props}
    />
  )
}
