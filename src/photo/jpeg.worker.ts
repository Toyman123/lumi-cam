import { JpegEncoder } from './jpeg'

export type ToWorker = { type: 'start'; width: number; height: number } | { type: 'strip'; pixels: Uint8Array; rows: number } | { type: 'finish' }
export type FromWorker = { type: 'strip'; pixels: Uint8Array } | { type: 'done'; blob: Blob }

const scope = self as unknown as { onmessage: (e: MessageEvent<ToWorker>) => void; postMessage: (m: FromWorker, t?: Transferable[]) => void }
let encoder: JpegEncoder | null = null
scope.onmessage = ({ data }) => {
  if (data.type === 'start') encoder = new JpegEncoder(data.width, data.height)
  else if (data.type === 'strip') { encoder!.add(data.pixels, data.rows); scope.postMessage({ type: 'strip', pixels: data.pixels }, [data.pixels.buffer]) }
  else { scope.postMessage({ type: 'done', blob: encoder!.finish() }); encoder = null }
}
