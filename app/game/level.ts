/**
 * Turns the live page into a level: plain, serialisable block data (every word, image
 * and button is one block) plus two canvases that repaint the page for the textures.
 * Coordinates are document CSS pixels; 1 world unit = 1 px, page y becomes world z.
 */
export type BlockKind = 'word' | 'image' | 'button'

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface BlockDef {
  id: number
  kind: BlockKind
  label: string
  rect: Rect
  height: number
  hp: number
  color: string
  round: boolean
}

export interface Level {
  width: number
  height: number
  blocks: BlockDef[]
}

export interface PagePaint {
  atlas: HTMLCanvasElement
  floor: HTMLCanvasElement
}

interface Word {
  text: string
  rect: DOMRect
  el: Element
}

const SOLID = 'a, button, summary, img, svg'

const docRect = (r: DOMRect): Rect => ({
  x: r.left + scrollX,
  y: r.top + scrollY,
  w: r.width,
  h: r.height
})

/** Three.js colours have no alpha: rgba(r, g, b, a) becomes rgb(r, g, b). */
const opaque = (c: string) => c.replace(/rgba\((\d+),\s*(\d+),\s*(\d+),[^)]*\)/, 'rgb($1, $2, $3)')

const visible = (r: DOMRect) => r.width > 1 && r.height > 1

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Decorative page background: an image in an aria-hidden layer, or one that fills the screen. */
const isBackdrop = (el: Element) => {
  const r = el.getBoundingClientRect()
  return (
    el.tagName === 'IMG' &&
    (Boolean(el.closest('[aria-hidden="true"]')) ||
      (r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9))
  )
}

/** Content of a closed <details> still reports a size; it is not on screen. */
const collapsed = (el: Element) => Boolean(el.closest('details:not([open]) > :not(summary)'))

const shown = (el: Element) => visible(el.getBoundingClientRect()) && !collapsed(el)

const isTransparent = (color: string) =>
  color === 'transparent' || /,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color)

const radiusOf = (el: Element) => {
  const r = el.getBoundingClientRect()
  return Math.min(
    parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0,
    r.width / 2,
    r.height / 2
  )
}

const solidElements = (root: HTMLElement) =>
  [...root.querySelectorAll(SOLID)].filter(
    (el) => !el.parentElement?.closest(SOLID) && shown(el) && !isBackdrop(el)
  )

const solidBlock = (el: Element, id: number): BlockDef => {
  const r = el.getBoundingClientRect()
  const area = r.width * r.height
  if (el.tagName === 'IMG') {
    const big = r.width > 80
    return {
      id,
      kind: 'image',
      label: (el as HTMLImageElement).alt || '<img>',
      rect: docRect(r),
      height: big ? r.width * 0.6 : 10,
      hp: 50 + area * 0.012,
      color: '#9a8270',
      round: big && radiusOf(el) >= Math.min(r.width, r.height) / 2 - 1
    }
  }
  const style = getComputedStyle(el)
  return {
    id,
    kind: 'button',
    label:
      el.textContent?.trim() || el.getAttribute('aria-label') || `<${el.tagName.toLowerCase()}>`,
    rect: docRect(r),
    height: clamp(r.height * 0.6, 10, 30),
    hp: 60 + area * 0.012,
    color: opaque(isTransparent(style.backgroundColor) ? style.color : style.backgroundColor),
    round: false
  }
}

const textNodes = (root: HTMLElement) => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  return nodes.filter((n) => n.parentElement && !collapsed(n.parentElement) && n.data.trim())
}

const wordsOf = (node: Text): Word[] =>
  [...node.data.matchAll(/\S+/g)].flatMap((m) => {
    const range = document.createRange()
    range.setStart(node, m.index)
    range.setEnd(node, m.index + m[0].length)
    return [...range.getClientRects()]
      .filter(visible)
      .map((rect) => ({ text: m[0], rect, el: node.parentElement as Element }))
  })

const allWords = (root: HTMLElement) => textNodes(root).flatMap(wordsOf)

const wordBlock = (w: Word, id: number): BlockDef => {
  const style = getComputedStyle(w.el)
  return {
    id,
    kind: 'word',
    label: w.text,
    rect: docRect(w.rect),
    height: (parseFloat(style.fontSize) || 16) * 0.9,
    hp: 20 + w.rect.width * w.rect.height * 0.012,
    color: opaque(style.color),
    round: false
  }
}

export const readLevel = (root: HTMLElement): Level => {
  const solids = solidElements(root).map(solidBlock)
  const words = allWords(root)
    .filter((w) => !w.el.closest(SOLID))
    .map((w, i) => wordBlock(w, solids.length + i))
  const doc = document.documentElement
  return {
    width: Math.max(doc.scrollWidth, innerWidth),
    height: Math.max(doc.scrollHeight, innerHeight),
    blocks: [...solids, ...words]
  }
}

// ---------- painting ----------

const sameOrigin = (src: string) => new URL(src, location.href).origin === location.origin

