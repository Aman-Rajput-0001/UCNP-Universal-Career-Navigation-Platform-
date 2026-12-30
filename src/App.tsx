import {useEffect,useState} from 'react'
import {WorkflowCanvas} from './components/WorkflowCanvas'
import {client,API_BASE_URL,setActiveAccount} from './services/api'
import {readWorkflow} from './services/workflowStorage'

type User={name:string,email:string,id:string}
export default function App(){
  const [user,setUser]=useState<User>()
  const [signup,setSignup]=useState(false)
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [mode,setMode]=useState('')
  const [workflow,setWorkflow]=useState<Awaited<ReturnType<typeof readWorkflow>>>(null)
  async function open(account:User){
    setActiveAccount(account.id)
    setWorkflow(await readWorkflow())
    setUser(account)
    setError('')
  }
  useEffect(()=>{
    const expire=()=>{setActiveAccount('');setUser(undefined);setWorkflow(null);setError('Session expired. Please sign in again.')}
    window.addEventListener('expired',expire)
    client(API_BASE_URL+'/api/health').then(r=>r.json()).then(h=>setMode(h.storage)).catch(()=>setMode('Offline'))
    client(API_BASE_URL+'/api/auth/me').then(async r=>{
      if(r.ok)await open(await r.json())
    }).catch(()=>setError('Could not load your account. Check the server.')).finally(()=>setLoading(false))
    return ()=>window.removeEventListener('expired',expire)
  },[])
  async function logout(){
    try{
      const res=await client(API_BASE_URL+'/api/auth/logout',{method:'POST'})
      if(!res.ok)throw Error()
      setActiveAccount('');setWorkflow(null);setUser(undefined);setSignup(false)
    }catch{window.alert('Sign out failed. Please retry.')}
  }
  if(user)return <WorkflowCanvas key={user.id} saved={workflow} accountName={user.name} logout={logout}/>
  return <main className="auth">
    <section className="intro"><strong>UCNP &nbsp; / &nbsp; CAREER NAVIGATOR</strong>
      <h1>Plan your<br/>next move<span>.</span></h1>
      <p>Explore career options, build a roadmap and practice interviews in one personal workspace.</p>
      <div className="route"><span>01 · Discover</span><span>02 · Prepare</span><span>03 · Apply</span></div>
    </section>
    <section className="account">
    <h2>{signup?'Create your account':'Welcome back'}</h2>
    <p>{signup?'Save your path and track each milestone.':'Sign in to your career workspace.'}</p>
    {loading?<p>Connecting…</p>:<form onSubmit={async e=>{
      e.preventDefault()
      const data=Object.fromEntries(new FormData(e.currentTarget))
      if(signup&&data.password!==data.confirm){setError('Passwords do not match.');return}
      delete data.confirm
      setBusy(true);setError('')
      try{
        const res=await client(API_BASE_URL+'/api/auth/'+(signup?'signup':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
        const body=await res.json()
        if(!res.ok){setError(typeof body.detail==='string'?body.detail:'Check the email and password.');return}
        await open(body)
      }catch{setError('Workspace unavailable. Please try again.')}finally{setBusy(false)}
    }} key={String(signup)}>
    {signup&&<label>Your name<input required autoComplete="name" name="name" maxLength={80}/></label>}
    <label>Email address<input required type="email" autoComplete="email" name="email" maxLength={254}/></label>
    <label>Password<input required type="password" name="password" minLength={12} maxLength={128} autoComplete={signup?'new-password':'current-password'}/></label>
    {signup&&<><small>Use at least 12 characters.</small><label>Confirm password<input type="password" required autoComplete="new-password" name="confirm"/></label></>}
    {error&&<p role="alert">{error}</p>}
    <button className="primary" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Sign in'}</button>
    <button type="button" disabled={busy} onClick={()=>{setError('');setSignup(!signup)}}>{signup?'Already registered? Sign in':'New here? Create an account'}</button>
    </form>}
    <small>{mode==='Temporary memory'?'Temporary preview · Accounts and work reset when the server restarts.':mode==='Google Sheets'?'Private workspace · Google Sheets':mode}</small>
    <small>AI actions share relevant career details with Gemini. Keep sensitive information out of prompts.</small>
    </section>
  </main>
}
