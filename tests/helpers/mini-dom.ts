// Minimal, zero-dependency DOM shim for testing createPanels in Vitest (Node environment).

const VOID_TAGS = new Set(['img', 'input', 'br', 'hr', 'meta', 'link'])

function decodeEntities(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|#39);/g, (_, code: string) => {
    switch (code) {
      case 'amp':
        return '&'
      case 'lt':
        return '<'
      case 'gt':
        return '>'
      case 'quot':
        return '"'
      case '#39':
        return "'"
      default:
        return _
    }
  })
}

function toDataAttr(prop: string): string {
  return 'data-' + prop.replace(/[A-Z]/g, (ch) => '-' + ch.toLowerCase())
}

function toDatasetKey(attrName: string): string {
  return attrName.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase())
}

export class MiniEvent {
  readonly type: string
  target: MiniNode | null = null
  key = ''
  propagationStopped = false
  defaultPrevented = false

  constructor(type: string, init?: { key?: string }) {
    this.type = type
    if (init?.key) this.key = init.key
  }

  stopPropagation() {
    this.propagationStopped = true
  }

  preventDefault() {
    this.defaultPrevented = true
  }
}

export class MiniNode {
  readonly nodeType: number
  readonly nodeName: string
  nodeValue: string | null
  parentNode: MiniElement | null = null
  childNodes: MiniNode[] = []
  ownerDocument: MiniDocument | null = null

  constructor(nodeType: number, nodeName: string, nodeValue: string | null = null) {
    this.nodeType = nodeType
    this.nodeName = nodeName
    this.nodeValue = nodeValue
  }

  get parentElement(): MiniElement | null {
    return this.parentNode
  }

  get isConnected(): boolean {
    let cur: MiniNode | null = this
    while (cur.parentNode) cur = cur.parentNode
    return Boolean(this.ownerDocument && cur === this.ownerDocument.documentElement)
  }

  get lastChild(): MiniNode | null {
    return this.childNodes.length ? this.childNodes[this.childNodes.length - 1]! : null
  }

  get textContent(): string {
    if (this.nodeType === 3) return this.nodeValue ?? ''
    return this.childNodes.map((n) => n.textContent).join('')
  }

  set textContent(value: string) {
    if (this.nodeType === 3) {
      this.nodeValue = value
      return
    }
    for (const child of this.childNodes) child.parentNode = null
    this.childNodes = value ? [new MiniText(value, this.ownerDocument)] : []
    for (const child of this.childNodes) child.parentNode = this as unknown as MiniElement
  }

  remove() {
    if (!this.parentNode) return
    const doc = this.ownerDocument
    const lostFocus = Boolean(doc?.activeElement && this.contains(doc.activeElement))
    const idx = this.parentNode.childNodes.indexOf(this)
    if (idx >= 0) this.parentNode.childNodes.splice(idx, 1)
    this.parentNode = null
    if (lostFocus && doc) doc.activeElement = doc.body
  }

  contains(other: MiniNode | null): boolean {
    let cur: MiniNode | null = other
    while (cur) {
      if (cur === this) return true
      cur = cur.parentNode
    }
    return false
  }

  cloneNode(deep = false): MiniNode {
    const copy = new MiniNode(this.nodeType, this.nodeName, this.nodeValue)
    copy.ownerDocument = this.ownerDocument
    if (deep) {
      copy.childNodes = this.childNodes.map((c) => c.cloneNode(true))
    }
    return copy
  }

  isEqualNode(other: MiniNode | null): boolean {
    if (!other || this.nodeType !== other.nodeType || this.nodeName !== other.nodeName) return false
    if (this.nodeValue !== other.nodeValue) return false
    if (this instanceof MiniElement && other instanceof MiniElement) {
      if (this.attrs.size !== other.attrs.size) return false
      for (const [k, v] of this.attrs) {
        if (other.attrs.get(k) !== v) return false
      }
    }
    if (this.childNodes.length !== other.childNodes.length) return false
    for (let i = 0; i < this.childNodes.length; i++) {
      if (!this.childNodes[i]!.isEqualNode(other.childNodes[i]!)) return false
    }
    return true
  }
}

