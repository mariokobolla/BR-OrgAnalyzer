import { describe, expect, it } from 'vitest'
import type { EmployeeNode, OrgTree } from '../types.ts'
import { SAMPLE_HYBRID_BANK, SAMPLE_QUICK_INPUT } from '../sampleData.ts'
import {
  CHART_AREA,
  MAX_TILES_PER_SLIDE,
  TILE_HEIGHT,
  layoutOrgSlides,
  type OrgLayoutBox,
  type OrgLayoutSlide,
} from './orgLayout.ts'
import { parseQuickInput } from './quickInput.ts'
import { flattenTree } from './tree.ts'

const EPS = 1e-3

function node(id: string, title: string, children: EmployeeNode[] = []): EmployeeNode {
  return {
    id,
    name: `Person ${id}`,
    title,
    grade: 10,
    location: 'FRA',
    department: '',
    isInternal: true,
    isBrRelevant: true,
    managerId: null,
    children,
  }
}

/** Führungskraft mit `count` Mitarbeitenden ohne eigene Unterstellte. */
function team(id: string, count: number): EmployeeNode {
  return node(
    id,
    `Leitung ${id}`,
    Array.from({ length: count }, (_, index) => node(`${id}.${index + 1}`, `Sachbearbeitung ${id}.${index + 1}`)),
  )
}

/** Bereich > 4 Abteilungen > je 2 bis 3 Gruppen > je 3 bis 8 Mitarbeitende: 69 Stellen. */
function midSizedOrg(): OrgTree {
  let counter = 0
  const next = () => `M${String(++counter).padStart(3, '0')}`
  const departments = [1, 2, 3, 4].map((a) => {
    const id = next()
    const groups = Array.from({ length: 2 + (a % 2) }, (_, g) => {
      const groupId = next()
      const staff = Array.from({ length: 3 + (((a * (g + 1)) % 6)) }, () => node(next(), 'Sachbearbeitung'))
      return node(groupId, `Gruppenleitung ${a}.${g + 1}`, staff)
    })
    return node(id, `Abteilungsleitung ${a}`, groups)
  })
  return [node('M000', 'Bereichsleitung', departments)]
}

/** Vorstand > 5 Bereiche > je 4 Abteilungen > je 5 Gruppen > je 8 bis 10 Mitarbeitende: rund 1.000 Stellen. */
function thousandPositionOrg(): OrgTree {
  let counter = 0
  const next = () => `B${String(++counter).padStart(4, '0')}`
  const areas = [1, 2, 3, 4, 5].map((b) => {
    const areaId = next()
    const departments = [1, 2, 3, 4].map((d) => {
      const deptId = next()
      const groups = [1, 2, 3, 4, 5].map((g) => {
        const groupId = next()
        const staff = Array.from({ length: 8 + ((b + d + g) % 3) }, () => node(next(), 'Fachkraft'))
        return node(groupId, 'Gruppenleitung', staff)
      })
      return node(deptId, 'Abteilungsleitung', groups)
    })
    return node(areaId, 'Bereichsleitung', departments)
  })
  return [node('B0000', 'Vorstand', areas)]
}

const centerX = (box: OrgLayoutBox) => box.x + box.width / 2

function overlaps(a: OrgLayoutBox, b: OrgLayoutBox): boolean {
  return a.x < b.x + b.width - EPS && b.x < a.x + a.width - EPS && a.y < b.y + b.height - EPS && b.y < a.y + a.height - EPS
}

function expectNoOverlap(slide: OrgLayoutSlide) {
  const { boxes } = slide
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(overlaps(boxes[i], boxes[j]), `${boxes[i].node.id} überlappt ${boxes[j].node.id}`).toBe(false)
    }
  }
}

