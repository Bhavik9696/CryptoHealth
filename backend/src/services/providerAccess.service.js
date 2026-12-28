const { supabaseAdmin } = require('../config/supabase');
const { ForbiddenError } = require('../utils/errors');
async function requireProvider(user, hospitalId) {
  const table = user.role === 'doctor' ? 'doctors' : user.role === 'hospital_admin' ? 'hospital_staff' : null;
  if (!table) throw new ForbiddenError('An active provider account is required');
  let query = supabaseAdmin.from(table).select('id, hospital_id').eq('user_id', user.id).eq('is_active', true);
  if (hospitalId) query = query.eq('hospital_id', hospitalId);
  if (user.role === 'doctor') query = query.eq('is_verified', true);
  const {data, error} = await query.maybeSingle();
  if (error || !data) throw new ForbiddenError('Verified active provider membership is required');
  const { data: hospital } = await supabaseAdmin.from('hospitals').select('is_verified').eq('id', data.hospital_id).maybeSingle();
  if (!hospital?.is_verified) throw new ForbiddenError('Hospital verification is pending');
  return data;
}
module.exports = { requireProvider };