export class MiniText extends MiniNode {
  constructor(text: string, doc: MiniDocument | null = null) {
    super(3, '#text', text)
    this.ownerDocument = doc
  }

  override cloneNode(): MiniText {
    return new MiniText(this.nodeValue ?? '', this.ownerDocument)
  }
}

type Listener = (event: MiniEvent) => void

export class MiniElement extends MiniNode {
  readonly tagName: string
  readonly attrs = new Map<string, string>()
  private listeners = new Map<string, Listener[]>()
  scrollTop = 0
  scrollLeft = 0
  readonly dataset: Record<string, string | undefined>
  readonly classList: {
    add: (...names: string[]) => void
    remove: (...names: string[]) => void
    contains: (name: string) => boolean
    toggle: (name: string, force?: boolean) => boolean
  }

  constructor(tagName: string, doc: MiniDocument | null = null) {
    super(1, tagName.toUpperCase(), null)
    this.tagName = tagName.toUpperCase()
    this.ownerDocument = doc
    const self = this
    this.dataset = new Proxy({} as Record<string, string | undefined>, {
      get(_, prop) {
        if (typeof prop !== 'string') return undefined
        const name = toDataAttr(prop)
        return self.attrs.has(name) ? self.attrs.get(name) : undefined
      },
      set(_, prop, val) {
        if (typeof prop === 'string') {
          const name = toDataAttr(prop)
          if (val === undefined) self.attrs.delete(name)
          else self.attrs.set(name, String(val))
        }
        return true
      },
      deleteProperty(_, prop) {
        if (typeof prop === 'string') self.attrs.delete(toDataAttr(prop))
        return true
      },
      has(_, prop) {
        return typeof prop === 'string' && self.attrs.has(toDataAttr(prop))
      },
      ownKeys() {
        return [...self.attrs.keys()].filter((k) => k.startsWith('data-')).map(toDatasetKey)
      },
      getOwnPropertyDescriptor(_, prop) {
        if (typeof prop === 'string' && self.attrs.has(toDataAttr(prop))) {
          return { configurable: true, enumerable: true, value: self.attrs.get(toDataAttr(prop)) }
        }
        return undefined
      },
    })
    this.classList = {
      add: (...names: string[]) => {
        const set = new Set(self.classTokens())
        for (const n of names) if (n) set.add(n)
        self.attrs.set('class', [...set].join(' '))
      },
      remove: (...names: string[]) => {
        const set = new Set(self.classTokens())
        for (const n of names) set.delete(n)
        if (set.size) self.attrs.set('class', [...set].join(' '))
        else self.attrs.delete('class')
      },
      contains: (name: string) => self.classTokens().includes(name),
      toggle: (name: string, force?: boolean) => {
        const has = self.classTokens().includes(name)
        const shouldAdd = force !== undefined ? force : !has
        if (shouldAdd) self.classList.add(name)
        else self.classList.remove(name)
        return shouldAdd
      },
    }
  }

  private classTokens(): string[] {
    return (this.attrs.get('class') ?? '').split(/\s+/).filter(Boolean)
  }

  get id(): string {
    return this.attrs.get('id') ?? ''
  }
  set id(val: string) {
    if (val) this.attrs.set('id', String(val))
    else this.attrs.delete('id')
  }

  get className(): string {
    return this.attrs.get('class') ?? ''
  }
  set className(val: string) {
    if (val) this.attrs.set('class', String(val))
    else this.attrs.delete('class')
  }

  get hidden(): boolean {
    return this.attrs.has('hidden')
  }
  set hidden(val: boolean) {
    if (val) this.attrs.set('hidden', '')
    else this.attrs.delete('hidden')
  }

  get tabIndex(): number {
    return Number(this.attrs.get('tabindex') ?? -1)
  }
  set tabIndex(val: number) {
    this.attrs.set('tabindex', String(val))
  }