function expectInsideChartArea(slide: OrgLayoutSlide) {
  const { x, y, width, height } = CHART_AREA
  for (const box of slide.boxes) {
    expect(box.x).toBeGreaterThanOrEqual(x - EPS)
    expect(box.x + box.width).toBeLessThanOrEqual(x + width + EPS)
    expect(box.y).toBeGreaterThanOrEqual(y - EPS)
    expect(box.y + box.height).toBeLessThanOrEqual(y + height + EPS)
  }
  for (const line of slide.lines) {
    for (const px of [line.x1, line.x2]) {
      expect(px).toBeGreaterThanOrEqual(x - EPS)
      expect(px).toBeLessThanOrEqual(x + width + EPS)
    }
    for (const py of [line.y1, line.y2]) {
      expect(py).toBeGreaterThanOrEqual(y - EPS)
      expect(py).toBeLessThanOrEqual(y + height + EPS)
    }
  }
}

/** Jede Stelle steht auf mindestens einer Folie als gewöhnliche Kachel (nicht nur als Verweis auf eine Detail-Folie). */
function regularIds(slides: readonly OrgLayoutSlide[]): Set<string> {
  return new Set(slides.flatMap((slide) => slide.boxes.filter((box) => box.detailSlide === undefined).map((box) => box.node.id)))
}

describe('layoutOrgSlides: einfache Organisation', () => {
  const tree = parseQuickInput(SAMPLE_QUICK_INPUT).tree
  const [slide] = layoutOrgSlides(tree)

  it('zeigt elf Stellen auf einer Folie, jede Ebene in einer eigenen Zeile unter der Führungskraft', () => {
    expect(layoutOrgSlides(tree)).toHaveLength(1)
    expect(slide.boxes).toHaveLength(flattenTree(tree).length)
    expect(slide.overview).toBe(false)
    const byId = new Map(slide.boxes.map((box) => [box.node.id, box]))
    for (const parent of flattenTree(tree)) {
      for (const child of parent.children) {
        expect(byId.get(child.id)!.y).toBeGreaterThan(byId.get(parent.id)!.y + byId.get(parent.id)!.height)
      }
    }
  })

  it('setzt die Führungskraft mittig über ihre Unterstellten', () => {
    const byId = new Map(slide.boxes.map((box) => [box.node.id, box]))
    const root = byId.get('P001')!
    const first = byId.get('P002')!
    const last = byId.get('P008')!
    expect(centerX(root)).toBeCloseTo((centerX(first) + centerX(last)) / 2, 3)
  })

  it('verbindet rechtwinklig: nur waagerechte und senkrechte Linien', () => {
    expect(slide.lines.length).toBeGreaterThan(0)
    for (const line of slide.lines) expect(line.x1 === line.x2 || line.y1 === line.y2).toBe(true)
  })

  it('lässt Kacheln nicht überlappen und bleibt in der Zeichenfläche', () => {
    expectNoOverlap(slide)
    expectInsideChartArea(slide)
  })

  it('liefert für dieselbe Organisation immer dasselbe Ergebnis', () => {
    expect(layoutOrgSlides(tree)).toEqual(layoutOrgSlides(tree))
  })
})

describe('layoutOrgSlides: Stapeln von Blättern', () => {
  it('stellt bis zu fünf Blätter nebeneinander in eine Zeile', () => {
    const [slide] = layoutOrgSlides([team('T', 5)])
    const leaves = slide.boxes.filter((box) => box.level === 1)
    expect(leaves).toHaveLength(5)
    expect(new Set(leaves.map((box) => box.y)).size).toBe(1)
  })

  it('stapelt mehr als fünf Blätter zweispaltig an einer senkrechten Linie unter der Führungskraft', () => {
    // ZV01 mit neun Mitarbeitenden ohne Unterstellte, wie im Musterfall Zahlungsverkehr
    const tree = SAMPLE_HYBRID_BANK.ist
    const slides = layoutOrgSlides(tree)
    expect(slides).toHaveLength(1)
    const [slide] = slides
    const leaves = slide.boxes.filter((box) => box.level === 1)
    expect(leaves).toHaveLength(9)
    const columns = [...new Set(leaves.map((box) => box.x))].sort((a, b) => a - b)
    expect(columns).toHaveLength(2)

    // Die Führungskraft steht über der Linie zwischen den Spalten.
    const parent = slide.boxes.find((box) => box.level === 0)!
    const spineX = (columns[0] + leaves[0].width + columns[1]) / 2
    expect(centerX(parent)).toBeCloseTo(spineX, 3)
    expect(slide.lines.some((line) => line.x1 === line.x2 && Math.abs(line.x1 - spineX) < EPS)).toBe(true)
    expectNoOverlap(slide)
  })

  it('bleibt auch mit 20 Blättern lesbar: mehrere Stapel, keine Überlappung', () => {
    const [slide] = layoutOrgSlides([team('T', 20)])
    expect(slide.boxes).toHaveLength(21)
    expectNoOverlap(slide)
    expectInsideChartArea(slide)
  })
})

