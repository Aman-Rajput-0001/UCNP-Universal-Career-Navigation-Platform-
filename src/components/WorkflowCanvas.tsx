import { branch, related, changeGoal } from '../services/graph'
import { useState, useCallback, useMemo, useEffect, useRef } from 'react'
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
  type Node,
  type Edge,
  type NodeMouseHandler,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { workflowNodeTypes } from '../nodes'
import { NodeLibrary } from './NodeLibrary'
import { NodeConfigPanel } from './NodeConfigPanel'
import { CareerComparisonModal } from './CareerComparisonModal'
import { MockInterviewModal } from './MockInterviewModal'
import {
  writeWorkflow,
  readWorkflow,
} from '../services/workflowStorage'
import {
  checkBackendHealth,
  fetchRoadmapProgressApi,
  simulateCareerApi,
} from '../services/api'
import { WORKFLOW_NODE_DEFINITIONS, type NodeTypeDefinition } from '../data/nodeLibrary'
import type {
  StudentProfileNodeData,
  AIRoadmapNodeData,
  SimulationNodeData,
  WorkflowNodeData,
} from '../types/workflow'

const defaultInitialNodes: Node<WorkflowNodeData>[] = [
  // 1. INPUT
  {
    id: 'student-profile-1',
    type: 'studentProfileNode',
    position: { x: 100, y: 140 },
    data: {
      title: 'Student Profile',
      description: 'Education, strengths & career preferences',
      category: 'input',
      icon: '🎓',
      status: 'idle',
      educationLevel: "Bachelor's Degree",
      degreeOrCourse: 'B.Tech',
      branchOrSubject: 'Computer Science',
      currentYear: '3rd Year',
      skills: 'Python, SQL, React',
      interests: 'Machine Learning, Web Development',
      strengths: 'Analytical Thinking, Fast Learner',
      weaknesses: 'Networking, Public Speaking',
      careerGoal: 'AI Engineer / Full Stack Developer',
      availableTime: '15 hrs/week',
      summaryItems: [
        { label: 'Category', value: 'INPUT' },
        { label: 'Focus', value: 'Background & Skills' },
      ],
    } as StudentProfileNodeData,
  },
  // 2. DISCOVERY
  {
    id: 'career-discovery-1',
    type: 'careerDiscoveryNode',
    position: { x: 460, y: 140 },
    data: {
      title: 'Career Discovery',
      description: 'Discover viable careers irrespective of degree limitations',
      category: 'discovery',
      icon: '🧭',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'DISCOVERY' },
        { label: 'Scope', value: 'Skill & Interest Matching' },
      ],
    },
  },
  // 3. ANALYSIS
  {
    id: 'eligibility-checker-1',
    type: 'eligibilityCheckerNode',
    position: { x: 820, y: 140 },
    data: {
      title: 'Eligibility Checker',
      description: 'Check eligibility criteria & non-degree entry routes',
      category: 'analysis',
      icon: '✅',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'ANALYSIS' },
        { label: 'Criteria', value: 'Degrees vs Skill routes' },
      ],
    },
  },
  {
    id: 'skill-gap-analysis-1',
    type: 'skillGapAnalysisNode',
    position: { x: 1180, y: 140 },
    data: {
      title: 'Skill Gap Analysis',
      description: 'Identify missing core and emerging skill gaps',
      category: 'analysis',
      icon: '📊',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'ANALYSIS' },
        { label: 'Benchmark', value: 'Target Competencies' },
      ],
    },
  },
  // 4. GOAL
  {
    id: 'career-goal-1',
    type: 'careerGoalNode',
    position: { x: 1180, y: 390 },
    data: {
      title: 'Career Goal',
      description: 'Target role, expected timeline & compensation',
      category: 'career',
      icon: '🎯',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'GOAL' },
        { label: 'Target', value: 'AI Engineer / Full Stack Developer' },
      ],
    },
  },
  // 5. ROADMAP
  {
    id: 'ai-roadmap-1',
    type: 'aiRoadmapNode',
    position: { x: 820, y: 390 },
    data: {
      title: 'AI Roadmap',
      description: 'Step-by-step personalized career transition plan',
      category: 'roadmap',
      icon: '🗺️',
      status: 'idle',
      targetCareer: 'AI Engineer / Full Stack Developer',
      summaryItems: [
        { label: 'Category', value: 'ROADMAP' },
        { label: 'Plan', value: 'Adaptive Milestones' },
      ],
    } as AIRoadmapNodeData,
  },
  // 6. EXECUTION
  {
    id: 'learning-1',
    type: 'learningNode',
    position: { x: 460, y: 390 },
    data: {
      title: 'Learning',
      description: 'Curated courses, docs, tutorials & practice material',
      category: 'learning',
      icon: '📚',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'EXECUTION' },
        { label: 'Content', value: 'Courses & Tutorials' },
      ],
    },
  },
  {
    id: 'projects-1',
    type: 'projectsNode',
    position: { x: 100, y: 390 },
    data: {
      title: 'Projects',
      description: 'Proof-of-work project suggestions with GitHub guidance',
      category: 'learning',
      icon: '🛠️',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'EXECUTION' },
        { label: 'Portfolio', value: 'Production Blueprints' },
      ],
    },
  },
  {
    id: 'certification-1',
    type: 'certificationNode',
    position: { x: 100, y: 640 },
    data: {
      title: 'Certification',
      description: 'Recognized industry credentials and accreditations',
      category: 'learning',
      icon: '📜',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'EXECUTION' },
        { label: 'Validation', value: 'Industry Credentials' },
      ],
    },
  },
  {
    id: 'internship-1',
    type: 'internshipNode',
    position: { x: 460, y: 640 },
    data: {
      title: 'Internship',
      description: 'Entry-level work opportunities and experiential learning',
      category: 'action',
      icon: '💼',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'EXECUTION' },
        { label: 'Hands-on', value: 'Industry Apprenticeship' },
      ],
    },
  },
  {
    id: 'resume-1',
    type: 'resumeNode',
    position: { x: 820, y: 640 },
    data: {
      title: 'Resume',
      description: 'Skill-first ATS resume generation & optimization',
      category: 'action',
      icon: '📄',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'EXECUTION' },
        { label: 'Format', value: 'ATS Tailored' },
      ],
    },
  },
  {
    id: 'interview-1',
    type: 'interviewNode',
    position: { x: 1180, y: 640 },
    data: {
      title: 'Interview',
      description: 'Role-specific mock interview simulations & feedback',
      category: 'action',
      icon: '🎤',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'EXECUTION' },
        { label: 'Prep', value: 'Technical & Behavioral' },
      ],
    },
  },
  // 7. CAREER GROWTH
  {
    id: 'job-1',
    type: 'jobNode',
    position: { x: 1180, y: 890 },
    data: {
      title: 'Job',
      description: 'Curated job opportunities matched to candidate capabilities',
      category: 'career',
      icon: '🚀',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'CAREER GROWTH' },
        { label: 'Target Role', value: 'Full-time Placement' },
      ],
    },
  },
  {
    id: 'career-growth-1',
    type: 'careerGrowthNode',
    position: { x: 820, y: 890 },
    data: {
      title: 'Career Growth',
      description: 'Long-term promotion, upskilling and leadership tracking',
      category: 'career',
      icon: '📈',
      status: 'idle',
      summaryItems: [
        { label: 'Category', value: 'CAREER GROWTH' },
        { label: 'Ladder', value: 'Promotion & Seniority' },
      ],
    },
  },
]

