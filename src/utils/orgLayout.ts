import type { EmployeeNode, OrgTree } from '../types.ts'

/**
 * Layout des Organigramms für Folien im Format 16:9. Der Rechner kennt weder PowerPoint noch Texte, nur Stellen und
 * Zoll: Er liefert je Folie die Kacheln (mit Position und Größe) und die rechtwinkligen Verbindungslinien.
 *
 * Regeln:
 * - Klassischer Top-Down-Baum: Eine Führungskraft steht mittig über ihren Unterstellten, jede Ebene bildet eine Zeile.
 *   Eine Sammellinie verbindet die Unterstellten; senkrechte Linien führen von der Führungskraft zur Sammellinie und von
 *   dort zur Oberkante jeder Kachel.
 * - Blätter (Stellen ohne Unterstellte) einer Führungskraft stehen ab sechs zweispaltig an einer senkrechten Linie
 *   unter ihr, statt eine Zeile zu sprengen. Wird es auch so zu breit, verdichtet der Rechner schrittweise: schmalere
 *   Kacheln, früher stapeln, Blätter in einer Liste unter der Führungskraft.
 * - Passt ein Baum trotzdem nicht auf eine Folie (zu viele Kacheln, zu breit oder zu tief), zeigt die erste Folie die
 *   oberen Ebenen als Übersicht; die Stellen am unteren Rand verweisen auf eigene Detail-Folien. Stehen zu viele
 *   Unterstellte nebeneinander, verteilt der Rechner sie in Teilen auf mehrere Folien.
 * - Keine zwei Kacheln einer Folie überlappen sich.
 * - Zeichenfläche und Kachelhöhe sind Optionen (Standard: `CHART_AREA`, `TILE_HEIGHT`), etwa um den sicheren Inhaltsbereich
 *   einer Vorlage zu füllen. Auf einer niedrigeren Fläche rückt der Rechner die Ebenen enger zusammen (nie unter 0,2 Zoll),
 *   damit fünf Ebenen auf eine Folie passen.
 */

/** Foliengröße in Zoll: 16:9, das Format „Breitbild“ (LAYOUT_WIDE) von PowerPoint. */
export const SLIDE_SIZE = { width: 13.333, height: 7.5 } as const

/** Zeichenfläche des Organigramms in Zoll: unter der Titelzeile, über Legende und Fußzeile. */
export const CHART_AREA = { x: 0.4, y: 1.15, width: 12.533, height: 5.35 } as const

/** Lage und Größe der Zeichenfläche in Zoll von der linken oberen Ecke der Folie. */
export interface OrgLayoutArea {
  x: number
  y: number
  width: number
  height: number
}

/** Höhe einer Kachel in Zoll. Die Breite hängt von der Verdichtung ab und steht an jeder Kachel. */
export const TILE_HEIGHT = 0.76

/** Mehr Kacheln lässt eine Folie nicht zu; größere Teilbäume bekommen eigene Detail-Folien. */
export const MAX_TILES_PER_SLIDE = 24

/** Senkrechter Abstand zweier Ebenen; die waagerechte Sammellinie liegt in seiner Mitte. */
const LEVEL_GAP = 0.3
/** Ebenen, die eine Folie zeigen können soll (Bereich, Abteilung, Gruppe, Team, Mitarbeitende), ohne Detail-Folien zu brauchen. */
const WANTED_LEVELS = 5
/** Weiter als bis hierher rückt der Rechner zwei Ebenen nicht zusammen, damit die Sammellinie lesbar bleibt. */
const MIN_LEVEL_GAP = 0.2
/** Abstand übereinander gestapelter Kacheln. */
const STACK_GAP = 0.08
/** Abstand der beiden Spalten eines Stapels; dazwischen läuft die senkrechte Linie. */
const SPINE_GAP = 0.3
/** Einzug der Kacheln einer Liste; links davon läuft die senkrechte Linie. */
const LIST_INDENT = 0.3
/** Toleranz beim Vergleich von Maßen. */
const EPSILON = 1e-6