describe('layoutOrgSlides: mehrere Stellen der obersten Ebene', () => {
  it('zeigt sie nebeneinander ohne gemeinsame Führungskraft', () => {
    const slides = layoutOrgSlides([team('A', 2), team('B', 2), team('C', 2)])
    expect(slides).toHaveLength(1)
    const [slide] = slides
    expect(slide.top).toBeNull()
    const roots = slide.boxes.filter((box) => box.level === 0)
    expect(roots).toHaveLength(3)
    expect(new Set(roots.map((box) => box.y)).size).toBe(1)
    // Über den obersten Stellen läuft keine Linie.
    expect(slide.lines.every((line) => Math.min(line.y1, line.y2) >= roots[0].y + roots[0].height - EPS)).toBe(true)
    expectNoOverlap(slide)
  })

  it('liefert ohne Stellen keine Folie und für eine einzelne Stelle eine Folie ohne Linien', () => {
    expect(layoutOrgSlides([])).toEqual([])
    const [slide] = layoutOrgSlides([node('X', 'Einzelstelle')])
    expect(slide.boxes).toHaveLength(1)
    expect(slide.lines).toEqual([])
  })
})

describe('layoutOrgSlides: große Organisationen', () => {
  const tree = midSizedOrg()
  const slides = layoutOrgSlides(tree)

  it('zeigt auf der ersten Folie die oberen Ebenen als Übersicht mit Verweisen auf Detail-Folien', () => {
    expect(flattenTree(tree).length).toBeGreaterThan(MAX_TILES_PER_SLIDE)
    expect(slides.length).toBeGreaterThan(1)
    const [overview] = slides
    expect(overview.overview).toBe(true)
    expect(overview.trail).toEqual([])
    const continued = overview.boxes.filter((box) => box.detailSlide !== undefined)
    expect(continued.length).toBeGreaterThan(0)
    for (const box of continued) {
      expect(box.detailSlide).toBeGreaterThan(0)
      expect(box.detailSlide).toBeLessThan(slides.length)
      // Die Detail-Folie zeigt die Stelle als oberste Kachel.
      const detail = slides[box.detailSlide!]
      expect(detail.boxes.some((candidate) => candidate.level === 0 && candidate.node.id === box.node.id)).toBe(true)
    }
  })

  it('führt die Führungskräfte oberhalb einer Detail-Folie als Pfad', () => {
    const [area] = tree
    const department = area.children[0]
    const group = department.children[0]
    const detail = slides.find((slide) => slide.boxes.some((box) => box.node.id === group.id && box.level === 0))!
    expect(detail.trail.map((entry) => entry.id)).toEqual([area.id, department.id])
    expect(detail.levels.from).toBe(3)
  })

  it('zeigt jede Stelle als gewöhnliche Kachel und hält die Höchstzahl je Folie ein', () => {
    expect(regularIds(slides)).toEqual(new Set(flattenTree(tree).map((entry) => entry.id)))
    for (const slide of slides) expect(slide.boxes.length).toBeLessThanOrEqual(MAX_TILES_PER_SLIDE)
  })

  it('lässt auf keiner Folie Kacheln überlappen oder aus der Zeichenfläche ragen', () => {
    for (const slide of slides) {
      expectNoOverlap(slide)
      expectInsideChartArea(slide)
    }
  })

  it('beachtet eine kleinere Höchstzahl an Kacheln', () => {
    const limited = layoutOrgSlides(tree, { maxTiles: 10 })
    expect(limited.length).toBeGreaterThan(slides.length)
    for (const slide of limited) expect(slide.boxes.length).toBeLessThanOrEqual(10)
    expect(regularIds(limited)).toEqual(new Set(flattenTree(tree).map((entry) => entry.id)))
  })

  it('verteilt sehr viele Unterstellte einer Führungskraft gleichmäßig auf mehrere Folien', () => {
    const wide = layoutOrgSlides([team('W', 60)])
    expect(wide).toHaveLength(3)
    wide.forEach((slide, index) => {
      expect(slide.part).toEqual({ index: index + 1, count: 3 })
      // Die Führungskraft steht auf jeder Folie als oberste Kachel; die Unterstellten sind gleichmäßig verteilt.
      expect(slide.boxes.filter((box) => box.level === 0).map((box) => box.node.id)).toEqual(['W'])
      expect(slide.boxes.filter((box) => box.level === 1)).toHaveLength(20)
      expectNoOverlap(slide)
    })
    const children = wide.flatMap((slide) => slide.boxes.filter((box) => box.level === 1).map((box) => box.node.id))
    expect(new Set(children).size).toBe(60)
  })
})

