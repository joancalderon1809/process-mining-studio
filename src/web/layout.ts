import { graphlib, layout } from '@dagrejs/dagre'
import { edgeKey, END, START, type ProcessMap } from '../core/discovery'

export interface Box { id: string; x: number; y: number; width: number; height: number }
export interface Route { key: string; from: string; to: string; d: string; labelX: number; labelY: number }
export interface Layout { boxes: Map<string, Box>; routes: Route[]; width: number; height: number }

const terminal = (id: string) => id === START || id === END

export function arrange(map: ProcessMap): Layout {
  const graph = new graphlib.Graph({ multigraph: false })
  graph.setGraph({ rankdir: 'TB', nodesep: 56, ranksep: 34, edgesep: 34, marginx: 28, marginy: 10 })
  graph.setDefaultEdgeLabel(() => ({}))
  for (const id of [START, ...map.nodes.map((n) => n.activity), END]) {
    graph.setNode(id, terminal(id) ? { width: 58, height: 30 } : { width: Math.max(136, id.length * 7.6 + 34), height: 52 })
  }
  for (const edge of map.edges) {
    // El peso mantiene recto el camino principal.
    graph.setEdge(edge.from, edge.to, { weight: Math.ceil((edge.count / map.cases) * 20), width: 52, height: 18, labelpos: 'r', labeloffset: 8 })
  }
  layout(graph)
  const boxes = new Map<string, Box>()
  for (const id of graph.nodes()) {
    const n = graph.node(id)
    boxes.set(id, { id, x: n.x!, y: n.y!, width: n.width!, height: n.height! })
  }
  const routes = graph.edges().map(({ v, w }) => {
    const { points, x, y } = graph.edge(v, w) as { points: { x: number; y: number }[]; x: number; y: number }
    return { key: edgeKey(v, w), from: v, to: w, d: smooth(points), labelX: x, labelY: y }
  })
  const { width = 0, height = 0 } = graph.graph()
  return { boxes, routes, width, height }
}

function smooth(points: { x: number; y: number }[]): string {
  const at = (p: { x: number; y: number }) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  if (points.length < 3) return `M${points.map(at).join('L')}`
  let d = `M${at(points[0])}`
  for (let i = 1; i < points.length - 2; i++) {
    const middle = { x: (points[i].x + points[i + 1].x) / 2, y: (points[i].y + points[i + 1].y) / 2 }
    d += `Q${at(points[i])} ${at(middle)}`
  }
  return `${d}Q${at(points.at(-2)!)} ${at(points.at(-1)!)}`
}