/** Verdichtungsstufe: Je höher die Stufe, desto schmaler wird das Organigramm. */
interface CompactionStep {
  tileWidth: number
  /** Waagerechter Abstand zweier Kacheln einer Reihe */
  gap: number
  /** Ab so vielen Blättern einer Führungskraft stehen sie zweispaltig gestapelt */
  stackMin: number
  /** Ab so vielen Blättern stehen sie einspaltig in einer Liste unter der Führungskraft (nur unterhalb der obersten Ebene) */
  listMin: number
}

/** Eine Verdichtungsstufe samt den senkrechten Maßen der Folie, mit denen der Rechner arbeitet. */
interface Compaction extends CompactionStep {
  tileHeight: number
  /** Senkrechter Abstand zweier Ebenen */
  levelGap: number
  /** Höhe der Zeichenfläche */
  areaHeight: number
}

const COMPACTIONS: readonly CompactionStep[] = [
  { tileWidth: 2.05, gap: 0.16, stackMin: 6, listMin: Infinity },
  { tileWidth: 1.85, gap: 0.14, stackMin: 6, listMin: 3 },
  { tileWidth: 1.65, gap: 0.12, stackMin: 5, listMin: 2 },
  { tileWidth: 1.5, gap: 0.1, stackMin: 4, listMin: 2 },
]

/** Eine Kachel auf einer Folie; Maße in Zoll von der linken oberen Ecke der Folie. */
export interface OrgLayoutBox {
  node: EmployeeNode
  x: number
  y: number
  width: number
  height: number
  /** Ebene unterhalb der obersten Kachel der Folie (0 = oben) */
  level: number
  /** Die Stelle hat weitere Unterstellte, die eine Detail-Folie zeigt: Index dieser Folie in der Liste der Folien */
  detailSlide?: number
}

