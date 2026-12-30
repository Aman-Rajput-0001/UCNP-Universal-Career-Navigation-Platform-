import type { Edge, Node } from '@xyflow/react'
import type { WorkflowNodeData } from '../types/workflow'
type Item = Node<WorkflowNodeData>

// Breadth-first order resolves the nearest input before more distant ancestors.
export function related(id: string, edges: Edge[], reverse = false) {
  const found = new Set([id])
  for (const current of found) {
    for (const edge of edges) {
      if ((reverse ? edge.target : edge.source) === current)
        found.add(reverse ? edge.source : edge.target)
    }
  }
  found.delete(id)
  return found
}

export function branch(nodes: Item[], edges: Edge[], id: string, downstream = false) {
  const byId = new Map(nodes.map(n => [n.id, n]))
  const ids = [id, ...related(id, edges, true)]
  if (downstream) ids.push(...related(id, edges))
  return [...new Set(ids)].map(key => byId.get(key)).filter((n): n is Item => !!n)
}

export function changeGoal(nodes: Item[], edges: Edge[], id: string, role: string) {
  const targets = related(id, edges)
  return nodes.map(n => {
    if (!targets.has(n.id) || ['studentProfileNode','simulationNode','roadmapStepNode'].includes(n.type || '')) return n
    const {title, description, category, icon, reverse, horizon, salary, milestone, bio, educationText, resumeSkills, contact, fullName, experience, portfolio, credentials, applications} = n.data
    return {...n, data: {title, description, category, icon, reverse, horizon, salary, milestone, bio, educationText, resumeSkills, contact, fullName, experience, portfolio, credentials, applications,
      targetCareer: role, careerFocus: role, status: 'idle' as const, statusMessage:'Refresh for new goal',
      summaryItems:[{label:'Target',value:role}]}}
  })
}
