import type { Node, Edge } from '@xyflow/react'
import type { SerializedWorkflow, WorkflowNodeData } from '../types/workflow'

import {API_BASE_URL,client} from './api'

/**
 * Serializes workflow nodes and edges into a JSON-serializable structure.
 */
export function serializeWorkflow<TData extends Record<string, unknown> = WorkflowNodeData>(
  nodes: Node<TData>[],
  edges: Edge[]
): SerializedWorkflow<TData> {
  const cleanNodes = nodes.map((node) => ({
    id: node.id,
    type: node.type,
    position: {
      x: Math.round(node.position.x),
      y: Math.round(node.position.y),
    },
    data: { ...node.data },
  })) as Node<TData>[]

  const ids = new Set(cleanNodes.map(n=>n.id))
  const cleanEdges = edges.filter(e=>ids.has(e.source)&&ids.has(e.target)).map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    animated: edge.animated ?? true,
    style: edge.style,
  })) as Edge[]

  return {
    version: '1.0.0',
    updatedAt: new Date().toISOString(),
    nodes: cleanNodes,
    edges: cleanEdges,
  }
}

/**
 * Parses and loads a serialized workflow from a JSON string or storage object.
 */
export function loadWorkflow<TData extends Record<string, unknown> = WorkflowNodeData>(
  serialized: string | SerializedWorkflow<TData>
): SerializedWorkflow<TData> {
  const parsed: SerializedWorkflow<TData> =
    typeof serialized === 'string' ? JSON.parse(serialized) : serialized

  if (!parsed || !Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
    throw new Error('Invalid workflow format: nodes and edges arrays are required')
  }

  return {
    version: parsed.version || '1.0.0',
    updatedAt: parsed.updatedAt || new Date().toISOString(),
    nodes: parsed.nodes,
    edges: parsed.edges,
  }
}

let queue=Promise.resolve()
export function writeWorkflow(nodes:Node<WorkflowNodeData>[],edges:Edge[]){
  const body=JSON.stringify(serializeWorkflow(nodes,edges))
  const result=queue.then(async()=>{
    const response=await client(API_BASE_URL+'/api/workflow',{method:'PUT',headers:{'Content-Type':'application/json'},body})
    if(!response.ok)throw Error('Could not save workflow')
  })
  queue=result.catch(()=>{})
  return result
}

export async function readWorkflow(){
  await queue
  const response=await client(API_BASE_URL+'/api/workflow')
  if(!response.ok)throw Error('Could not read workflow')
  const data=await response.json()
  return data?loadWorkflow<WorkflowNodeData>(data):null
}
