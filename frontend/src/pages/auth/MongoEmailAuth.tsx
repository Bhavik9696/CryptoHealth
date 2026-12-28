import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { authService } from '@/services/auth.service'

type Role = 'patient' | 'doctor' | 'hospital_admin'
const field = 'w-full rounded-lg border border-slate-600 bg-slate-900 p-3 text-white focus:ring-2 focus:ring-sky-500'
const button = 'w-full bg-sky-600 hover:bg-sky-500 rounded-lg p-3 font-semibold text-white disabled:opacity-50'
function errorText(e: unknown) { return (e as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Unable to finish email-code authentication. Try again.' }

export default function MongoEmailAuth({ mode }: { mode: 'login' | 'register' }) {
  const navigate = useNavigate(), location = useLocation()
  const [email, setEmail] = useState(''), [name, setName] = useState(''), [role, setRole] = useState<Role>('patient'), [terms, setTerms] = useState(false)
  const [challengeId, setChallengeId] = useState(''), [code, setCode] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { setChallengeId(''); setCode(''); setError('') }, [mode])
  async function requestCode(event?: FormEvent) {
    event?.preventDefault(); setBusy(true); setError(''); setCode('')
    try {
      const challenge = await authService.requestEmailCode(email, mode, mode === 'register' ? { fullName: name, role, acceptTerms: terms } : undefined)
      setChallengeId(challenge.challenge_id)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  async function verifyCode(event: FormEvent) {
    event.preventDefault(); if (!challengeId) return; setBusy(true); setError('')
    try {
      await authService.verifyEmailCode(challengeId, code)
      const from = (location.state as {from?:{pathname:string;hash?:string}}|null)?.from
      const destination = from?.pathname?.startsWith('/') && !from.pathname.startsWith('//') ? from.pathname + (from.hash || '') : '/dashboard'
      navigate(destination, {replace:true})
    } catch (e) { setCode(''); setError(errorText(e)) } finally { setBusy(false) }
  }
  return <main className="min-h-screen p-5 flex items-center justify-center bg-slate-900 text-slate-200">
    <section className="max-w-md w-full rounded-2xl p-7 bg-slate-800 border border-slate-700 shadow-xl space-y-5">
      <header className="text-center"><ShieldCheck className="w-12 h-12 text-sky-400 mx-auto mb-3"/><h1 className="text-white text-2xl font-bold">CryptoHealth Web</h1><p className="text-sm text-slate-400">MongoDB staging · email-code authentication</p></header>
      <p className="text-amber-100 text-sm bg-amber-900/50 rounded-lg p-3">Independent website account. Mobile records are not migrated. Use synthetic data only.</p>
      {error&&<p role="alert" className="bg-red-900/50 p-3 rounded-lg text-red-200 text-sm">{error}</p>}
      {challengeId?<form className="space-y-3" onSubmit={verifyCode}>
        <h2 className="font-semibold text-white">Check your email</h2><p className="text-sm text-slate-400">The six-digit code for {email} expires in 10 minutes. Never share it with others.</p>
        <label htmlFor="mongo-otp">Verification code</label><input className={field} id="mongo-otp" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/>
        <button className={button} disabled={busy||code.length!==6}>{busy?'Verifying…':'Verify and sign in'}</button>
        <div className="flex justify-between text-sky-300 text-sm"><button type="button" disabled={busy} onClick={()=>{setChallengeId('');setCode('');setError('')}}>Change email</button><button type="button" disabled={busy} onClick={()=>void requestCode()}>Request another code</button></div><p className="text-xs text-slate-400">Wait at least one minute before requesting another code.</p>
      </form>:<form className="space-y-4" onSubmit={requestCode}>
        <h2 className="font-semibold text-lg text-white">{mode==='register'?'Create your website account':'Sign in to the website'}</h2>
        <label className="block" htmlFor="mongo-email">Email address</label><input className={field} id="mongo-email" type="email" autoComplete="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} required/>
        {mode==='register'&&<><label htmlFor="mongo-name" className="block">Synthetic display name</label><input className={field} id="mongo-name" value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={100} required/><label className="block" htmlFor="mongo-role">Account type</label><select id="mongo-role" className={field} value={role} onChange={e=>setRole(e.target.value as Role)}><option value="patient">Patient</option><option value="doctor">Doctor (approval required)</option><option value="hospital_admin">Hospital (approval required)</option></select><label className="text-sm flex gap-2"><input type="checkbox" required checked={terms} onChange={e=>setTerms(e.target.checked)}/>I will use synthetic records only.</label></>}
        <button className={button} disabled={busy}>{busy?'Requesting…':'Send email code'}</button>
      </form>}
      <p className="text-center text-sm"><Link className="text-sky-300" to={mode==='login'?'/register':'/login'}>{mode==='login'?'Create an account':'Already registered? Sign in'}</Link></p>
    </section>
  </main>
}
