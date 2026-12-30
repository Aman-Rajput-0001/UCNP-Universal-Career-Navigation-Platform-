import {useState} from 'react'
import type {Node} from '@xyflow/react'
import type {WorkflowNodeData,CertificationItem,ResumeGuidance} from '../types/workflow'
import {API_BASE_URL,client} from '../services/api'

type Item = Node<WorkflowNodeData>
type Props = {node:Item, update:(id:string, data:Partial<WorkflowNodeData>)=>void}
type Credential = {name:string, issuer:string, state:string, proof:string}
const external = {target:'_blank',rel:'noopener noreferrer'}
function safeLink(value:string){
  try { const url=new URL(value);return url.protocol==='https:'?url.href:undefined }catch{return undefined}
}

export function CareerTools({node,inputs,update}:Props & {inputs:Item[]}) {
  const data=node.data
  const find=(type:string)=>inputs.find(n=>n.type===type)
  const profile=find('studentProfileNode')
  const student=profile?.data
  const role=String(data.targetCareer || student?.careerGoal || '')
  const [goal,setGoal]=useState(role)
  const [cert,setCert]=useState('')
  const [issuer,setIssuer]=useState('')
  const [notice,setNotice]=useState('')
  const patch=(v:Partial<WorkflowNodeData>)=>update(node.id,v)
  function field(key:string,label:string,fallback='',multiline=false){
    const value=String(data[key]??fallback)
    const set=(v:string)=>patch({[key]:v})
    return <label>{label}{multiline?<textarea rows={4} value={value} onChange={e=>set(e.target.value)}/>:<input value={value} onChange={e=>set(e.target.value)}/>}</label>
  }
  if(node.type==='careerGoalNode') return <section className="tool">
    <h3>Career goal</h3>
    <label>Target role<input value={goal} onChange={e=>setGoal(e.target.value)}/></label>
    {field('horizon','Target date or timeline','6 months')}
    {field('salary','Expected pay and currency')}
    {field('milestone','First measurable milestone')}
    <button disabled={!goal.trim()} onClick={()=>{
      const value=goal.trim()
      if(profile && student?.careerGoal!==value) {
        if(!confirm('Update the connected profile and reset its previous recommendations and roadmap?'))return
        update(profile.id,{careerGoal:value,profileId:undefined,status:'idle',statusMessage:'Save updated profile'})
      }
      patch({targetCareer:value,careerGoal:value,status:'success',statusMessage:'Goal set',summaryItems:[{label:'Target',value},{label:'Timeline',value:String(data.horizon||'6 months')},{label:'Pay',value:String(data.salary || 'Open')}]})
      setNotice('Goal set. Save the connected profile and rerun Discovery to generate fresh results.')
    }}>Apply goal</button><p role="status">{notice}</p>
  </section>

  const credentials=(find('certificationNode')?.data.credentials || []) as Credential[]
  if(node.type==='certificationNode'){
    const list=(data.credentialsList || []) as CertificationItem[]
    const save=(items:Credential[])=>patch({credentials:items,status:items.length?'success':'idle',summaryItems:items.map(c=>({label:c.state,value:c.name}))})
    const add=(name:string,org:string)=>{
      if(!name.trim()||credentials.some(c=>c.name.toLowerCase()===name.trim().toLowerCase()))return
      save([...credentials,{name:name.trim(),issuer:org,state:'Planned',proof:''}]);setCert('');setIssuer('')
    }
    return <section className="tool"><h3>Credentials</h3>
      {list.length===0 && <p>Run connected Discovery for suggestions or add your own.</p>}
      {list.map((c,i)=><article key={i}><strong>{c.name}</strong><p>{c.issuer} · {c.cost_level}</p>{c.description}
        <a {...external} href={'https://www.google.com/search?q='+encodeURIComponent(c.issuer+' '+c.name+' certification')}>Find issuer ↗</a>
        <button disabled={credentials.some(x=>x.name===c.name)} onClick={()=>add(c.name,c.issuer)}>Track credential</button></article>)}
      <label>Certificate name<input value={cert} onChange={e=>setCert(e.target.value)}/></label>
      <label>Issuer<input value={issuer} onChange={e=>setIssuer(e.target.value)}/></label>
      <button disabled={!cert.trim()} onClick={()=>add(cert,issuer)}>Add certificate</button>
      {credentials.map((c,i)=>{
        const edit=(value:Partial<Credential>)=>save(credentials.map((row,j)=>i===j?{...row,...value}:row))
        return <article key={i}><strong>{c.name}</strong> · {c.issuer}
          <select aria-label="Credential status" value={c.state} onChange={e=>edit({state:e.target.value})}>{['Planned','Studying','Earned'].map(x=><option key={x}>{x}</option>)}</select>
          <label>Issuer verification link<input type="url" value={c.proof} onChange={e=>edit({proof:e.target.value})}/></label>
          {safeLink(c.proof)&&<a {...external} href={safeLink(c.proof)}>Check on issuer site ↗</a>}
          <button onClick={()=>save(credentials.filter((_,j)=>j!==i))}>Remove</button></article>
      })}<p>Only earned credentials appear on your resume. Verify them with the issuer.</p>
    </section>
  }
  if(node.type!=='resumeNode')return null
  const guidance=data.guidance as ResumeGuidance|undefined
  const education=[student?.degreeOrCourse,student?.branchOrSubject,student?.currentYear].filter(Boolean).join(' · ')
  const skills=String(student?.skills||'')
  const certs=credentials.filter(c=>c.state==='Earned').map(c=>[c.name,c.issuer,safeLink(c.proof)].filter(Boolean).join(' · ')).join('\n')
  const keywords=String(data.keywords??guidance?.top_keywords.join(', ')??skills)
  const projects=(find('projectsNode')?.data.projectRecommendations||[]) as {project_title:string}[]
  const sections=[['Summary',data.bio??''],['Skills',data.resumeSkills??skills],['Experience',data.experience],['Projects',data.portfolio],['Education',data.educationText??education],['Certifications',certs]]
  const text=[data.fullName,data.contact,data.headline??role,...sections.filter(([,v])=>v).map(([k,v])=>'\n'+k+'\n'+v)].filter(Boolean).join('\n')
  const words=[...new Set(keywords.split(',').map(k=>k.trim().toLowerCase()).filter(Boolean))]
  const absent=words.filter(k=>!text.toLowerCase().includes(k))
  const coverage=words.length?Math.round(100*(1-absent.length/words.length)):0
  const exportResume=(print:boolean)=>{
    if(print){
      const w=window.open('','_blank')
      if(!w){setNotice('Allow the print window and try again.');return}
      w.document.title='Resume'
      w.document.body.style.cssText='font:12pt/1.55 Arial;white-space:pre-wrap;margin:36px;overflow-wrap:anywhere'
      w.document.body.textContent=text;w.focus();w.print()
    }else{
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.download='Resume.txt';a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),1000)
    }
    patch({status:'success',statusMessage:'Resume prepared',summaryItems:[{label:'Role',value:role},{label:'Keywords',value:coverage+'%'}]})
  }
  return <section className="tool"><h3>Resume builder</h3><p>Review generated text and keep only work you completed.</p>
    {field('fullName','Full name')}{field('contact','Email, phone or portfolio')}{field('headline','Headline',role)}
    {guidance?.summary && <details><summary>Suggested wording to review</summary><p>{guidance.summary}</p></details>}
    {field('bio','Professional summary','',true)}
    {field('resumeSkills','Skills',skills)}{field('experience','Experience and results','',true)}
    {projects.length>0&&<p>Project prompts · {projects.map(x=>x.project_title).join(' / ')}</p>}
    {field('portfolio','Completed projects','',true)}{field('educationText','Education',education)}
    {field('keywords','Target keywords, comma separated',keywords)}
    <strong>Keyword coverage · {words.length?coverage+'%':'Add keywords'}</strong>
    <p>{absent.length?'Missing terms · '+absent.join(', '):'Review your experience for accuracy.'} This is a text check, not an employer score.</p>
    <details><summary>Preview resume</summary><pre>{text}</pre></details>
    <button disabled={!String(data.fullName||'').trim()} onClick={()=>exportResume(false)}>Download TXT</button>
    <button disabled={!String(data.fullName||'').trim()} onClick={()=>exportResume(true)}>Print / Save PDF</button>
    <p>{notice}</p>
  </section>
}