const defaultInitialEdges: Edge[] = [
  // INPUT → DISCOVERY
  {
    id: 'edge-1-2',
    source: 'student-profile-1',
    target: 'career-discovery-1',
    animated: true,
    style: { stroke: '#4f46e5', strokeWidth: 2.5 },
  },
  // DISCOVERY → ELIGIBILITY
  {
    id: 'edge-2-3',
    source: 'career-discovery-1',
    target: 'eligibility-checker-1',
    animated: true,
    style: { stroke: '#4f46e5', strokeWidth: 2.5 },
  },
  // ELIGIBILITY → SKILL GAP
  {
    id: 'edge-3-4',
    source: 'eligibility-checker-1',
    target: 'skill-gap-analysis-1',
    animated: true,
    style: { stroke: '#4f46e5', strokeWidth: 2.5 },
  },
  // SKILL GAP → CAREER GOAL
  {
    id: 'edge-4-5',
    source: 'skill-gap-analysis-1',
    target: 'career-goal-1',
    animated: true,
    style: { stroke: '#6366f1', strokeWidth: 2.5 },
  },
  // CAREER GOAL → AI ROADMAP
  {
    id: 'edge-5-6',
    source: 'career-goal-1',
    target: 'ai-roadmap-1',
    animated: true,
    style: { stroke: '#6366f1', strokeWidth: 2.5 },
  },
  // AI ROADMAP → LEARNING
  {
    id: 'edge-6-7',
    source: 'ai-roadmap-1',
    target: 'learning-1',
    animated: true,
    style: { stroke: '#6366f1', strokeWidth: 2.5 },
  },
  // LEARNING → PROJECTS
  {
    id: 'edge-7-8',
    source: 'learning-1',
    target: 'projects-1',
    animated: true,
    style: { stroke: '#06b6d4', strokeWidth: 2.5 },
  },
  // PROJECTS → CERTIFICATION
  {
    id: 'edge-8-9',
    source: 'projects-1',
    target: 'certification-1',
    animated: true,
    style: { stroke: '#06b6d4', strokeWidth: 2.5 },
  },
  // CERTIFICATION → INTERNSHIP
  {
    id: 'edge-9-10',
    source: 'certification-1',
    target: 'internship-1',
    animated: true,
    style: { stroke: '#06b6d4', strokeWidth: 2.5 },
  },
  // INTERNSHIP → RESUME
  {
    id: 'edge-10-11',
    source: 'internship-1',
    target: 'resume-1',
    animated: true,
    style: { stroke: '#3b82f6', strokeWidth: 2.5 },
  },
  // RESUME → INTERVIEW
  {
    id: 'edge-11-12',
    source: 'resume-1',
    target: 'interview-1',
    animated: true,
    style: { stroke: '#3b82f6', strokeWidth: 2.5 },
  },
  // INTERVIEW → JOB
  {
    id: 'edge-12-13',
    source: 'interview-1',
    target: 'job-1',
    animated: true,
    style: { stroke: '#10b981', strokeWidth: 2.5 },
  },
  // JOB → CAREER GROWTH
  {
    id: 'edge-13-14',
    source: 'job-1',
    target: 'career-growth-1',
    animated: true,
    style: { stroke: '#10b981', strokeWidth: 2.5 },
  },
]

function completePathway(nodes:Node<WorkflowNodeData>[],edges:Edge[]){
  const extra:Node<WorkflowNodeData>[] = []
  const links:Edge[]=[]
  for (const [index,type] of ['marketTrendsNode','simulationNode'].entries()){
    const item=WORKFLOW_NODE_DEFINITIONS.find(n=>n.type===type)!
    const id=type+'-'+nodes[0].id
    extra.push({id,type,position:{x:460-index*360,y:890},data:{
      title:item.name,description:item.description,category:item.category,icon:item.icon,
      status:'idle',reverse:true,summaryItems:item.defaultSummary}})
    links.push({id:'link-'+id,source:index?extra[0].id:nodes[13].id,target:id,animated:true})
  }
  return {nodes:[...nodes,...extra],edges:[...edges,...links]}
}
const initial=completePathway(defaultInitialNodes,defaultInitialEdges)