/** Waagerechte oder senkrechte Verbindungslinie, Maße in Zoll von der linken oberen Ecke der Folie. */
export interface OrgLayoutLine {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface OrgLayoutSlide {
  /** Oberste Stelle der Folie; `null`, wenn mehrere Stellen der obersten Ebene nebeneinander stehen */
  top: EmployeeNode | null
  /** Führungskräfte oberhalb von `top`, von der obersten Ebene abwärts; leer auf der ersten Folie */
  trail: readonly EmployeeNode[]
  /** Teil einer auf mehrere Folien verteilten Reihe von Unterstellten (1-basiert); sonst nicht gesetzt */
  part?: { index: number; count: number }
  /** Hierarchieebenen der Folie in der gesamten Organisation (1-basiert), z. B. 2 bis 4 */
  levels: { from: number; to: number }
  /** Mindestens eine Stelle verweist auf eine Detail-Folie */
  overview: boolean
  boxes: OrgLayoutBox[]
  lines: OrgLayoutLine[]
}

export interface OrgLayoutOptions {
  /** Höchstzahl der Kacheln je Folie; Standard: `MAX_TILES_PER_SLIDE` */
  maxTiles?: number
  /** Zeichenfläche, etwa der sichere Inhaltsbereich einer Vorlage; Standard: `CHART_AREA` */
  area?: OrgLayoutArea
  /** Höhe einer Kachel in Zoll; Standard: `TILE_HEIGHT` */
  tileHeight?: number
}

/** Kachel im Block, Maße in Zoll von der linken oberen Ecke des Blocks. */
interface BlockBox {
  node: EmployeeNode
  x: number
  y: number
  width: number
  level: number
  /** Weitere Unterstellte folgen auf einer anderen Folie */
  continues: boolean
}

/** Ein Teil des Organigramms mit seinem Platzbedarf, in Zoll ab seiner linken oberen Ecke. */
interface Block {
  width: number
  height: number
  /** Stelle, an der die Verbindungslinie von oben ankommt: Mitte der obersten Kachel bzw. die senkrechte Linie */
  rootX: number
  boxes: BlockBox[]
  lines: OrgLayoutLine[]
}

/** Was eine Folie zeigt: eine Stelle mit ihrem Teilbaum oder mehrere Stellen der obersten Ebene nebeneinander. */
type Scope =
  | { kind: 'node'; node: EmployeeNode; original: EmployeeNode }
  | { kind: 'forest'; nodes: readonly EmployeeNode[] }

interface Fitted {
  block: Block
}

const round = (value: number) => Math.round(value * 10000) / 10000

/**
 * Abstand zweier Ebenen, bei dem `WANTED_LEVELS` Ebenen in die Höhe passen: höchstens `LEVEL_GAP`, bei einer niedrigen
 * Fläche enger, aber nie unter `MIN_LEVEL_GAP`. Auf der Standardfläche bleibt es bei `LEVEL_GAP`.
 */
function levelGapFor(areaHeight: number, tileHeight: number): number {
  const room = (areaHeight - WANTED_LEVELS * tileHeight) / (WANTED_LEVELS - 1)
  return Math.min(LEVEL_GAP, Math.max(MIN_LEVEL_GAP, round(room)))
}

function scopeNodes(scope: Scope): readonly EmployeeNode[] {
  return scope.kind === 'node' ? [scope.node] : scope.nodes
}

const nodeScope = (node: EmployeeNode): Scope => ({ kind: 'node', node, original: node })

/** Anzahl der Stellen von `node` bis `depth` Ebenen darunter. */
function countTiles(node: EmployeeNode, depth: number): number {
  if (depth === 0) return 1
  return 1 + node.children.reduce((sum, child) => sum + countTiles(child, depth - 1), 0)
}

/** Anzahl der Ebenen unterhalb von `node`; eine Stelle ohne Unterstellte hat 0. */
function heightOf(node: EmployeeNode): number {
  return node.children.reduce((max, child) => Math.max(max, heightOf(child) + 1), 0)
}

/** Zeilen, die ein Stapel unter einer Führungskraft auf Ebene `depth` höchstens haben darf, damit er auf die Folie passt. */
function maxRows(depth: number, cfg: Compaction): number {
  const below = cfg.areaHeight - (depth + 1) * (cfg.tileHeight + cfg.levelGap)
  return Math.max(1, Math.floor((below + STACK_GAP) / (cfg.tileHeight + STACK_GAP)))
}

function singleBlock(node: EmployeeNode, level: number, continues: boolean, cfg: Compaction): Block {
  return {
    width: cfg.tileWidth,
    height: cfg.tileHeight,
    rootX: cfg.tileWidth / 2,
    boxes: [{ node, x: 0, y: 0, width: cfg.tileWidth, level, continues }],
    lines: [],
  }
}

const vertical = (x: number, y1: number, y2: number): OrgLayoutLine => ({ x1: x, y1, x2: x, y2 })
const horizontal = (x1: number, x2: number, y: number): OrgLayoutLine => ({ x1, y1: y, x2, y2: y })

/**
 * Blätter in zwei Spalten beiderseits einer senkrechten Linie; die Reihenfolge läuft zeilenweise von links nach rechts.
 * Eine einzelne Stelle bleibt eine gewöhnliche Kachel.
 */
function stackGroup(nodes: readonly EmployeeNode[], level: number, continuing: (node: EmployeeNode) => boolean, cfg: Compaction): Block {
  if (nodes.length === 1) return singleBlock(nodes[0], level, continuing(nodes[0]), cfg)
  const width = cfg.tileWidth
  const spineX = width + SPINE_GAP / 2
  const rows = Math.ceil(nodes.length / 2)
  const boxes: BlockBox[] = nodes.map((node, index) => ({
    node,
    x: index % 2 === 0 ? 0 : width + SPINE_GAP,
    y: Math.floor(index / 2) * (cfg.tileHeight + STACK_GAP),
    width,
    level,
    continues: continuing(node),
  }))
  const lines: OrgLayoutLine[] = [vertical(spineX, 0, boxes[boxes.length - 1].y + cfg.tileHeight / 2)]
  for (const box of boxes) {
    const y = box.y + cfg.tileHeight / 2
    lines.push(box.x === 0 ? horizontal(width, spineX, y) : horizontal(spineX, box.x, y))
  }
  return {
    width: 2 * width + SPINE_GAP,
    height: rows * cfg.tileHeight + (rows - 1) * STACK_GAP,
    rootX: spineX,
    boxes,
    lines,
  }
}

/** Blätter einspaltig untereinander, links davon die senkrechte Linie. */
function listGroup(nodes: readonly EmployeeNode[], level: number, continuing: (node: EmployeeNode) => boolean, cfg: Compaction): Block {
  if (nodes.length === 1) return singleBlock(nodes[0], level, continuing(nodes[0]), cfg)
  const spineX = LIST_INDENT / 2
  const boxes: BlockBox[] = nodes.map((node, index) => ({
    node,
    x: LIST_INDENT,
    y: index * (cfg.tileHeight + STACK_GAP),
    width: cfg.tileWidth,
    level,
    continues: continuing(node),
  }))
  const lines: OrgLayoutLine[] = [vertical(spineX, 0, boxes[boxes.length - 1].y + cfg.tileHeight / 2)]
  for (const box of boxes) lines.push(horizontal(spineX, LIST_INDENT, box.y + cfg.tileHeight / 2))
  return {
    width: LIST_INDENT + cfg.tileWidth,
    height: nodes.length * cfg.tileHeight + (nodes.length - 1) * STACK_GAP,
    rootX: spineX,
    boxes,
    lines,
  }
}

/** Teilt Blätter so auf mehrere Gruppen, dass keine höher wird als die Folie erlaubt; die Gruppen sind ähnlich groß. */
function leafGroups(
  nodes: readonly EmployeeNode[],
  perGroup: number,
  build: (group: readonly EmployeeNode[]) => Block,
): Block[] {
  const groups = Math.ceil(nodes.length / perGroup)
  const size = Math.ceil(nodes.length / groups)
  const blocks: Block[] = []
  for (let start = 0; start < nodes.length; start += size) blocks.push(build(nodes.slice(start, start + size)))
  return blocks
}

/** Stellt `parts` nebeneinander; gibt die Blöcke samt ihrem waagerechten Versatz zurück. */
function placeInRow(parts: readonly Block[], gap: number): { offsets: number[]; width: number; height: number } {
  const offsets: number[] = []
  let x = 0
  for (const part of parts) {
    offsets.push(x)
    x += part.width + gap
  }
  return { offsets, width: x - gap, height: Math.max(...parts.map((part) => part.height)) }
}

/** Setzt `node` mittig über `parts` und verbindet beide rechtwinklig. */
function attachToParent(node: EmployeeNode, parts: readonly Block[], depth: number, cfg: Compaction): Block {
  const { offsets, width: rowWidth, height: rowHeight } = placeInRow(parts, cfg.gap)
  const roots = parts.map((part, index) => offsets[index] + part.rootX)
  const center = (roots[0] + roots[roots.length - 1]) / 2
  const nodeX = center - cfg.tileWidth / 2
  const childTop = cfg.tileHeight + cfg.levelGap
  const busY = cfg.tileHeight + cfg.levelGap / 2

  const boxes: BlockBox[] = [{ node, x: nodeX, y: 0, width: cfg.tileWidth, level: depth, continues: false }]
  const lines: OrgLayoutLine[] = []
  parts.forEach((part, index) => {
    for (const box of part.boxes) boxes.push({ ...box, x: box.x + offsets[index], y: box.y + childTop })
    for (const line of part.lines) {
      lines.push({ x1: line.x1 + offsets[index], y1: line.y1 + childTop, x2: line.x2 + offsets[index], y2: line.y2 + childTop })
    }
  })
  if (parts.length === 1) {
    lines.push(vertical(center, cfg.tileHeight, childTop))
  } else {
    lines.push(vertical(center, cfg.tileHeight, busY), horizontal(roots[0], roots[roots.length - 1], busY))
    for (const root of roots) lines.push(vertical(root, busY, childTop))
  }

  // Die Führungskraft kann über den Rand der Unterstellten hinausragen: alles so verschieben, dass links nichts übersteht.
  const minX = Math.min(0, nodeX)
  const maxX = Math.max(rowWidth, nodeX + cfg.tileWidth)
  return {
    width: maxX - minX,
    height: childTop + rowHeight,
    rootX: center - minX,
    boxes: boxes.map((box) => ({ ...box, x: box.x - minX })),
    lines: lines.map((line) => ({ x1: line.x1 - minX, y1: line.y1, x2: line.x2 - minX, y2: line.y2 })),
  }
}

/** Baut `node` mit seinen Unterstellten bis `remaining` Ebenen darunter; tiefere Ebenen stehen auf einer anderen Folie. */
function buildBlock(node: EmployeeNode, remaining: number, depth: number, cfg: Compaction): Block {
  const kids = remaining > 0 ? node.children : []
  if (kids.length === 0) return singleBlock(node, depth, remaining === 0 && node.children.length > 0, cfg)

  const childRemaining = remaining - 1
  const isLeaf = (kid: EmployeeNode) => childRemaining === 0 || kid.children.length === 0
  const continuing = (kid: EmployeeNode) => childRemaining === 0 && kid.children.length > 0
  const leaves = kids.filter(isLeaf)
  const level = depth + 1
  const buildKid = (kid: EmployeeNode) =>
    isLeaf(kid) ? singleBlock(kid, level, continuing(kid), cfg) : buildBlock(kid, childRemaining, level, cfg)

  let parts: Block[]
  if (leaves.length >= cfg.stackMin) {
    // Gestapelte Blätter stehen rechts neben den Unterstellten mit eigenen Unterstellten.
    const branches = kids.filter((kid) => !isLeaf(kid)).map(buildKid)
    const stacks = leafGroups(leaves, maxRows(depth, cfg) * 2, (group) => stackGroup(group, level, continuing, cfg))
    parts = [...branches, ...stacks]
  } else if (depth >= 1 && leaves.length >= cfg.listMin) {
    const branches = kids.filter((kid) => !isLeaf(kid)).map(buildKid)
    const lists = leafGroups(leaves, maxRows(depth, cfg), (group) => listGroup(group, level, continuing, cfg))
    parts = [...branches, ...lists]
  } else {
    parts = kids.map(buildKid)
  }
  return attachToParent(node, parts, depth, cfg)
}

/** Baut den Inhalt einer Folie; mehrere Stellen der obersten Ebene stehen ohne Verbindung nebeneinander. */
function buildScope(scope: Scope, depth: number, cfg: Compaction): Block {
  if (scope.kind === 'node') return buildBlock(scope.node, depth, 0, cfg)
  const parts = scope.nodes.map((node) => buildBlock(node, depth, 0, cfg))
  const { offsets, width, height } = placeInRow(parts, cfg.gap)
  return {
    width,
    height,
    rootX: width / 2,
    boxes: parts.flatMap((part, index) => part.boxes.map((box) => ({ ...box, x: box.x + offsets[index] }))),
    lines: parts.flatMap((part, index) =>
      part.lines.map((line) => ({ ...line, x1: line.x1 + offsets[index], x2: line.x2 + offsets[index] })),
    ),
  }
}

/**
 * Verteilt die Stellen einer Organisation auf Folien. Jede Stelle steht auf mindestens einer Folie als Kachel; die Stellen am
 * unteren Rand einer Übersicht tragen `detailSlide` und erscheinen auf der Detail-Folie als oberste Kachel.
 */
export function layoutOrgSlides(tree: OrgTree, options: OrgLayoutOptions = {}): OrgLayoutSlide[] {
  const maxTiles = options.maxTiles ?? MAX_TILES_PER_SLIDE
  const area = options.area ?? CHART_AREA
  const tileHeight = options.tileHeight ?? TILE_HEIGHT
  const levelGap = levelGapFor(area.height, tileHeight)
  const compactions: readonly Compaction[] = COMPACTIONS.map((step) => ({ ...step, tileHeight, levelGap, areaHeight: area.height }))
  const slides: OrgLayoutSlide[] = []

  const countScope = (scope: Scope, depth: number) =>
    scopeNodes(scope).reduce((sum, node) => sum + countTiles(node, depth), 0)

  /** Passt der Inhalt bis `depth` Ebenen darunter auf eine Folie? Probiert die Verdichtungsstufen der Reihe nach. */
  const fit = (scope: Scope, depth: number): Fitted | null => {
    if (countScope(scope, depth) > maxTiles) return null
    for (const cfg of compactions) {
      const block = buildScope(scope, depth, cfg)
      if (block.width <= area.width + EPSILON && block.height <= area.height + EPSILON) return { block }
    }
    return null
  }

  const makeSlide = (
    scope: Scope,
    { block }: Fitted,
    trail: readonly EmployeeNode[],
    part?: { index: number; count: number },
  ): OrgLayoutSlide => {
    const left = area.x + (area.width - block.width) / 2
    const top = area.y
    const boxes: OrgLayoutBox[] = block.boxes.map((box) => ({
      node: scope.kind === 'node' && box.node === scope.node ? scope.original : box.node,
      x: round(left + box.x),
      y: round(top + box.y),
      width: box.width,
      height: tileHeight,
      level: box.level,
      ...(box.continues ? { detailSlide: -1 } : {}),
    }))
    const from = trail.length + 1
    return {
      top: scope.kind === 'node' ? scope.original : null,
      trail,
      ...(part ? { part } : {}),
      levels: { from, to: from + Math.max(...boxes.map((box) => box.level)) },
      overview: boxes.some((box) => box.detailSlide !== undefined),
      boxes,
      lines: block.lines.map((line) => ({
        x1: round(left + line.x1),
        y1: round(top + line.y1),
        x2: round(left + line.x2),
        y2: round(top + line.y2),
      })),
    }
  }

  /** Stellen auf `depth` Ebenen unter der Spitze, die weitere Unterstellte haben, in Baumreihenfolge, samt ihrer Führungskräfte. */
  const frontierOf = (scope: Scope, depth: number) => {
    const result: { node: EmployeeNode; path: EmployeeNode[] }[] = []
    const walk = (node: EmployeeNode, level: number, path: EmployeeNode[]) => {
      if (level === depth) {
        if (node.children.length > 0) result.push({ node, path })
        return
      }
      for (const child of node.children) walk(child, level + 1, [...path, node])
    }
    if (scope.kind === 'node') {
      for (const child of scope.node.children) walk(child, 1, [scope.original])
    } else {
      for (const node of scope.nodes) walk(node, 0, [])
    }
    return result
  }

  /** Haben die Stellen mit ihren ganzen Teilbäumen zusammen auf einer Folie Platz? */
  const fitsWhole = (nodes: readonly EmployeeNode[]) =>
    fit(nodes.length === 1 ? nodeScope(nodes[0]) : { kind: 'forest', nodes }, Math.max(...nodes.map(heightOf)))

  /**
   * Legt die Detail-Folien zu den Stellen am unteren Rand der Folie an und trägt ihren Index an der Übersicht ein. Kleine
   * Teilbäume derselben Führungskraft teilen sich eine Folie, solange sie zusammen darauf passen; größere bekommen eine eigene
   * Folie, die sich bei Bedarf weiter aufteilt.
   */
  const planDetails = (scope: Scope, depth: number, slide: OrgLayoutSlide, trail: readonly EmployeeNode[]) => {
    type Entry = { node: EmployeeNode; path: EmployeeNode[] }
    const mark = (members: readonly Entry[]) => {
      for (const { node } of members) {
        const box = slide.boxes.find((candidate) => candidate.node.id === node.id && candidate.detailSlide !== undefined)
        if (box) box.detailSlide = slides.length
      }
    }
    let pack: Entry[] = []
    const flush = () => {
      const members = pack
      pack = []
      if (members.length === 0) return
      mark(members)
      const memberTrail = [...trail, ...members[0].path]
      if (members.length === 1) {
        plan(nodeScope(members[0].node), memberTrail)
        return
      }
      const nodes = members.map(({ node }) => node)
      const forest: Scope = { kind: 'forest', nodes }
      const fitted = fit(forest, Math.max(...nodes.map(heightOf)))
      if (!fitted) throw new Error('Geteilte Detail-Folie passt nicht auf eine Folie.')
      slides.push(makeSlide(forest, fitted, memberTrail))
    }

    for (const entry of frontierOf(scope, depth)) {
      if (!fitsWhole([entry.node])) {
        flush()
        mark([entry])
        plan(nodeScope(entry.node), [...trail, ...entry.path])
        continue
      }
      const trial = [...pack, entry]
      const sameParent = pack.length > 0 && pack[0].path[pack[0].path.length - 1] === entry.path[entry.path.length - 1]
      if (pack.length === 0 || (sameParent && fitsWhole(trial.map(({ node }) => node)))) {
        pack = trial
      } else {
        flush()
        pack = [entry]
      }
    }
    flush()
  }

  /**
   * Zu viele Unterstellte nebeneinander: auf mehrere Folien verteilen, jede mit der Führungskraft als oberster Kachel. Die
   * Teile sind möglichst gleich groß, statt die letzte Folie fast leer zu lassen.
   */
  const planParts = (scope: Scope, trail: readonly EmployeeNode[]) => {
    const items = scope.kind === 'node' ? scope.node.children : scope.nodes
    const depth = scope.kind === 'node' ? 1 : 0
    const shell = (part: readonly EmployeeNode[]): Scope =>
      scope.kind === 'node'
        ? { kind: 'node', node: { ...scope.node, children: [...part] }, original: scope.original }
        : { kind: 'forest', nodes: part }

    const partition = (limit: number): EmployeeNode[][] => {
      const result: EmployeeNode[][] = []
      let current: EmployeeNode[] = []
      for (const item of items) {
        const trial = [...current, item]
        if (current.length === 0 || (trial.length <= limit && fit(shell(trial), depth))) {
          current = trial
        } else {
          result.push(current)
          current = [item]
        }
      }
      if (current.length > 0) result.push(current)
      return result
    }
    const greedy = partition(Infinity)
    const balanced = partition(Math.ceil(items.length / greedy.length))
    const parts = balanced.length === greedy.length ? balanced : greedy

    parts.forEach((part, index) => {
      const partScope = shell(part)
      const fitted = fit(partScope, depth)
      if (!fitted) throw new Error('Das Organigramm passt auch mit einer einzelnen Unterstellten nicht auf eine Folie.')
      const slide = makeSlide(partScope, fitted, trail, parts.length > 1 ? { index: index + 1, count: parts.length } : undefined)
      slides.push(slide)
      planDetails(partScope, depth, slide, trail)
    })
  }

  const plan = (scope: Scope, trail: readonly EmployeeNode[]): void => {
    const full = Math.max(...scopeNodes(scope).map(heightOf))
    // Erst versuchen, alles auf eine Folie zu bringen, dann so viele Ebenen wie möglich; darunter folgen Detail-Folien.
    // Eine Stelle mit Unterstellten braucht mindestens eine Ebene darunter, sonst zeigte die Folie nur die Spitze.
    const minDepth = scope.kind === 'node' ? Math.min(1, full) : 0
    for (let depth = full; depth >= minDepth; depth--) {
      const fitted = fit(scope, depth)
      if (!fitted) continue
      const slide = makeSlide(scope, fitted, trail)
      slides.push(slide)
      if (depth < full) planDetails(scope, depth, slide, trail)
      return
    }
    planParts(scope, trail)
  }

  if (tree.length === 0) return slides
  plan(tree.length === 1 ? nodeScope(tree[0]) : { kind: 'forest', nodes: tree }, [])
  return slides
}