  setAttribute(name: string, value: string) {
    this.attrs.set(name.toLowerCase(), String(value))
  }
  getAttribute(name: string): string | null {
    const key = name.toLowerCase()
    return this.attrs.has(key) ? this.attrs.get(key)! : null
  }
  hasAttribute(name: string): boolean {
    return this.attrs.has(name.toLowerCase())
  }
  removeAttribute(name: string) {
    this.attrs.delete(name.toLowerCase())
  }
  getAttributeNames(): string[] {
    return [...this.attrs.keys()]
  }

  append(...nodes: MiniNode[]) {
    for (const node of nodes) {
      node.remove()
      node.parentNode = this
      node.ownerDocument = this.ownerDocument
      this.childNodes.push(node)
    }
  }

  replaceChild(newChild: MiniNode, oldChild: MiniNode): MiniNode {
    const idx = this.childNodes.indexOf(oldChild)
    if (idx < 0) throw new Error('Child not found')
    const doc = this.ownerDocument
    const lostFocus = Boolean(doc?.activeElement && oldChild.contains(doc.activeElement))
    newChild.remove()
    oldChild.parentNode = null
    newChild.parentNode = this
    newChild.ownerDocument = this.ownerDocument
    this.childNodes[idx] = newChild
    if (lostFocus && doc) doc.activeElement = doc.body
    return oldChild
  }

  override cloneNode(deep = false): MiniElement {
    const copy = createElementByTag(this.tagName.toLowerCase(), this.ownerDocument)
    for (const [k, v] of this.attrs) copy.attrs.set(k, v)
    if (deep) {
      for (const child of this.childNodes) {
        copy.append(child.cloneNode(true))
      }
    }
    return copy
  }

  get innerHTML(): string {
    return this.childNodes
      .map((n) => (n instanceof MiniElement ? n.outerHTML : (n.nodeValue ?? '')))
      .join('')
  }

  set innerHTML(markup: string) {
    for (const c of this.childNodes) c.parentNode = null
    this.childNodes = []
    parseFragment(markup, this, this.ownerDocument)
  }

  get outerHTML(): string {
    const tag = this.tagName.toLowerCase()
    const attrStr = [...this.attrs.entries()]
      .map(([k, v]) => (v === '' ? ` ${k}` : ` ${k}="${v}"`))
      .join('')
    if (VOID_TAGS.has(tag)) return `<${tag}${attrStr}>`
    return `<${tag}${attrStr}>${this.innerHTML}</${tag}>`
  }

  onclick: ((event: MiniEvent) => void) | null = null

  focus(_options?: { preventScroll?: boolean }) {
    if (this.ownerDocument) this.ownerDocument.activeElement = this
  }

  blur() {
    if (this.ownerDocument && this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = this.ownerDocument.body
    }
  }

  scrollTo(x: number, y: number) {
    this.scrollLeft = x
    this.scrollTop = y
  }