describe('layoutOrgSlides: Zeichenfläche und Kachelhöhe als Optionen', () => {
  /** Chef > 4 Ebenen darunter: fünf Ebenen, mit je einer Stelle in den mittleren und zwei in der letzten. */
  function fiveLevels(): OrgTree {
    return [node('L0', 'Ebene 0', [node('L1', 'Ebene 1', [node('L2', 'Ebene 2', [node('L3', 'Ebene 3', [node('L4a', 'Ebene 4'), node('L4b', 'Ebene 4')])])])])]
  }

  /** Ein sicherer Inhaltsbereich einer Vorlage (erfundene Maße): schmaler und niedriger als die Standardfläche. */
  const SAFE = { x: 0.55, y: 1.45, width: 12.2, height: 4.6 }

  it('ändert ohne Optionen nichts: die Standardwerte sind die Konstanten', () => {
    const tree = parseQuickInput(SAMPLE_QUICK_INPUT).tree
    expect(layoutOrgSlides(tree, { area: CHART_AREA, tileHeight: TILE_HEIGHT })).toEqual(layoutOrgSlides(tree))
  })

  it('legt alle Kacheln und Linien in die angegebene Fläche, mit der angegebenen Kachelhöhe', () => {
    const slides = layoutOrgSlides(midSizedOrg(), { area: SAFE, tileHeight: 0.68 })
    expect(slides.length).toBeGreaterThan(0)
    for (const slide of slides) {
      expectNoOverlap(slide)
      for (const box of slide.boxes) {
        expect(box.height).toBe(0.68)
        expect(box.x).toBeGreaterThanOrEqual(SAFE.x - EPS)
        expect(box.x + box.width).toBeLessThanOrEqual(SAFE.x + SAFE.width + EPS)
        expect(box.y).toBeGreaterThanOrEqual(SAFE.y - EPS)
        expect(box.y + box.height).toBeLessThanOrEqual(SAFE.y + SAFE.height + EPS)
      }
      for (const line of slide.lines) {
        expect(Math.min(line.y1, line.y2)).toBeGreaterThanOrEqual(SAFE.y - EPS)
        expect(Math.max(line.y1, line.y2)).toBeLessThanOrEqual(SAFE.y + SAFE.height + EPS)
      }
    }
    expect(regularIds(slides)).toEqual(new Set(flattenTree(midSizedOrg()).map((entry) => entry.id)))
  })

  it('zeigt fünf Ebenen auf einer Folie, wenn die Fläche 4,6 Zoll hoch und die Kachel 0,68 Zoll hoch ist', () => {
    const slides = layoutOrgSlides(fiveLevels(), { area: SAFE, tileHeight: 0.68 })
    expect(slides).toHaveLength(1)
    expect(slides[0].levels).toEqual({ from: 1, to: 5 })
    expect(slides[0].overview).toBe(false)
    expect(slides[0].boxes).toHaveLength(6)
  })

  it('rückt die Ebenen enger zusammen, damit fünf Ebenen auch auf eine noch niedrigere Fläche passen, nie unter 0,2 Zoll', () => {
    // Mit dem Standardabstand von 0,3 Zoll brauchten fünf Ebenen 5 x 0,68 + 4 x 0,3 = 4,6 Zoll; die Fläche hat nur 4,4.
    const low = { ...SAFE, height: 4.4 }
    const slides = layoutOrgSlides(fiveLevels(), { area: low, tileHeight: 0.68 })
    expect(slides).toHaveLength(1)
    expect(slides[0].levels.to).toBe(5)
    const rows = [...new Set(slides[0].boxes.map((box) => box.y))].sort((a, b) => a - b)
    expect(rows).toHaveLength(5)
    for (let index = 1; index < rows.length; index++) {
      const gap = rows[index] - rows[index - 1] - 0.68
      expect(gap).toBeGreaterThanOrEqual(0.2 - EPS)
      expect(gap).toBeLessThan(0.3)
    }
    expect(rows[4] + 0.68).toBeLessThanOrEqual(low.y + low.height + EPS)

    // Auf einer Fläche, die dafür zu niedrig ist, folgen Detail-Folien statt zusammengedrückter Ebenen.
    const tooLow = layoutOrgSlides(fiveLevels(), { area: { ...SAFE, height: 3.9 }, tileHeight: 0.68 })
    expect(tooLow.length).toBeGreaterThan(1)
  })

  it('bleibt auch auf der schmaleren Fläche überlappungsfrei, indem es früher verdichtet', () => {
    const wide = layoutOrgSlides([team('W', 12)], { area: CHART_AREA })
    const narrow = layoutOrgSlides([team('W', 12)], { area: { ...CHART_AREA, width: 8 } })
    for (const slide of [...wide, ...narrow]) expectNoOverlap(slide)
    for (const slide of narrow) {
      for (const box of slide.boxes) expect(box.x + box.width).toBeLessThanOrEqual(CHART_AREA.x + 8 + EPS)
    }
  })
})

