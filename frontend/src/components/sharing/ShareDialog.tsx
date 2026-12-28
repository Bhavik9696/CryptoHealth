import { X } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { SHARE_DURATIONS } from '@/types/sharing'
import type { CreateSharePayload } from '@/types/sharing'
import type { MedicalReport } from '@/types/report'

const schema = z.object({
  duration_minutes: z.number().min(1),
  can_view: z.boolean(),
  can_download: z.boolean(),
  one_time: z.boolean(),
  recipient_id: z.string().optional().refine(v=>!v||/^[0-9a-f-]{36}$/i.test(v),'Enter the doctor user ID'),
})

type FormValues = z.infer<typeof schema>

interface ShareDialogProps {
  open: boolean
  report: MedicalReport | null
  onClose: () => void
  onShare: (payload: CreateSharePayload) => Promise<void> | void
  loading?: boolean
}

export function ShareDialog({ open, report, onClose, onShare, loading }: ShareDialogProps) {
  const { register, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { duration_minutes: 30, can_view: true, can_download: false, one_time: true, recipient_id: '' },
  })

  if (!open || !report) return null

  async function onSubmit(values: FormValues) {
    await onShare({
      report_id: report!.id,
      duration_minutes: values.duration_minutes,
      can_view: values.can_view,
      can_download: values.can_download,
      max_uses: values.one_time ? 1 : undefined,
      recipient_id: values.recipient_id || undefined,
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <div
        className="relative bg-white border border-slate-200 rounded-xl p-6 w-full max-w-md shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
      >
        <button onClick={onClose} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 transition-colors" aria-label="Close">
          <X className="w-5 h-5" />
        </button>

        <h2 id="share-title" className="text-slate-900 font-semibold text-lg mb-1">Create Temporary Access</h2>
        <p className="text-slate-500 text-sm mb-6">
          Share <span className="text-slate-900 font-medium">{report.report_type}</span> with time-limited access
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label htmlFor="duration_minutes" className="block text-sm font-medium text-slate-700 mb-2">
              Access Duration
            </label>
            <select
              id="duration_minutes"
              {...register('duration_minutes', { valueAsNumber: true })}
              className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 shadow-sm transition-colors"
            >
              {SHARE_DURATIONS.map((d) => (
                <option key={d.value} value={d.value}>{d.label}</option>
              ))}
            </select>
            {errors.duration_minutes && <p className="text-red-500 font-medium text-xs mt-1.5">{errors.duration_minutes.message}</p>}
          </div>

          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Permissions</p>
            <div className="space-y-2">
              <label className="flex items-center gap-3 cursor-pointer group">
                <input type="checkbox" {...register('can_view')} className="w-4 h-4 accent-teal-600 rounded border-slate-300 text-teal-600 focus:ring-teal-500 transition-all cursor-pointer" />
                <span className="text-sm text-slate-600 group-hover:text-slate-900 transition-colors">View report</span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer group">
                <input type="checkbox" {...register('can_download')} className="w-4 h-4 accent-teal-600 rounded border-slate-300 text-teal-600 focus:ring-teal-500 transition-all cursor-pointer" />
                <span className="text-sm text-slate-600 group-hover:text-slate-900 transition-colors">Download report</span>
              </label>
            </div>
          </div>

          <label className="block text-sm">Doctor user ID (optional)<input className="block w-full border rounded p-2" {...register('recipient_id')} />{errors.recipient_id && <span className="text-red-600">{errors.recipient_id.message}</span>}</label>
          <label className="flex gap-2 text-sm"><input type="checkbox" {...register('one_time')} /> One-time file access</label>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg text-sm font-medium transition-colors shadow-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm"
            >
              {loading && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
              Create Share
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