  addEventListener(type: string, listener: Listener, options?: boolean | { capture?: boolean }) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture)
    const key = (capture ? 'capture:' : 'bubble:') + type
    const list = this.listeners.get(key) ?? []
    list.push(listener)
    this.listeners.set(key, list)
  }

  invokeListeners(type: string, event: MiniEvent, capture: boolean) {
    const key = (capture ? 'capture:' : 'bubble:') + type
    const list = this.listeners.get(key)
    if (list) {
      for (const fn of [...list]) fn(event)
    }
    if (!capture && type === 'click' && this.onclick) {
      this.onclick(event)
    }
  }

  dispatchEvent(event: MiniEvent): boolean {
    if (!event.target) event.target = this
    const chain: Array<MiniElement | MiniDocument> = []
    let cur: MiniElement | null = this
    while (cur) {
      chain.push(cur)
      cur = cur.parentNode
    }
    if (this.ownerDocument && chain[chain.length - 1] === this.ownerDocument.documentElement) {
      chain.push(this.ownerDocument)
    }
    for (let i = chain.length - 1; i >= 0 && !event.propagationStopped; i--) {
      chain[i]!.invokeListeners(event.type, event, true)
    }
    for (let i = 0; i < chain.length && !event.propagationStopped; i++) {
      chain[i]!.invokeListeners(event.type, event, false)
    }
    return !event.defaultPrevented
  }

  matches(selector: string): boolean {
    return selector
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .some((part) => matchChain(this, part.split(/\s+/)))
  }

  closest<T extends MiniElement = MiniElement>(selector: string): T | null {
    let cur: MiniElement | null = this
    while (cur) {
      if (cur.matches(selector)) return cur as T
      cur = cur.parentNode
    }
    return null
  }

  querySelector<T extends MiniElement = MiniElement>(selector: string): T | null {
    for (const child of this.childNodes) {
      if (child instanceof MiniElement) {
        if (child.matches(selector)) return child as T
        const nested = child.querySelector<T>(selector)
        if (nested) return nested
      }
    }
    return null
  }

  querySelectorAll<T extends MiniElement = MiniElement>(selector: string): T[] {
    const found: T[] = []
    const walk = (el: MiniElement) => {
      for (const child of el.childNodes) {
        if (child instanceof MiniElement) {
          if (child.matches(selector)) found.push(child as T)
          walk(child)
        }
      }
    }
    walk(this)
    return found
  }
}

export class MiniButtonElement extends MiniElement {
  get disabled(): boolean {
    return this.attrs.has('disabled')
  }
  set disabled(val: boolean) {
    if (val) this.attrs.set('disabled', '')
    else this.attrs.delete('disabled')
  }
  click() {
    if (this.disabled) return
    this.dispatchEvent(new MiniEvent('click'))
  }
}

export class MiniInputElement extends MiniElement {
  value = ''
  type = 'text'
  max = ''
  min = ''
  step = ''
  files: File[] | null = null
  override setAttribute(name: string, value: string) {
    super.setAttribute(name, value)
    if (name.toLowerCase() === 'value') this.value = value
    if (name.toLowerCase() === 'type') this.type = value
  }
  get disabled(): boolean {
    return this.attrs.has('disabled')
  }
  set disabled(val: boolean) {
    if (val) this.attrs.set('disabled', '')
    else this.attrs.delete('disabled')
  }
  click() {
    if (this.disabled) return
    this.dispatchEvent(new MiniEvent('click'))
  }
}

export class MiniSelectElement extends MiniElement {
  value = ''
  get disabled(): boolean {
    return this.attrs.has('disabled')
  }
  set disabled(val: boolean) {
    if (val) this.attrs.set('disabled', '')
    else this.attrs.delete('disabled')
  }
}

function createElementByTag(tag: string, doc: MiniDocument | null): MiniElement {
  const lower = tag.toLowerCase()
  if (lower === 'button') return new MiniButtonElement(lower, doc)
  if (lower === 'input') return new MiniInputElement(lower, doc)
  if (lower === 'select') return new MiniSelectElement(lower, doc)
  return new MiniElement(lower, doc)
}

function matchSimple(el: MiniElement, simple: string): boolean {
  let rest = simple
  const tagMatch = /^[a-zA-Z0-9-]+/.exec(rest)
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false
    rest = rest.slice(tagMatch[0].length)
  }
  while (rest.length > 0) {
    if (rest.startsWith('.')) {
      const cls = /^\.([a-zA-Z0-9_-]+)/.exec(rest)
      if (!cls || !el.classList.contains(cls[1]!)) return false
      rest = rest.slice(cls[0].length)
    } else if (rest.startsWith('#')) {
      const id = /^#([a-zA-Z0-9_-]+)/.exec(rest)
      if (!id || el.getAttribute('id') !== id[1]) return false
      rest = rest.slice(id[0].length)
    } else if (rest.startsWith('[')) {
      const end = rest.indexOf(']')
      if (end < 0) return false
      const inside = rest.slice(1, end)
      const eq = inside.indexOf('=')
      if (eq < 0) {
        if (!el.hasAttribute(inside.trim())) return false
      } else {
        const attrName = inside.slice(0, eq).trim()
        const rawVal = inside.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '')
        if (el.getAttribute(attrName) !== rawVal) return false
      }
      rest = rest.slice(end + 1)
    } else {
      return false
    }
  }
  return true
}