type Job={title:string,company_name:string,location:string,remote:boolean,url:string,tags:string[],job_types:string[],created_at:number}
type Feed={jobs:Job[],fetched:string,stale:boolean}
export function Listings({node,role,update}:Props & {role:string}){
  const [feed,setFeed]=useState<Feed>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [query,setQuery]=useState('')
  const [remote,setRemote]=useState(false)
  const [limit,setLimit]=useState(6)
  const intern=node.type==='internshipNode'
  const trends=node.type==='marketTrendsNode'
  const tracked=(node.data.applications||[]) as (Job & {stage:string})[]
  const save=(applications:typeof tracked)=>update(node.id,{applications})
  const load=async()=>{
    setBusy(true);setError('')
    try{
      const r=await client(API_BASE_URL+'/api/listings')
      if(!r.ok)throw Error()
      setFeed(await r.json())
    }catch{setError('Feed unavailable. Retry or search the job board directly.')}finally{setBusy(false)}
  }
  const jobs=(feed?.jobs||[]).filter(j=>{
    const title=[j.title,...j.job_types||[]].join(' ').toLowerCase()
    const hay=[title,j.location,j.company_name,...j.tags||[]].join(' ').toLowerCase()
    return (!intern||/\bintern\b|internship|praktik|werkstudent|working student|trainee/.test(title))&&(!remote||j.remote)&&query.toLowerCase().split(/\s+/).every(t=>hay.includes(t))
  })
  const tags=new Map<string,number>()
  for(const j of jobs)for(const tag of j.tags||[]) tags.set(tag,(tags.get(tag)||0)+1)
  return <section className="tool"><h3>{trends?'Market snapshot':intern?'Open internships & traineeships':'Open positions'}</h3>
    <p>India · Rubrik, Twilio, Groww, Stripe, Databricks & MongoDB</p>
    {role&&<button onClick={()=>setQuery(role.split('/')[0].trim())}>Filter by {role.split('/')[0]}</button>}
    <label>Filter by title, tag or location<input value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <label><input type="checkbox" checked={remote} onChange={e=>setRemote(e.target.checked)}/> Remote only</label>
    <button onClick={load} disabled={busy}>{busy?'Loading…':'Fetch listings'}</button>
    <button onClick={()=>{setQuery('');setRemote(false)}}>Clear filters</button>
    <a {...external} href={'https://www.linkedin.com/jobs/search/?location=India&keywords='+encodeURIComponent(query+(intern?' internship':''))}>More India jobs on LinkedIn ↗</a>
    <p role="status">{error}</p>
    {feed&&<><p>{feed.stale?'Cached · ':''}{new Date(feed.fetched).toLocaleString()} · {jobs.length} matches from {feed.jobs.length} posts</p>
      {!jobs.length&&<p>Try fewer terms or clear filters.</p>}
      {trends&&<article><strong>{jobs.filter(j=>j.remote).length} remote listings</strong>
        {[...tags].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([tag,count])=><p key={tag}>{tag} · {count}</p>)}
        <small>Counts describe this sample only. The forecasts below are curated.</small></article>}
      {jobs.slice(0,limit).map(j=><article key={j.url}><strong>{j.title}</strong><p>{j.company_name} · {j.location} {j.remote?'· Remote':''}</p>
        <a {...external} href={safeLink(j.url)}>View & apply with employer ↗</a>
        {!trends&&<button disabled={tracked.some(t=>t.url===j.url)} onClick={()=>save([...tracked,{...j,stage:'Saved'}])}>Save listing</button>}</article>)}
      {jobs.length>limit&&<button onClick={()=>setLimit(limit+10)}>More results</button>}</>}
    {tracked.map(t=><article key={t.url}><a {...external} href={safeLink(t.url)}>{t.title} · {t.company_name}</a>
      <select aria-label="Application stage" value={t.stage} onChange={e=>save(tracked.map(j=>j.url===t.url?{...j,stage:e.target.value}:j))}>{['Saved','Applied','Interview','Offer','Closed'].map(v=><option key={v}>{v}</option>)}</select>
      <button onClick={()=>save(tracked.filter(j=>j.url!==t.url))}>Remove listing</button></article>)}
  </section>
}
