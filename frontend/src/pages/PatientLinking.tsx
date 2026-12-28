import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/context/AuthContext'
import api from '@/services/api'
import { toast } from 'sonner'

type Hospital = { id: string; name: string; is_verified: boolean }
type LinkRecord = { id: string; used_at?: string; expires_at: string; hospitals?: { name: string } }
const errorText = (e: unknown) => (e as {response?: {data?: {message?: string}}})?.response?.data?.message ?? 'Request failed. Please try again.'
const input = 'w-full border border-slate-300 rounded-lg px-3 py-2'
const button = 'bg-teal-700 text-white rounded-lg px-4 py-2 disabled:opacity-50'

export default function PatientLinking() {
  const {profile} = useAuth()
  const qc = useQueryClient()
  const patient = profile?.role === 'patient'
  const doctor = profile?.role === 'doctor'
  const [code,setCode] = useState('')
  const [expiry,setExpiry] = useState('')
  const [name,setName] = useState('')
  const [reg,setReg] = useState('')
  const [doctorId,setDoctorId] = useState('')
  const [license,setLicense] = useState('')
  const [busy,setBusy] = useState(false)
  const membership = useQuery({
    queryKey: ['provider-membership',profile?.id],
    queryFn: async (): Promise<Hospital> => {
      const {data} = await api.get(doctor ? '/doctors/me' : '/hospitals/my-hospital')
      return doctor ? data.data.hospitals : data.data.hospital
    },
    enabled: !patient && !!profile,
    retry: false,
  })
  const history = useQuery({
    queryKey:['patient-link-history',profile?.id],
    queryFn: async (): Promise<LinkRecord[]> => (await api.get('/patient-links/history')).data.data.links,
    enabled: patient,
  })
  async function run(fn:()=>Promise<void>) {
    setBusy(true)
    try { await fn() } catch(e) {toast.error(errorText(e))} finally {setBusy(false)}
  }
  return <div className="max-w-2xl space-y-5">
    <h1 className="text-2xl font-bold text-slate-900">Patient linking</h1>
    <p className="text-slate-600">{patient ? 'Generate a temporary code to give a hospital permission to identify you and upload reports.' : 'Link a patient using the code they provide. A link is not permission to read reports from other hospitals.'}</p>
    {patient ? <>
      <section className="bg-white border rounded-xl p-5 space-y-3">
        <button disabled={busy} className={button} onClick={()=>run(async()=>{
          const {data}=await api.post('/patient-links/generate')
          setCode(data.data.code);setExpiry(data.data.expiresAt); await history.refetch()
        })}>Generate one-time code</button>
        {code && <div><p className="text-3xl font-mono tracking-widest text-teal-800">{code}</p><p className="text-sm text-slate-500">Expires {new Date(expiry).toLocaleString()}. Share only with your intended hospital.</p></div>}
      </section>
      <section className="bg-white border rounded-xl p-5 space-y-2"><h2 className="font-semibold">Link history</h2>
        {history.isError ? <p>Unable to load link history.</p> : (history.data??[]).filter(x=>x.hospitals).map(x=><p key={x.id}>{x.hospitals?.name} · {x.used_at ? new Date(x.used_at).toLocaleString() : ''}</p>)}
      </section>
    </> : membership.isLoading ? <p>Loading provider membership…</p> : !membership.data ? doctor ?
      <p>Ask your hospital administrator to register your doctor account using your user ID: <code>{profile?.id}</code>. A platform administrator must verify it before access.</p> :
      <form className="bg-white border rounded-xl p-5 space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{
        await api.post('/hospitals',{name,registrationNumber:reg});await membership.refetch();toast.success('Hospital registered')
      })}}><h2 className="font-semibold">Register your hospital</h2>
        <label>Hospital name<input className={input} required value={name} onChange={e=>setName(e.target.value)} /></label>
        <label>Registration number<input className={input} required value={reg} onChange={e=>setReg(e.target.value)} /></label>
        <button disabled={busy} className={button}>Register</button>
      </form> : <>
      <section className="bg-white border rounded-xl p-5 space-y-3"><h2 className="font-semibold">{membership.data.name}</h2><p className="text-sm">Institution: {membership.data.is_verified ? 'verified' : 'verification pending'}</p>
        <form className="space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{
          await api.post('/patient-links/resolve',{code:code.trim().toUpperCase(),hospitalId:membership.data.id})
          toast.success('Patient linked');setCode('');await qc.invalidateQueries()
        })}}><label>Patient linking code<input className={input} required minLength={8} maxLength={8} value={code} onChange={e=>setCode(e.target.value.toUpperCase())}/></label><button className={button} disabled={busy}>Link patient</button></form>
      </section>
      {!doctor && <form className="bg-white border rounded-xl p-5 space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{
        await api.post('/doctors',{userId:doctorId,hospitalId:membership.data.id,licenseNumber:license});setDoctorId('');setLicense('');toast.success('Doctor registered; verification pending')
      })}}><h2 className="font-semibold">Register a doctor</h2><label>Doctor user ID<input className={input} required value={doctorId} onChange={e=>setDoctorId(e.target.value)} /></label><label>License number<input className={input} required value={license} onChange={e=>setLicense(e.target.value)} /></label><button className={button} disabled={busy}>Register doctor</button></form>}
    </>}
  </div>
}