function matchChain(el: MiniElement, parts: string[]): boolean {
  if (!parts.length) return false
  if (!matchSimple(el, parts[parts.length - 1]!)) return false
  let cur: MiniElement | null = el.parentNode
  for (let i = parts.length - 2; i >= 0; i--) {
    while (cur && !matchSimple(cur, parts[i]!)) cur = cur.parentNode
    if (!cur) return false
    cur = cur.parentNode
  }
  return true
}

function parseAttributes(raw: string, el: MiniElement) {
  const attrRegex = /([a-zA-Z0-9_:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let m: RegExpExecArray | null
  while ((m = attrRegex.exec(raw))) {
    const name = m[1]!
    const val = m[2] ?? m[3] ?? m[4] ?? ''
    el.setAttribute(name, decodeEntities(val))
  }
}

function parseFragment(markup: string, root: MiniElement, doc: MiniDocument | null) {
  const stack: MiniElement[] = [root]
  const tagRegex = /<\/?([a-zA-Z0-9-]+)([^>]*?)(\/?)>/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = tagRegex.exec(markup))) {
    if (match.index > lastIndex) {
      const text = decodeEntities(markup.slice(lastIndex, match.index))
      if (text) stack[stack.length - 1]!.append(new MiniText(text, doc))
    }
    const full = match[0]
    const tag = match[1]!.toLowerCase()
    const attrPart = match[2] ?? ''
    const selfClose = match[3] === '/' || VOID_TAGS.has(tag)
    if (full.startsWith('</')) {
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i]!.tagName.toLowerCase() === tag) {
          stack.length = i
          break
        }
      }
    } else {
      const el = createElementByTag(tag, doc)
      parseAttributes(attrPart, el)
      stack[stack.length - 1]!.append(el)
      if (!selfClose) stack.push(el)
    }
    lastIndex = tagRegex.lastIndex
  }
  if (lastIndex < markup.length) {
    const tail = decodeEntities(markup.slice(lastIndex))
    if (tail) stack[stack.length - 1]!.append(new MiniText(tail, doc))
  }
}

export class MiniDocument {
  readonly documentElement: MiniElement
  readonly body: MiniElement
  activeElement: MiniElement | null = null
  private listeners = new Map<string, Listener[]>()

  constructor() {
    this.documentElement = new MiniElement('html', this)
    this.documentElement.dataset.offline = 'ready'
    this.body = new MiniElement('body', this)
    this.documentElement.append(this.body)
    this.activeElement = this.body
  }

  createElement(tag: string): MiniElement {
    return createElementByTag(tag, this)
  }

  addEventListener(type: string, listener: Listener, options?: boolean | { capture?: boolean }) {
    const capture = typeof options === 'boolean' ? options : Boolean(options?.capture)
    const key = (capture ? 'capture:' : 'bubble:') + type
    const list = this.listeners.get(key) ?? []
    list.push(listener)
    this.listeners.set(key, list)
  }

  invokeListeners(type: string, event: MiniEvent, capture: boolean) {
    const key = (capture ? 'capture:' : 'bubble:') + type
    const list = this.listeners.get(key)
    if (list) {
      for (const fn of [...list]) fn(event)
    }
  }
}

export function installMiniDom() {
  const doc = new MiniDocument()
  const g = globalThis as Record<string, unknown>
  g.document = doc
  g.Node = MiniNode
  g.Element = MiniElement
  g.HTMLElement = MiniElement
  g.HTMLButtonElement = MiniButtonElement
  g.HTMLInputElement = MiniInputElement
  g.HTMLSelectElement = MiniSelectElement
  return doc
}
