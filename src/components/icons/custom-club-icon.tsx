import { cn } from '@/lib/utils'

export function CustomClubIcon({ className, style, alt = 'Club Icon', ...props }: any) {
  return (
    <div 
      className={cn("inline-block shrink-0 select-none", className)}
      style={{
        backgroundColor: 'currentColor',
        WebkitMaskImage: 'url("/club-icon.ico")',
        WebkitMaskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskImage: 'url("/club-icon.ico")',
        maskSize: 'contain',
        maskRepeat: 'no-repeat',
        maskPosition: 'center',
        ...style
      }}
      role="img"
      aria-label={alt}
      {...props}
    />
  )
}
