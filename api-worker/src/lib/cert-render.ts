import { initWasm, Resvg } from '@resvg/resvg-wasm'
// @ts-ignore - wrangler resolves .wasm imports as a WebAssembly.Module
import resvgWasmModule from '@resvg/resvg-wasm/index_bg.wasm'
// satori's default build decodes yoga's WASM from a base64 string at runtime,
// which Workers blocks (no dynamic Wasm code generation). The standalone
// build defers that to us, so we statically import the module instead.
import satori, { init as initSatoriYoga } from 'satori/standalone'
// @ts-ignore - wrangler resolves .wasm imports as a WebAssembly.Module
import yogaWasmModule from 'satori/yoga.wasm'

let wasmReady: Promise<void> | null = null
function ensureWasm(): Promise<void> {
  if (!wasmReady) {
    wasmReady = Promise.all([initWasm(resvgWasmModule), initSatoriYoga(yogaWasmModule)]).then(() => undefined)
  }
  return wasmReady
}

let fontPromise: Promise<ArrayBuffer> | null = null
async function getFont(): Promise<ArrayBuffer> {
  if (!fontPromise) {
    fontPromise = (async () => {
      const css = await fetch('https://fonts.googleapis.com/css2?family=Inter:wght@700').then((r) => r.text())
      const url = css.match(/url\((https:\/\/[^)]+)\)/)?.[1]
      if (!url) throw new Error('font URL not found in Google Fonts CSS')
      const fontRes = await fetch(url)
      return fontRes.arrayBuffer() as Promise<ArrayBuffer>
    })()
  }
  return fontPromise
}

export interface CertRenderOptions {
  templateDataUri: string
  width: number
  height: number
  name: string
  x: number
  y: number
  fontSize: number
  color: string
}

export async function renderCertificatePng(opts: CertRenderOptions): Promise<Buffer> {
  await ensureWasm()
  const font = await getFont()

  const vnode = {
    type: 'div',
    props: {
      style: { width: opts.width, height: opts.height, display: 'flex', position: 'relative' },
      children: [
        {
          type: 'img',
          props: {
            src: opts.templateDataUri,
            width: opts.width,
            height: opts.height,
            style: { position: 'absolute', top: 0, left: 0 },
          },
        },
        {
          type: 'div',
          props: {
            style: {
              position: 'absolute',
              left: opts.x,
              top: opts.y,
              transform: 'translate(-50%, -50%)',
              color: opts.color,
              fontSize: opts.fontSize,
              fontWeight: 700,
              display: 'flex',
              whiteSpace: 'nowrap',
            },
            children: opts.name,
          },
        },
      ],
    },
  }

  const svg = await satori(vnode as any, {
    width: opts.width,
    height: opts.height,
    fonts: [{ name: 'Inter', data: font, weight: 700, style: 'normal' }],
  })

  const resvg = new Resvg(svg)
  const rendered = resvg.render()
  const pngBuffer = Buffer.from(rendered.asPng())
  rendered.free()
  resvg.free()
  return pngBuffer
}
