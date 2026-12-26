import { hierarchy, tree } from 'd3-hierarchy'
import type { ChapterNote } from '../../core/quiz.ts'

export type Layout = 'mind' | 'tree'
export type Selection = { topic: number; point?: number }
type Branch = { title: string; target?: Selection; children?: Branch[] }
type Node = Branch & { x: number; y: number; width: number; height: number; id: string }
export const nodeId = (target?: Selection) =>
  target ? 'topic-' + target.topic + (target.point == null ? '' : '-' + target.point) : 'chapter'

// Both halves share the same origin. Keep original indices for citations and study annotations.
export function mapLayout(note: ChapterNote, expanded: Set<number>, layout: Layout, compact: boolean) {
  const across = layout === 'mind' && !compact
  const width = compact ? 118 : 158
  const height = compact ? 54 : 58
  const spacing: [number, number] = across ? [height + 18, width + 52] : [width + 12, height + 36]
  const topics: Branch[] = note.topics.map((topic, i) => ({
    title: topic.title,
    target: { topic: i },
    children: expanded.has(i)
      ? topic.points?.map((point, j) => ({ title: point.title, target: { topic: i, point: j } }))
      : undefined,
  }))
  const root: Node = { title: note.section, x: 0, y: 0, width, height, id: nodeId() }
  const nodes: Node[] = [root]
  const edges: { from: Node; to: Node; sign: number }[] = []
  function place(children: Branch[], sign: number) {
    const branch = hierarchy<Branch>({ title: note.section, children })
    const positioned = tree<Branch>()
      .nodeSize(spacing)
      .separation((a, b) => (a.parent === b.parent ? 1 : 1.15))(branch)
    const parents = new Map<Branch, Node>([[branch.data, root]])
    positioned.eachBefore((item) => {
      if (!item.parent) return
      const n: Node = {
        ...item.data,
        id: nodeId(item.data.target),
        width,
        height,
        x: across ? sign * item.y : item.x,
        y: across ? item.x : sign * item.y,
      }
      nodes.push(n)
      edges.push({ from: parents.get(item.parent.data)!, to: n, sign })
      parents.set(item.data, n)
    })
  }
  if (layout === 'tree' || topics.length < 2) place(topics, 1)
  else {
    const pivot = Math.ceil(topics.length / 2)
    place(topics.slice(0, pivot), -1)
    place(topics.slice(pivot), 1)
  }
  const left = Math.min(...nodes.map((n) => n.x)) - width / 2 - 14
  const top = Math.min(...nodes.map((n) => n.y)) - height / 2 - 18
  for (const n of nodes) {
    n.x -= left
    n.y -= top
  }
  const links = edges.map(({ from, to, sign }) => {
    const x = from.x + (across ? (sign * width) / 2 : 0),
      y = from.y + (across ? 0 : (sign * height) / 2)
    const endX = to.x - (across ? (sign * width) / 2 : 0),
      endY = to.y - (across ? 0 : (sign * height) / 2)
    const midX = (x + endX) / 2,
      midY = (y + endY) / 2
    const curve = across ? [midX, y, midX, endY] : [x, midY, endX, midY]
    return {
      id: to.id,
      target: to.target!,
      path: 'M' + x + ' ' + y + ' C' + curve.join(' ') + ' ' + endX + ' ' + endY,
    }
  })
  return {
    nodes,
    links,
    width: Math.max(...nodes.map((n) => n.x)) + width / 2 + 14,
    height: Math.max(...nodes.map((n) => n.y)) + height / 2 + 18,
  }
}