describe('layoutOrgSlides: 1.000 Stellen', () => {
  const tree = thousandPositionOrg()

  it('ist schnell, deckt alle Stellen ab und hält Überlappungsfreiheit und Höchstzahl ein', () => {
    expect(flattenTree(tree).length).toBeGreaterThanOrEqual(1000)
    const started = performance.now()
    const slides = layoutOrgSlides(tree)
    expect(performance.now() - started).toBeLessThan(5000)

    expect(regularIds(slides)).toEqual(new Set(flattenTree(tree).map((entry) => entry.id)))
    for (const slide of slides) {
      expect(slide.boxes.length).toBeLessThanOrEqual(MAX_TILES_PER_SLIDE)
      expectNoOverlap(slide)
      expectInsideChartArea(slide)
    }
    // Detail-Folien teilen sich ein Blatt, wenn ihre Teilbäume zusammen darauf passen: weniger als je Gruppe eine Folie.
    const groups = flattenTree(tree).filter((entry) => entry.title === 'Gruppenleitung').length
    expect(slides.length).toBeLessThan(groups + 40)
    // Jeder Verweis der Übersichten trifft eine spätere Folie.
    slides.forEach((slide, index) => {
      for (const box of slide.boxes) {
        if (box.detailSlide !== undefined) {
          expect(box.detailSlide).toBeGreaterThan(index)
          expect(box.detailSlide).toBeLessThan(slides.length)
        }
      }
    })
  })
})
