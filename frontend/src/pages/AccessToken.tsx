import {useState} from 'react'
import {useNavigate} from 'react-router-dom'
export default function AccessToken() {
  const [token,setToken]=useState('')
  const navigate=useNavigate()
  function open() {
    const value=token.trim().match(/[a-f0-9]{96}$/i)?.[0]
    if(value) navigate('/shared#'+value)
  }
  return <section className="max-w-xl space-y-4 rounded-xl bg-white p-6 border">
    <h1 className="text-xl font-bold">Access a shared report</h1>
    <p className="text-sm text-slate-600">Paste the patient’s temporary link or token. Access requires your verified doctor account.</p>
    <form onSubmit={e=>{e.preventDefault();open()}} className="space-y-3">
      <label htmlFor="token">Temporary link or token</label>
      <input id="token" className="w-full border rounded-lg p-2" value={token} onChange={e=>setToken(e.target.value)} autoComplete="off" required />
      <button disabled={!/[a-f0-9]{96}$/i.test(token.trim())} className="rounded-lg bg-teal-700 text-white px-4 py-2 disabled:opacity-50">Validate access</button>
    </form>
  </section>
}
