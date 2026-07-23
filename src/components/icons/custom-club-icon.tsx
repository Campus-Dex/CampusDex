export function CustomClubIcon({ className, alt, src, style, ...props }: any) {
  return (
    <div 
      className={className} 
      style={{ 
        backgroundColor: 'currentColor',
        WebkitMaskImage: 'url("/club_icon.png")',
        WebkitMaskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskImage: 'url("/club_icon.png")',
        maskSize: 'contain',
        maskRepeat: 'no-repeat',
        maskPosition: 'center',
        ...style
      }}
      role="img"
      aria-label="Club Icon"
      {...props} 
    />
  )
}
