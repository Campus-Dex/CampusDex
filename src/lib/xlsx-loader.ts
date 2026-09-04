export async function loadXLSX(): Promise<any> {
  if (typeof window === 'undefined') return null
  if ((window as any).XLSX) return (window as any).XLSX

  return new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-xlsx-script="true"]')
    if (existing) {
      if ((window as any).XLSX) return resolve((window as any).XLSX)
      existing.addEventListener('load', () => resolve((window as any).XLSX))
      existing.addEventListener('error', () => reject(new Error('Failed to load XLSX script')))
      return
    }

    const script = document.createElement('script')
    script.src = '/vendor/xlsx.full.min.js'
    script.dataset.xlsxScript = 'true'
    script.async = true
    script.onload = () => resolve((window as any).XLSX)
    script.onerror = () => {
      const fallback = document.createElement('script')
      fallback.src = 'https://cdn.sheetjs.com/xlsx-0.18.5/package/dist/xlsx.full.min.js'
      fallback.onload = () => resolve((window as any).XLSX)
      fallback.onerror = () => reject(new Error('Failed to load SheetJS XLSX library'))
      document.head.appendChild(fallback)
    }
    document.head.appendChild(script)
  })
}
