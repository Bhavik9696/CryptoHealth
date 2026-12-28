import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import api from '@/services/api'
import { toast } from 'sonner'
type Hospital={id:string;name:string;registration_number:string;is_verified:boolean}
type Doctor={id:string;license_number:string;is_verified:boolean;profiles?:{full_name:string}}
export default function ProviderReview(){
  const [hospital,setHospital]=useState('')
  const hospitals=useQuery({queryKey:['review-hospitals'],queryFn:async():Promise<Hospital[]> =>(await api.get('/hospitals?limit=100')).data.data.hospitals})
  const doctors=useQuery({queryKey:['review-doctors',hospital],enabled:!!hospital,queryFn:async():Promise<Doctor[]> =>(await api.get('/doctors/hospital/'+hospital+'?limit=100')).data.data.doctors})
  async function verify(path:string){try{await api.patch(path);await hospitals.refetch();if(hospital)await doctors.refetch();toast.success('Verification recorded')}catch{toast.error('Verification failed')}}
  return <section className="space-y-4 max-w-3xl"><h1 className="text-xl font-bold">Provider review</h1><p>Verify registration and license documents independently before approving. This action records administrative approval, not automated legal verification.</p>
    {hospitals.isError&&<p>Unable to load hospitals.</p>}
    {(hospitals.data??[]).map(h=><div key={h.id} className="bg-white border rounded-lg p-4"><p className="font-semibold">{h.name}</p><p>{h.registration_number} · {h.is_verified?'Verified':'Pending'}</p><div className="flex gap-4 mt-2"><button className="underline" onClick={()=>setHospital(h.id)}>Review doctors</button>{!h.is_verified&&<button className="text-teal-700 underline" onClick={()=>{if(window.confirm('Confirm independent institutional verification?'))void verify('/hospitals/'+h.id+'/verify')}}>Approve hospital</button>}</div></div>)}
    {hospital&&<div className="space-y-2"><h2 className="font-semibold">Doctors</h2>{doctors.isError&&<p>Unable to load doctors.</p>}{(doctors.data??[]).map(d=><div key={d.id} className="bg-white border rounded-lg p-4"><p>{d.profiles?.full_name} · {d.license_number}</p>{d.is_verified?'Verified':<button className="text-teal-700 underline" onClick={()=>{if(window.confirm('Confirm independent license verification?'))void verify('/doctors/'+d.id+'/verify')}}>Approve doctor</button>}</div>)}</div>}
  </section>
}