export function WorkflowCanvas({saved,accountName,logout}:{saved:Awaited<ReturnType<typeof readWorkflow>>,accountName:string,logout:()=>void}) {
  const generation = useRef(0)
  const [nodes, setNodes] = useState<Node<WorkflowNodeData>[]>(() => {
    return saved ? saved.nodes : initial.nodes
  })
  const [edges, setEdges] = useState<Edge[]>(() => {
    return saved ? saved.edges : initial.edges
  })
  const [isLibraryOpen, setIsLibraryOpen] = useState(() => window.innerWidth > 900)
  useEffect(()=>{
    const mobile=window.matchMedia('(max-width:900px)')
    const close=()=>{if(mobile.matches)setIsLibraryOpen(false)}
    mobile.addEventListener('change',close)
    return ()=>mobile.removeEventListener('change',close)
  },[])
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [listMode,setListMode]=useState(true)
  const [toolsOpen,setToolsOpen]=useState(false)
  const [checkpoint,setCheckpoint]=useState(false)
  const [restored,setRestored]=useState(0)
  const [source,setSource]=useState('')
  useEffect(()=>{
    const onSource=(e:Event)=>setSource((e as CustomEvent<string>).detail)
    window.addEventListener('provider',onSource)
    return ()=>window.removeEventListener('provider',onSource)
  },[])
  const [mode, setMode] = useState('')
  const [backendConnected, setBackendConnected] = useState<boolean | null>(null)
  const [isCompareOpen, setIsCompareOpen] = useState(false)
  const [isMockModalOpen, setIsMockModalOpen] = useState(false)
  const [customWhatIfInput, setCustomWhatIfInput] = useState('')

  // Verify backend health on mount and periodically
  useEffect(() => {
    let isMounted = true

    const runHealthCheck = async () => {
      const res = await checkBackendHealth()
      if (isMounted) {
        setBackendConnected(res.connected)
        setMode(res.data ? [res.data.storage, res.data.ai].filter(Boolean).join(' · ') : '')
      }
    }

    runHealthCheck()
    const intervalId = setInterval(runHealthCheck, 10000)

    return () => {
      isMounted = false
      clearInterval(intervalId)
    }
  }, [])

  // Hydrate roadmap progress from backend on initial mount if a roadmap node is present
  useEffect(() => {
    let active = true
    for (const root of nodes.filter(n => n.type === 'aiRoadmapNode' && n.data.progressKey)) {
      fetchRoadmapProgressApi(String(root.data.progressKey)).then(({data}) => {
        if (!active || !data?.total_steps) return
        const completed = Object.keys(data.step_statuses).filter(k => data.step_statuses[k] === 'completed')
        setNodes(prev => prev.map(n => {
          if (n.id === root.id && n.data.progressKey === root.data.progressKey)
            return {...n,data:{...n.data,progressPercentage:data.progress_percentage,progressData:data,completedStepIds:completed}}
          const state = data.step_statuses[String(n.data.stepId)]
          if (!state || !n.id.startsWith('step-node-'+root.id+'-')) return n
          return {...n,data:{...n.data,progressStatus:state,status:state==='completed'?'success':state==='in_progress'?'running':'idle'}}
        }))
      })
    }
    return () => {active = false}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored])

  // Auto-dismiss notification toast
  useEffect(() => {
    if (!toastMessage) return
    const timer = setTimeout(() => setToastMessage(null), 2500)
    return () => clearTimeout(timer)
  }, [toastMessage])

  const onNodesChange: OnNodesChange<Node<WorkflowNodeData>> = useCallback(
    (changes) => {
      setNodes((nds) => {
        const nextNodes = applyNodeChanges(changes, nds)
        const selectedStillExists = nextNodes.some((n) => n.id === selectedNodeId)
        if (!selectedStillExists && selectedNodeId) {
          setSelectedNodeId(null)
        }
        return nextNodes
      })
    },
    [selectedNodeId]
  )

  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    []
  )

  const onConnect: OnConnect = useCallback(
    (connection) => {
      if (connection.source === connection.target || related(connection.target, edges).has(connection.source)) {
        setToastMessage('Connect forward to avoid a loop')
        return
      }
      if(edges.some(e=>e.source===connection.source && e.target===connection.target))return
      setEdges(eds => addEdge({...connection, animated:true}, eds))
    },
    [edges]
  )

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    setSelectedNodeId(node.id)
    if (window.innerWidth <= 900) setIsLibraryOpen(false)
  }, [])

  const onPaneClick = useCallback(() => {
    setSelectedNodeId(null)
  }, [])

  const handleAddNode = useCallback((nodeDef: NodeTypeDefinition) => {
    const id = `${nodeDef.type}-${Date.now()}`
    
    setNodes((nds) => {
      let xPos = 380
      let yPos = 200

      if (nds.length > 0) {
        // Find rightmost node and place with 360px ergonomic spacing
        const rightmost = nds.reduce((prev, curr) =>
          curr.position.x > prev.position.x ? curr : prev
        , nds[0])
        xPos = rightmost.position.x + 360
        yPos = rightmost.position.y + ((nds.length % 2 === 1) ? 30 : -20)
      }

      const newNode: Node<WorkflowNodeData> = {
        id,
        type: nodeDef.type,
        position: { x: xPos, y: yPos },
        data: {
          title: nodeDef.name,
          description: nodeDef.description,
          category: nodeDef.category,
          icon: nodeDef.icon,
          status: 'idle',
          summaryItems: nodeDef.defaultSummary || [],
        },
      }
      return [...nds, newNode]
    })

    setSelectedNodeId(id)
    setToolsOpen(false)
    if (window.innerWidth <= 900) setIsLibraryOpen(false)
  }, [])

  useEffect(()=>{
    if (!checkpoint) return
    void writeWorkflow(nodes,edges).catch(()=>setToastMessage('Workflow sync failed. Please save again.'))
    setCheckpoint(false)
  },[checkpoint,nodes,edges])

  const handleUpdateNodeData = useCallback(
    (nodeId: string, updatedData: Partial<WorkflowNodeData>) => {
      const roadmap = (updatedData as AIRoadmapNodeData).roadmapResult
      if (updatedData.progressData || updatedData.lastMockSessionId || updatedData.replanSummary || updatedData.profileId || updatedData.applications || updatedData.credentials || updatedData.roadmapResult) setCheckpoint(true)
      const prefix = 'step-node-'+nodeId+'-'
      if (roadmap) {
        const ids = new Set(roadmap.steps.map(step=>prefix+step.id))
        setEdges(prev => [...prev.filter(e => !e.target.startsWith(prefix) &&
          (!e.source.startsWith(prefix) || ids.has(e.source))), ...roadmap.steps.map((step,i)=>{
          const source=i ? prefix+roadmap.steps[i-1].id : nodeId
          return {id:'route-'+prefix+step.id, source,target:prefix+step.id,animated:true}
        })])
      }
      setNodes(nds => {
        const node = nds.find(n => n.id === nodeId)
        if (!node) return nds
        const goal = updatedData.careerGoal
        const changed = typeof goal === 'string' && goal !== node.data.careerGoal
        const applied = updatedData.status==='success' && typeof updatedData.targetCareer==='string' &&
          ['aiRoadmapNode','skillGapAnalysisNode','eligibilityCheckerNode'].includes(node.type||'')
        const linked=related(nodeId,edges)
        const updated = changed ? changeGoal(nds,edges,nodeId,goal) : applied ? nds.map(n=>{
          if(!linked.has(n.id) || ['simulationNode','roadmapStepNode'].includes(n.type||'') ||
             n.data.targetCareer===updatedData.targetCareer)return n
          return {...n,data:{...n.data,targetCareer:updatedData.targetCareer,careerFocus:updatedData.targetCareer,
            status:'idle' as const,statusMessage:'Refresh for new target',roadmapResult:undefined,progressKey:undefined,
            completedStepIds:[],eligibilityResult:undefined,skillGapResult:undefined,learningRecommendations:undefined,
            projectRecommendations:undefined,interviewSuite:undefined,internshipData:undefined,entryRoleData:undefined,
            guidance:undefined,stagesData:undefined,trendsData:undefined,lastMockSessionId:undefined,credentialsList:undefined,
            summaryItems:[{label:'Target',value:String(updatedData.targetCareer)}]}}
        }) : nds
        const next=updated.map(n => n.id === nodeId ? {...n,data:{...n.data,...updatedData}} : n)
        if (!roadmap) return next
        const keep=next.filter(n=>!n.id.startsWith(prefix))
        const completed=(updatedData as AIRoadmapNodeData).completedStepIds || []
        const y=Math.max(...keep.map(n=>n.position.y+(n.measured?.height||300)))+100
        const steps: Node<WorkflowNodeData>[] = roadmap.steps.map((step,index)=>{
          const done=completed.includes(step.id)
          return {id:prefix+step.id,type:'roadmapStepNode',
            position:{x:100+390*(index%4),y:y+Math.floor(index/4)*350},
            data:{title:step.title,description:step.description,category:'roadmap',icon:'📍',
              roadmapId:nodeId,stepId:step.id,stepType:step.type,estimatedDuration:step.estimated_duration,
              status:done?'success':'idle',progressStatus:done?'completed':'not_started',
              skills:step.skills,projects:step.projects,resources:step.resources,
              completionCriteria:step.completion_criteria,prerequisites:step.prerequisites}}
        })
        return [...keep,...steps]
      })
    },
    [edges]
  )

  // Remove orphaned generated steps after a goal change or roadmap deletion.
  useEffect(() => {
    const dead = new Set(nodes.filter(n => n.type === 'roadmapStepNode' &&
      !nodes.some(r => r.type === 'aiRoadmapNode' && r.data.roadmapResult && n.id.startsWith('step-node-'+r.id+'-'))).map(n=>n.id))
    if (!dead.size) return
    setNodes(list => list.filter(n=>!dead.has(n.id)))
    setEdges(list => list.filter(e=>!dead.has(e.source) && !dead.has(e.target)))
  }, [nodes])

  const handleSaveWorkflow = useCallback(async () => {
    try {await writeWorkflow(nodes,edges);setToastMessage('Saved to your account')}
    catch {setToastMessage('Save failed. Retry before leaving.')}
  },[nodes,edges])

  const handleLoadWorkflow = useCallback(async () => {
    let saved
    try {saved=await readWorkflow()}catch{setToastMessage('Load failed. Retry.');return}
    if (saved) {
      setRestored(v=>v+1)
    generation.current++
      setNodes(saved.nodes)
      setToolsOpen(false)
      setEdges(saved.edges)
      setSelectedNodeId(null)
      setToastMessage('Workflow loaded')
    } else {
      setToastMessage('No saved workflow found')
    }
  }, [])

  const handleDeleteNode = useCallback((nodeId: string) => {
    setNodes((nds) => nds.filter((n) => n.id !== nodeId))
    setEdges((eds) => eds.filter((e) => e.source !== nodeId && e.target !== nodeId))
    setSelectedNodeId((currentId) => (currentId === nodeId ? null : currentId))
    setToastMessage('Node deleted')
  }, [])

  // Keyboard shortcut: Press Delete or Backspace to delete selected node
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is currently typing in an input, textarea, or contentEditable element
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedNodeId) {
        e.preventDefault()
        handleDeleteNode(selectedNodeId)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedNodeId, handleDeleteNode])

  // Ergonomic Auto-Layout: Arranges all canvas nodes in a neat, orderly flow
  const handleAutoLayout = useCallback(() => {
    if (nodes.length === 0) return

    setNodes((currentNodes) => {
      const startX = 100
      const startY = 140
      const xGap = 360
      const yGap = Math.max(300,...currentNodes.map(n=>(n.measured?.height||250)+55))
      const nodesPerRow = 4

      // Sequence of the 14 core nodes for optimal visual reading:
      // Row 1: Student Profile -> Career Discovery -> Eligibility Checker -> Skill Gap Analysis
      // Row 2: Career Goal -> AI Roadmap -> Learning -> Projects
      // Row 3: Certification -> Internship -> Resume -> Interview
      // Row 4: Job -> Career Growth
      const desiredOrder = [
        'studentProfileNode',
        'careerDiscoveryNode',
        'eligibilityCheckerNode',
        'skillGapAnalysisNode',
        'careerGoalNode',
        'aiRoadmapNode',
        'learningNode',
        'projectsNode',
        'certificationNode',
        'internshipNode',
        'resumeNode',
        'interviewNode',
        'jobNode',
        'careerGrowthNode',
      ]

      // Sort current nodes matching core workflow order first, then others
      const sorted = [...currentNodes].sort((a, b) => {
        const idxA = desiredOrder.indexOf(a.type || '')
        const idxB = desiredOrder.indexOf(b.type || '')
        if (idxA !== -1 && idxB !== -1) return idxA - idxB
        if (idxA !== -1) return -1
        if (idxB !== -1) return 1
        return 0
      })

      return sorted.map((node, index) => {
        const row = Math.floor(index / nodesPerRow)
        // Snake flow: alternate left-to-right and right-to-left for intuitive edge curves
        const isReversedRow = row % 2 === 1
        const col = isReversedRow ? (nodesPerRow - 1 - (index % nodesPerRow)) : (index % nodesPerRow)

        return {
          ...node,
          data:{...node.data,reverse:isReversedRow},
          position: {
            x: startX + col * xGap,
            y: startY + row * yGap,
          },
        }
      })
    })

    setToastMessage('Canvas auto-arranged cleanly!')
  }, [nodes.length])

  const handleDeleteWorkflow = useCallback(async () => {

    const confirmed = window.confirm(
      'Are you sure you want to delete the entire workflow? This will remove all nodes, connections, and clear saved workflow state.'
    )
    if (!confirmed) return

    generation.current++
    try {await writeWorkflow([],[])}catch{setToastMessage('Clear failed. Workflow retained.');return}
    setNodes([])
    setEdges([])
    setSelectedNodeId(null)
    setToastMessage('Workflow deleted')
  }, [])

  const handleGenerateCareerProgressionPathway = useCallback(() => {
    if (nodes.length && !window.confirm('Replace the current canvas with a new pathway? Save first to keep your changes.')) return
    // Collect profile data if user already filled it out, otherwise use clean defaults
    const profileNode = (selectedNodeId ? branch(nodes,edges,selectedNodeId) : nodes).find(n=>n.type==='studentProfileNode')
    const profileData = (profileNode?.data || {}) as StudentProfileNodeData
    const timestamp = Date.now()

    // 14 Core Workflow Nodes structured in an ergonomic 4-row layout:
    // INPUT -> DISCOVERY -> ANALYSIS -> GOAL -> ROADMAP -> EXECUTION -> CAREER GROWTH
    const coreNodes: Node<WorkflowNodeData>[] = [
      // 1. INPUT
      {
        id: `student-profile-${timestamp}`,
        type: 'studentProfileNode',
        position: { x: 100, y: 140 },
        data: {
          title: 'Student Profile',
          description: 'Education, strengths & career preferences',
          category: 'input',
          icon: '🎓',
          status: 'idle',
          educationLevel: profileData.educationLevel || "Bachelor's Degree",
          degreeOrCourse: profileData.degreeOrCourse || 'B.Tech',
          branchOrSubject: profileData.branchOrSubject || 'Computer Science',
          currentYear: profileData.currentYear || '3rd Year',
          skills: profileData.skills || 'Python, SQL, React',
          interests: profileData.interests || 'Machine Learning, Web Development',
          strengths: profileData.strengths || 'Analytical Thinking, Fast Learner',
          weaknesses: profileData.weaknesses || 'Networking, Public Speaking',
          careerGoal: profileData.careerGoal || 'AI Engineer / Full Stack Developer',
          availableTime: profileData.availableTime || '15 hrs/week',
          summaryItems: [
            { label: 'Category', value: 'INPUT' },
            { label: 'Focus', value: 'Background & Skills' },
          ],
        } as StudentProfileNodeData,
      },
      // 2. DISCOVERY
      {
        id: `career-discovery-${timestamp}`,
        type: 'careerDiscoveryNode',
        position: { x: 460, y: 140 },
        data: {
          title: 'Career Discovery',
          description: 'Discover viable careers irrespective of degree limitations',
          category: 'discovery',
          icon: '🧭',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'DISCOVERY' },
            { label: 'Scope', value: 'Skill & Interest Matching' },
          ],
        },
      },
      // 3. ANALYSIS
      {
        id: `eligibility-checker-${timestamp}`,
        type: 'eligibilityCheckerNode',
        position: { x: 820, y: 140 },
        data: {
          title: 'Eligibility Checker',
          description: 'Check eligibility criteria & non-degree entry routes',
          category: 'analysis',
          icon: '✅',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'ANALYSIS' },
            { label: 'Criteria', value: 'Degrees vs Skill routes' },
          ],
        },
      },
      {
        id: `skill-gap-analysis-${timestamp}`,
        type: 'skillGapAnalysisNode',
        position: { x: 1180, y: 140 },
        data: {
          title: 'Skill Gap Analysis',
          description: 'Identify missing core and emerging skill gaps',
          category: 'analysis',
          icon: '📊',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'ANALYSIS' },
            { label: 'Benchmark', value: 'Target Competencies' },
          ],
        },
      },
      // 4. GOAL
      {
        id: `career-goal-${timestamp}`,
        type: 'careerGoalNode',
        position: { x: 1180, y: 390 },
        data: {
          title: 'Career Goal',
          description: 'Target role, expected timeline & compensation',
          category: 'career',
          icon: '🎯',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'GOAL' },
            { label: 'Target', value: profileData.careerGoal || 'AI Engineer / Full Stack Developer' },
          ],
        },
      },
      // 5. ROADMAP
      {
        id: `ai-roadmap-${timestamp}`,
        type: 'aiRoadmapNode',
        position: { x: 820, y: 390 },
        data: {
          title: 'AI Roadmap',
          description: 'Step-by-step personalized career transition plan',
          category: 'roadmap',
          icon: '🗺️',
          status: 'idle',
          targetCareer: profileData.careerGoal || 'Full Stack Developer',
          summaryItems: [
            { label: 'Category', value: 'ROADMAP' },
            { label: 'Plan', value: 'Adaptive Milestones' },
          ],
        } as AIRoadmapNodeData,
      },
      // 6. EXECUTION
      {
        id: `learning-${timestamp}`,
        type: 'learningNode',
        position: { x: 460, y: 390 },
        data: {
          title: 'Learning',
          description: 'Curated courses, docs, tutorials & practice material',
          category: 'learning',
          icon: '📚',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'EXECUTION' },
            { label: 'Content', value: 'Courses & Tutorials' },
          ],
        },
      },
      {
        id: `projects-${timestamp}`,
        type: 'projectsNode',
        position: { x: 100, y: 390 },
        data: {
          title: 'Projects',
          description: 'Proof-of-work project suggestions with GitHub guidance',
          category: 'learning',
          icon: '🛠️',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'EXECUTION' },
            { label: 'Portfolio', value: 'Production Blueprints' },
          ],
        },
      },
      {
        id: `certification-${timestamp}`,
        type: 'certificationNode',
        position: { x: 100, y: 640 },
        data: {
          title: 'Certification',
          description: 'Recognized industry credentials and accreditations',
          category: 'learning',
          icon: '📜',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'EXECUTION' },
            { label: 'Validation', value: 'Industry Credentials' },
          ],
        },
      },
      {
        id: `internship-${timestamp}`,
        type: 'internshipNode',
        position: { x: 460, y: 640 },
        data: {
          title: 'Internship',
          description: 'Entry-level work opportunities and experiential learning',
          category: 'action',
          icon: '💼',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'EXECUTION' },
            { label: 'Hands-on', value: 'Industry Apprenticeship' },
          ],
        },
      },
      {
        id: `resume-${timestamp}`,
        type: 'resumeNode',
        position: { x: 820, y: 640 },
        data: {
          title: 'Resume',
          description: 'Skill-first ATS resume generation & optimization',
          category: 'action',
          icon: '📄',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'EXECUTION' },
            { label: 'Format', value: 'ATS Tailored' },
          ],
        },
      },
      {
        id: `interview-${timestamp}`,
        type: 'interviewNode',
        position: { x: 1180, y: 640 },
        data: {
          title: 'Interview',
          description: 'Role-specific mock interview simulations & feedback',
          category: 'action',
          icon: '🎤',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'EXECUTION' },
            { label: 'Prep', value: 'Technical & Behavioral' },
          ],
        },
      },
      // 7. CAREER GROWTH
      {
        id: `job-${timestamp}`,
        type: 'jobNode',
        position: { x: 1180, y: 890 },
        data: {
          title: 'Job',
          description: 'Curated job opportunities matched to candidate capabilities',
          category: 'career',
          icon: '🚀',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'CAREER GROWTH' },
            { label: 'Target Role', value: 'Full-time Placement' },
          ],
        },
      },
      {
        id: `career-growth-${timestamp}`,
        type: 'careerGrowthNode',
        position: { x: 820, y: 890 },
        data: {
          title: 'Career Growth',
          description: 'Long-term promotion, upskilling and leadership tracking',
          category: 'career',
          icon: '📈',
          status: 'idle',
          summaryItems: [
            { label: 'Category', value: 'CAREER GROWTH' },
            { label: 'Ladder', value: 'Promotion & Seniority' },
          ],
        },
      },
    ]

    // Directed edges connecting the complete workflow sequentially:
    // 0: Profile -> 1: Discovery -> 2: Eligibility -> 3: Skill Gap -> 4: Career Goal ->
    // 5: AI Roadmap -> 6: Learning -> 7: Projects -> 8: Certification -> 9: Internship ->
    // 10: Resume -> 11: Interview -> 12: Job -> 13: Growth
    const coreEdges: Edge[] = [
      {
        id: `edge-core-1-2-${timestamp}`,
        source: coreNodes[0].id,
        target: coreNodes[1].id,
        animated: true,
        style: { stroke: '#4f46e5', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-2-3-${timestamp}`,
        source: coreNodes[1].id,
        target: coreNodes[2].id,
        animated: true,
        style: { stroke: '#4f46e5', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-3-4-${timestamp}`,
        source: coreNodes[2].id,
        target: coreNodes[3].id,
        animated: true,
        style: { stroke: '#4f46e5', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-4-5-${timestamp}`,
        source: coreNodes[3].id,
        target: coreNodes[4].id,
        animated: true,
        style: { stroke: '#6366f1', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-5-6-${timestamp}`,
        source: coreNodes[4].id,
        target: coreNodes[5].id,
        animated: true,
        style: { stroke: '#6366f1', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-6-7-${timestamp}`,
        source: coreNodes[5].id,
        target: coreNodes[6].id,
        animated: true,
        style: { stroke: '#6366f1', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-7-8-${timestamp}`,
        source: coreNodes[6].id,
        target: coreNodes[7].id,
        animated: true,
        style: { stroke: '#06b6d4', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-8-9-${timestamp}`,
        source: coreNodes[7].id,
        target: coreNodes[8].id,
        animated: true,
        style: { stroke: '#06b6d4', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-9-10-${timestamp}`,
        source: coreNodes[8].id,
        target: coreNodes[9].id,
        animated: true,
        style: { stroke: '#06b6d4', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-10-11-${timestamp}`,
        source: coreNodes[9].id,
        target: coreNodes[10].id,
        animated: true,
        style: { stroke: '#3b82f6', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-11-12-${timestamp}`,
        source: coreNodes[10].id,
        target: coreNodes[11].id,
        animated: true,
        style: { stroke: '#3b82f6', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-12-13-${timestamp}`,
        source: coreNodes[11].id,
        target: coreNodes[12].id,
        animated: true,
        style: { stroke: '#10b981', strokeWidth: 2.5 },
      },
      {
        id: `edge-core-13-14-${timestamp}`,
        source: coreNodes[12].id,
        target: coreNodes[13].id,
        animated: true,
        style: { stroke: '#10b981', strokeWidth: 2.5 },
      },
    ]

    const path=completePathway(coreNodes,coreEdges)
    generation.current++
    setNodes(path.nodes)
    setEdges(path.edges)
    setSelectedNodeId(coreNodes[0].id)
    setToolsOpen(false)
    if(window.innerWidth<=900)setIsLibraryOpen(false)
    setToastMessage('Complete Core Workflow instantiated! (INPUT → DISCOVERY → ANALYSIS → GOAL → ROADMAP → EXECUTION → CAREER GROWTH)')
  }, [nodes,edges,selectedNodeId])

  const handleSimulateAlternativeCareer = useCallback(async (careerName: string) => {
    const profileNode = (selectedNodeId ? branch(nodes,edges,selectedNodeId) : nodes).find(n=>n.type==='studentProfileNode')
    const profileData = (profileNode?.data || {}) as StudentProfileNodeData

    const candidateSkills = (profileData.skills || 'Python, SQL, React')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    setToastMessage(`Simulating pathway: "What if I choose ${careerName}?"...`)

    const startedAt = generation.current
    const res = await simulateCareerApi({
      career_name: careerName,
      education: profileData.educationLevel || "Bachelor's Degree",
      degree: profileData.degreeOrCourse || '',
      branch: profileData.branchOrSubject || '',
      current_skills: candidateSkills,
      available_time: profileData.availableTime || '15 hrs/week',
      profile_id: profileData.profileId,
    })

    if (!res.success || !res.data) {
      setToastMessage(res.error || 'Failed to simulate career')
      return
    }

    if (startedAt !== generation.current) return
    const simData = res.data
    const timestamp = Date.now()

    // Determine non-colliding position offset
    const existingSimNodes = nodes.filter((n) => n.type === 'simulationNode')
    const simIndex = existingSimNodes.length
    const xPos = 100 + simIndex * 400
    const yPos = Math.max(0,...nodes.map(n=>n.position.y+(n.measured?.height || 300)))+100

    const newSimulationNode: Node<WorkflowNodeData> = {
      id: `sim-node-${timestamp}`,
      type: 'simulationNode',
      position: { x: xPos, y: yPos },
      data: {
        title: `What-If: ${simData.career}`,
        description: simData.estimated_path,
        category: 'discovery',
        icon: '🔮',
        status: 'success',
        statusMessage: 'Simulation Complete',
        simulatedCareer: simData.career,
        simulationData: simData,
        summaryItems: [
          { label: 'Role', value: simData.career },
          { label: 'Eligibility', value: simData.eligibility.status },
          { label: 'Steps', value: `${simData.major_steps.length} Milestones` },
        ],
      } as SimulationNodeData,
    }

    // Connect edge from Student Profile to this simulation node
    const newEdges: Edge[] = []
    if (profileNode) {
      newEdges.push({
        id: `edge-profile-sim-${timestamp}`,
        source: profileNode.id,
        target: newSimulationNode.id,
        animated: true,
        style: { stroke: '#a855f7', strokeWidth: 2, strokeDasharray: '5,5' },
      })
    }

    setNodes(prev => [...prev, newSimulationNode])
    setEdges((prev) => [...prev, ...newEdges])
    setSelectedNodeId(newSimulationNode.id)
    setToolsOpen(false)
    if(window.innerWidth<=900)setIsLibraryOpen(false)
    setToastMessage(`Added separate simulation for "${simData.career}"!`)
  }, [nodes,edges,selectedNodeId])

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  )

  const canvasNodes=useMemo(()=>nodes.map(n=>{
    const reverse = n.data.reverse ?? ['careerGoalNode','aiRoadmapNode','learningNode','projectsNode','jobNode','careerGrowthNode'].includes(n.type||'')
    return reverse ? {...n,data:{...n.data,reverse:true}} : n
  }),[nodes])
  const inputs = selectedNodeId ? branch(nodes,edges,selectedNodeId) : nodes
  const scope = selectedNodeId ? branch(nodes,edges,selectedNodeId,true) : nodes
  const context = selectedNodeId ? scope : branch(nodes, edges, nodes.find(n=>n.type==='studentProfileNode')?.id || '', true)
  return (
    <div style={{ width: '100vw', height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top Application Bar */}
      <header className={toolsOpen ? "tools-open" : ""}
        style={{
          minHeight: '52px',
          background: '#0b1120',
          borderBottom: '1px solid #1e293b',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 16px',
          gap: '10px',
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button
            onClick={() => { setIsLibraryOpen((prev) => !prev); if (window.innerWidth <= 900) setSelectedNodeId(null) }}
            type="button"
            style={{
              background: isLibraryOpen ? '#1e3a8a' : '#1e293b',
              color: isLibraryOpen ? '#93c5fd' : '#cbd5e1',
              border: isLibraryOpen ? '1px solid #3b82f6' : '1px solid #334155',
              padding: '6px 12px',
              borderRadius: '6px',
              cursor: 'pointer',
              fontSize: '12px',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s ease',
            }}
          >
            <span>⚡</span>
            <span>{isLibraryOpen ? 'Hide Nodes' : 'Add Nodes'}</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '18px' }}>🧭</span>
            <span style={{ fontWeight: 600, fontSize: '14px', letterSpacing: '-0.2px', color: '#f8fafc' }}>
              Career Navigator
            </span>
            <span
              style={{
                fontSize: '11px',
                padding: '2px 8px',
                background: '#1e293b',
                color: '#94a3b8',
                borderRadius: '12px',
                border: '1px solid #334155',
              }}
            >
              UCNP
            </span>
          </div>

          <button type="button" className="mobile-tools" aria-expanded={toolsOpen} onClick={()=>setToolsOpen(!toolsOpen)}>{toolsOpen?'Close':'Tools'}</button>
          <span style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span>•</span>
            <span>{nodes.length} nodes</span>
            <span>•</span>
            <span>{edges.length} edges</span>
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="signout" title={accountName} onClick={()=>{if(confirm('Sign out? Save any unsaved edits first.'))logout()}}>Sign out</button>
          <select className="jump" aria-label="Open workflow node" value={selectedNodeId||''} onChange={e=>{setSelectedNodeId(e.target.value||null); setToolsOpen(false); if(window.innerWidth<=900)setIsLibraryOpen(false)}}>
            <option value="">Open node…</option>
            {nodes.map((n,i)=><option key={n.id} value={n.id}>{i+1} · {n.data.title}</option>)}
          </select>
          {/* Backend Status Indicator */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 8px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: 500,
              backgroundColor: backendConnected
                ? 'rgba(16, 185, 129, 0.12)'
                : 'rgba(239, 68, 68, 0.12)',
              border: backendConnected
                ? '1px solid rgba(16, 185, 129, 0.3)'
                : '1px solid rgba(239, 68, 68, 0.3)',
              color: backendConnected ? '#34d399' : '#f87171',
            }}
            title={backendConnected ? 'FastAPI backend reachable' : 'Backend offline or unreachable'}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: backendConnected ? '#10b981' : '#ef4444',
                display: 'inline-block',
              }}
            />
            <span>
              Backend: {backendConnected === null ? 'Checking...' : backendConnected ? (source ? mode.split(' · ')[0]+' · Last result: '+source : mode || 'Connected') : 'Offline'}
            </span>
          </div>

          {toastMessage && (
            <span
              style={{
                fontSize: '11px',
                padding: '4px 10px',
                borderRadius: '6px',
                background: 'rgba(16, 185, 129, 0.18)',
                color: '#34d399',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                fontWeight: 500,
              }}
            >
              {toastMessage}
            </span>
          )}

          {/* Actions Group: Intelligent Flow & Tools */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(15, 23, 42, 0.6)', padding: '3px 6px', borderRadius: '8px', border: '1px solid #1e293b' }}>
            <button
              onClick={handleGenerateCareerProgressionPathway}
              type="button"
              style={{
                background: 'linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)',
                color: '#ffffff',
                border: 'none',
                padding: '5px 11px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                boxShadow: '0 2px 4px rgba(79, 70, 229, 0.25)',
                transition: 'opacity 0.15s ease',
              }}
              title="Generate connected progression chain: Skills → Projects → Portfolio → Resume → Internship → Job → Growth"
            >
              <span>🔗</span>
              <span>Full Pathway</span>
            </button>

            <button
              onClick={handleAutoLayout}
              type="button"
              style={{
                background: '#1e293b',
                color: '#38bdf8',
                border: '1px solid #334155',
                padding: '5px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#24344d'
                e.currentTarget.style.borderColor = '#38bdf8'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#1e293b'
                e.currentTarget.style.borderColor = '#334155'
              }}
              title="Cleanly arrange and space out all nodes on the canvas"
            >
              <span>📐</span>
              <span>Auto-Arrange</span>
            </button>

            <button
              onClick={() => setIsCompareOpen(true)}
              type="button"
              style={{
                background: '#065f46',
                color: '#ffffff',
                border: 'none',
                padding: '5px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                boxShadow: '0 1px 3px rgba(6, 95, 70, 0.3)',
              }}
              title="Open side-by-side career comparison matrix"
            >
              <span>⚖️</span>
              <span>Compare</span>
            </button>

            <button
              onClick={() => setIsMockModalOpen(true)}
              type="button"
              style={{
                background: '#ea580c',
                color: '#ffffff',
                border: 'none',
                padding: '5px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                boxShadow: '0 1px 3px rgba(234, 88, 12, 0.3)',
              }}
              title="Launch interactive AI Mock Interview session"
            >
              <span>🎙️</span>
              <span>Mock Interview</span>
            </button>
          </div>

          {/* Quick What-If Simulation Dropdown/Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', backgroundColor: '#131b2e', padding: '3px 6px', borderRadius: '8px', border: '1px solid #1e293b' }}>
            <span style={{ fontSize: '11px', color: '#c084fc', fontWeight: 600, paddingRight: '2px' }}>
              🔮 What-If:
            </span>
            <button
              onClick={() => handleSimulateAlternativeCareer('Data Analyst')}
              type="button"
              style={{
                background: '#1e293b',
                color: '#e2e8f0',
                border: '1px solid #334155',
                padding: '3px 7px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: 500,
              }}
              title="Simulate Data Analyst pathway"
            >
              Data Analyst
            </button>
            <button
              onClick={() => handleSimulateAlternativeCareer('Product Manager')}
              type="button"
              style={{
                background: '#1e293b',
                color: '#e2e8f0',
                border: '1px solid #334155',
                padding: '3px 7px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: 500,
              }}
              title="Simulate Product Manager pathway"
            >
              PM
            </button>
            <button
              onClick={() => handleSimulateAlternativeCareer('Government career')}
              type="button"
              style={{
                background: '#1e293b',
                color: '#e2e8f0',
                border: '1px solid #334155',
                padding: '3px 7px',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '11px',
                fontWeight: 500,
              }}
              title="Simulate Government career pathway"
            >
              Govt
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
              <input
                type="text"
                value={customWhatIfInput}
                onChange={(e) => setCustomWhatIfInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && customWhatIfInput.trim()) {
                    handleSimulateAlternativeCareer(customWhatIfInput.trim())
                    setCustomWhatIfInput('')
                  }
                }}
                placeholder="Other career..."
                style={{
                  background: '#090d16',
                  color: '#f8fafc',
                  border: '1px solid #334155',
                  borderRadius: '4px',
                  padding: '2px 6px',
                  fontSize: '10.5px',
                  width: '90px',
                  outline: 'none',
                }}
              />
              <button
                type="button"
                onClick={() => {
                  if (customWhatIfInput.trim()) {
                    handleSimulateAlternativeCareer(customWhatIfInput.trim())
                    setCustomWhatIfInput('')
                  }
                }}
                style={{
                  background: '#6366f1',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '4px',
                  padding: '2px 6px',
                  fontSize: '10.5px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
                title="Run What-If for entered career"
              >
                Go
              </button>
            </div>
          </div>

          {/* Canvas Storage & Reset Group */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(15, 23, 42, 0.6)', padding: '3px 6px', borderRadius: '8px', border: '1px solid #1e293b' }}>
            <button
              onClick={handleSaveWorkflow}
              type="button"
              style={{
                background: '#2563eb',
                color: '#ffffff',
                border: 'none',
                padding: '5px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'background-color 0.15s ease',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#1d4ed8')}
              onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = '#2563eb')}
              title="Save workflow to your account"
            >
              💾 Save
            </button>

            <button
              onClick={handleLoadWorkflow}
              type="button"
              style={{
                background: '#1e293b',
                color: '#e2e8f0',
                border: '1px solid #334155',
                padding: '5px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#273549'
                e.currentTarget.style.borderColor = '#475569'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#1e293b'
                e.currentTarget.style.borderColor = '#334155'
              }}
              title="Load saved workflow state from storage"
            >
              📂 Load
            </button>

            <button
              onClick={handleDeleteWorkflow}
              type="button"
              style={{
                background: 'rgba(239, 68, 68, 0.12)',
                color: '#f87171',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                padding: '5px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '11.5px',
                fontWeight: 500,
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#dc2626'
                e.currentTarget.style.color = '#ffffff'
                e.currentTarget.style.borderColor = '#dc2626'
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.12)'
                e.currentTarget.style.color = '#f87171'
                e.currentTarget.style.borderColor = 'rgba(239, 68, 68, 0.35)'
              }}
              title="Clear canvas and reset workflow"
            >
              🗑️ Clear
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace with Node Library Sidebar, Canvas & Node Config Panel */}
      <div className="workspace" style={{ flex: 1, display: 'flex', position: 'relative', overflow: 'hidden' }}>
        <NodeLibrary
          isOpen={isLibraryOpen}
          onClose={() => setIsLibraryOpen(false)}
          onAddNode={handleAddNode}
        />

        <div style={{ flex: 1, position: 'relative', height: '100%' }}>
          {nodes.length>0 && !selectedNode && !isLibraryOpen && <div className={'phone-path '+(listMode?'steps':'map')}>
            <div className="path-title"><strong>My pathway</strong>
              <button onClick={()=>setListMode(!listMode)}>{listMode?'View graph':'View list'}</button>
            </div>
            {listMode && nodes.map((item,i)=>{
              const incoming=edges.filter(e=>e.target===item.id)
              const source=nodes.find(n=>n.id===incoming[0]?.source)
              return <button key={item.id} className="path-card" onClick={()=>{setSelectedNodeId(item.id);setToolsOpen(false)}}>
                <span className={'step-index '+item.data.status}>{i+1}</span>
                <span><strong>{item.data.title}</strong><small>{item.data.statusMessage || (source?'From '+source.data.title: item.type==='studentProfileNode'?'Start with your background':'Choose an input')}</small></span>
                <span aria-hidden>›</span>
              </button>
            })}
          </div>}
          <ReactFlow
            nodes={canvasNodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeClick={onNodeClick}
            onPaneClick={onPaneClick}
            nodeTypes={workflowNodeTypes}
            colorMode="dark"
            fitView
            minZoom={0.07}
            maxZoom={2.2}
            defaultEdgeOptions={{
              type: 'smoothstep',
              animated: true,
              style: { stroke: '#4f46e5', strokeWidth: 2.2 },
            }}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={20}
              size={1.2}
              color="#2a3547"
            />
            <Controls
              showInteractive={false}
              style={{
                background: '#111827',
                border: '1px solid #374151',
                borderRadius: '8px',
                overflow: 'hidden',
                boxShadow: '0 8px 16px rgba(0, 0, 0, 0.4)',
              }}
            />
            {nodes.length>18 && <MiniMap
              zoomable
              pannable
              nodeColor={(n) => {
                if (n.data?.status === 'running') return '#f59e0b'
                if (n.data?.status === 'success') return '#10b981'
                if (n.data?.status === 'error') return '#ef4444'
                return '#4f46e5'
              }}
              nodeStrokeColor="#0f172a"
              nodeStrokeWidth={2}
              nodeBorderRadius={4}
              maskColor="rgba(11, 17, 32, 0.85)"
              style={{
                background: '#090d16',
                border: '1px solid #1f293d',
                borderRadius: '8px',
                width: 170,
                height: 110,
              }}
            />
            }
          </ReactFlow>

          {/* Empty Canvas Quick-Start Helper */}
          {nodes.length === 0 && (
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                border: '1px solid #334155',
                borderRadius: '16px',
                padding: '28px 36px',
                textAlign: 'center',
                maxWidth: '440px',
                boxShadow: '0 20px 40px rgba(0, 0, 0, 0.6)',
                backdropFilter: 'blur(8px)',
                zIndex: 20,
              }}
            >
              <div style={{ fontSize: '36px', marginBottom: '12px' }}>🧭</div>
              <div style={{ fontSize: '18px', fontWeight: 600, color: '#f8fafc', marginBottom: '8px' }}>
                Your Canvas is Ready
              </div>
              <div style={{ fontSize: '13px', color: '#94a3b8', lineHeight: 1.5, marginBottom: '20px' }}>
                Start by adding nodes from the left library, or load a connected career progression pathway with one click.
              </div>
              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                <button
                  onClick={() => setIsLibraryOpen(true)}
                  type="button"
                  style={{
                    backgroundColor: '#1e293b',
                    color: '#e2e8f0',
                    border: '1px solid #334155',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  ⚡ Browse Node Library
                </button>
                <button
                  onClick={handleGenerateCareerProgressionPathway}
                  type="button"
                  style={{
                    background: 'linear-gradient(135deg, #4f46e5 0%, #06b6d4 100%)',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(79, 70, 229, 0.4)',
                  }}
                >
                  🔗 Create Full Pathway
                </button>
              </div>
            </div>
          )}

          {/* Bottom Helpful Canvas Shortcuts Pill */}
          <div className="canvas-help"
            style={{
              position: 'absolute',
              bottom: '14px',
              left: '16px',
              backgroundColor: 'rgba(11, 17, 32, 0.85)',
              border: '1px solid #1e293b',
              borderRadius: '20px',
              padding: '4px 12px',
              fontSize: '11px',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              pointerEvents: 'none',
              backdropFilter: 'blur(4px)',
              zIndex: 10,
            }}
          >
            <span>💡 <b>Tip:</b> Click any node to configure</span>
            <span>•</span>
            <span>Drag handles to connect</span>
            <span>•</span>
            <span><kbd style={{ background: '#1e293b', padding: '1px 5px', borderRadius: '4px', color: '#94a3b8' }}>Del</kbd> to remove</span>
          </div>
        </div>

        {selectedNode && (
          <NodeConfigPanel key={selectedNode.id}
            selectedNode={selectedNode}
            nodes={inputs}
            descendants={scope.filter(n=>!inputs.includes(n))}
            onUpdateNodeData={handleUpdateNodeData}
            connections={selectedNode.type==="studentProfileNode" ? null : <details className="tool"><summary>Connections · {edges.filter(e=>e.target===selectedNode.id).length} inputs</summary>
              {edges.filter(e=>e.target===selectedNode.id).map(e=><button key={e.id} onClick={()=>setEdges(prev=>prev.filter(link=>link.id!==e.id))}>
                Disconnect {nodes.find(n=>n.id===e.source)?.data.title}</button>)}
              <label>Connect input<select value="" onChange={e=>onConnect({source:e.target.value,target:selectedNode.id,sourceHandle:null,targetHandle:null})}>
                <option value="" disabled>Choose a source…</option>
                {nodes.map((n,i)=>n.id!==selectedNode.id && !related(selectedNode.id,edges).has(n.id) &&
                  !edges.some(e=>e.source===n.id && e.target===selectedNode.id) &&
                  <option key={n.id} value={n.id}>{i+1} · {n.data.title}</option>)}
              </select></label>
            </details>}
            onDeleteNode={handleDeleteNode}
            onClose={() => setSelectedNodeId(null)}
          />
        )}
      </div>

      {/* Career Comparison Modal Matrix */}
      <CareerComparisonModal
        isOpen={isCompareOpen}
        onClose={() => setIsCompareOpen(false)}
        nodes={context}
      />

      {/* Interactive AI Mock Interview Modal */}
      {(() => {
        const profileNode = context.find((n) => n.type === 'studentProfileNode')
        const profileData = profileNode?.data as StudentProfileNodeData | undefined
        const roadmapNode = context.find((n) => n.type === 'aiRoadmapNode')
        const roadmapData = roadmapNode?.data as AIRoadmapNodeData | undefined
        const activeInterviewNode = context.find((n) => n.type === 'interviewNode')
        const interviewNodeData = activeInterviewNode?.data as any

        const currentTargetCareer =
          interviewNodeData?.targetCareer ||
          roadmapData?.targetCareer ||
          profileData?.careerGoal ||
          'Software Engineer'

        const currentSkills = profileData?.skills
          ? profileData.skills.split(',').map((s: string) => s.trim()).filter(Boolean)
          : ['Python', 'SQL', 'React']

        const currentProjects =
            interviewNodeData?.projects || roadmapData?.roadmapResult?.steps?.flatMap((s) => s.projects) || [
            `${currentTargetCareer} Showcase Application`,
          ]

        return (
          <MockInterviewModal
            key={currentTargetCareer}
            lastSession={interviewNodeData?.lastMockSessionId}
            isOpen={isMockModalOpen}
            onClose={() => setIsMockModalOpen(false)}
            targetCareer={currentTargetCareer}
            skills={currentSkills}
            projects={currentProjects}
            profileId={profileData?.profileId}
            onSessionCompleted={(completedSession) => {
              if (activeInterviewNode) {
                handleUpdateNodeData(activeInterviewNode.id, {
                  lastMockSessionId: completedSession.session_id,
                  status: 'success',
                  statusMessage: `Mock Score: ${completedSession.final_feedback?.overall_score ?? '—'}/10`,
                })
              }
            }}
          />
        )
      })()}
    </div>
  )
}