/** Object-fit: cover. Uses a bitmap: an <img> from a 2x srcset reports half its real pixel size. */
const drawCover = (ctx: CanvasRenderingContext2D, bmp: ImageBitmap, r: Rect) => {
  const s = Math.max(r.w / bmp.width, r.h / bmp.height)
  const sw = r.w / s
  const sh = r.h / s
  ctx.drawImage(bmp, (bmp.width - sw) / 2, (bmp.height - sh) / 2, sw, sh, r.x, r.y, r.w, r.h)
}

const canvasFor = (level: Level, scale: number) => {
  const c = document.createElement('canvas')
  c.width = Math.round(level.width * scale)
  c.height = Math.round(level.height * scale)
  const ctx = c.getContext('2d') as CanvasRenderingContext2D
  ctx.scale(scale, scale)
  return { c, ctx }
}

const paintBackdrop = async (ctx: CanvasRenderingContext2D, root: HTMLElement, level: Level) => {
  ctx.fillStyle = getComputedStyle(document.body).backgroundColor
  ctx.fillRect(0, 0, level.width, level.height)
  const img = [...root.querySelectorAll('img')].find(isBackdrop)
  if (!img?.complete || !img.naturalWidth || !sameOrigin(img.currentSrc)) return
  const bmp = await createImageBitmap(img)
  drawCover(ctx, bmp, { x: 0, y: 0, w: level.width, h: level.height })
  // The real backdrop is fixed to the viewport; repaint that part exactly as seen.
  drawCover(ctx, bmp, docRect(img.getBoundingClientRect()))
}

const paintBackgrounds = (
  ctx: CanvasRenderingContext2D,
  root: HTMLElement,
  withSolids: boolean
) => {
  for (const el of [root, ...root.querySelectorAll('*')]) {
    const r = el.getBoundingClientRect()
    const bg = getComputedStyle(el).backgroundColor
    if (!shown(el) || isTransparent(bg) || (!withSolids && el.closest(SOLID))) continue
    const d = docRect(r)
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.roundRect(d.x, d.y, d.w, d.h, radiusOf(el))
    ctx.fill()
  }
}

const paintImages = async (ctx: CanvasRenderingContext2D, root: HTMLElement) => {
  for (const img of root.querySelectorAll('img')) {
    const r = img.getBoundingClientRect()
    if (
      !shown(img) ||
      isBackdrop(img) ||
      !img.complete ||
      !img.naturalWidth ||
      !sameOrigin(img.currentSrc)
    )
      continue
    // Some images (an SVG without a size) cannot become a bitmap; leave those out.
    const bmp = await createImageBitmap(img).catch(() => null)
    if (!bmp) continue
    const d = docRect(r)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(d.x, d.y, d.w, d.h, radiusOf(img))
    ctx.clip()
    drawCover(ctx, bmp, d)
    ctx.restore()
  }
}

const svgImage = async (svg: SVGSVGElement) => {
  const r = svg.getBoundingClientRect()
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(r.width))
  clone.setAttribute('height', String(r.height))
  const markup = new XMLSerializer()
    .serializeToString(clone)
    .replaceAll('currentColor', getComputedStyle(svg).color)
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  await img.decode()
  return { img, rect: docRect(r) }
}

const paintSvgs = async (ctx: CanvasRenderingContext2D, root: HTMLElement) => {
  const svgs = [...root.querySelectorAll('svg')].filter(shown)
  const loaded = await Promise.allSettled(svgs.map(svgImage))
  for (const l of loaded) {
    if (l.status === 'fulfilled')
      ctx.drawImage(l.value.img, l.value.rect.x, l.value.rect.y, l.value.rect.w, l.value.rect.h)
  }
}

const paintText = (ctx: CanvasRenderingContext2D, root: HTMLElement) => {
  ctx.textBaseline = 'alphabetic'
  for (const w of allWords(root)) {
    const style = getComputedStyle(w.el)
    ctx.font = style.font || `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
    ctx.fillStyle = style.color
    const m = ctx.measureText(w.text)
    const d = docRect(w.rect)
    const glyphs = m.fontBoundingBoxAscent + m.fontBoundingBoxDescent
    ctx.fillText(w.text, d.x, d.y + (d.h - glyphs) / 2 + m.fontBoundingBoxAscent)
  }
}

/** Repaints the page: `atlas` has everything, `floor` only what stays flat on the ground. */
export const paintPage = async (
  root: HTMLElement,
  level: Level,
  maxSize: number
): Promise<PagePaint> => {
  await document.fonts.ready
  const scale = Math.min(devicePixelRatio || 1, 2, maxSize / Math.max(level.width, level.height))
  const atlas = canvasFor(level, scale)
  const floor = canvasFor(level, scale)
  await paintBackdrop(atlas.ctx, root, level)
  await paintBackdrop(floor.ctx, root, level)
  paintBackgrounds(atlas.ctx, root, true)
  paintBackgrounds(floor.ctx, root, false)
  await paintImages(atlas.ctx, root)
  await paintSvgs(atlas.ctx, root)
  paintText(atlas.ctx, root)
  return { atlas: atlas.c, floor: floor.c }
}
