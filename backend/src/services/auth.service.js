/**
 * Auth Service — handles all authentication and profile operations
 * via Supabase Auth and the profiles table.
 */
const { createAuthClient, supabaseAdmin } = require('../config/supabase');
const { ROLES } = require('../utils/constants');
const {
  BadRequestError,
  UnauthorizedError,
  ConflictError,
  NotFoundError,
} = require('../utils/errors');

/**
 * Register a new user with Supabase Auth and create a profile.
 */
async function register({ email, password, fullName, phone, role }) {
  // Validate role
  const validRoles = [ROLES.PATIENT, ROLES.HOSPITAL_ADMIN, ROLES.DOCTOR];
  if (!validRoles.includes(role)) {
    throw new BadRequestError(`Invalid role: ${role}. Must be one of: ${validRoles.join(', ')}`);
  }

  // Create user in Supabase Auth
  const { data: authData, error: authError } = await createAuthClient().auth.signUp({
    email,
    password,
  });

  if (authError) {
    if (authError.message.includes('already registered')) {
      throw new ConflictError('A user with this email already exists');
    }
    throw new BadRequestError(authError.message);
  }

  if (!authData.user || (Array.isArray(authData.user.identities) && authData.user.identities.length === 0)) {
    throw new BadRequestError('Registration failed');
  }

  // Create profile using admin client (bypasses RLS)
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: authData.user.id,
      role,
      full_name: fullName,
      phone: phone || null,
    })
    .select()
    .single();

  if (profileError) {
    console.error('Profile creation error:', profileError);
    // Never delete an auth account on a profile conflict; signup can return
    // an obfuscated existing user when email confirmations are enabled.
    throw new BadRequestError('Failed to create user profile');
  }

  return {
    user: {
      id: authData.user.id,
      email: authData.user.email,
      ...profile,
    },
    session: authData.session,
  };
}

/**
 * Login a user with email and password.
 */
async function login({ email, password }) {
  const { data, error } = await createAuthClient().auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    throw new UnauthorizedError('Invalid email or password');
  }

  // Fetch profile
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();

  if (profileError || !profile) {
    throw new NotFoundError('User profile not found');
  }

  return {
    user: {
      id: data.user.id,
      email: data.user.email,
      ...profile,
    },
    session: data.session,
  };
}

/**
 * Logout — invalidate the current session.
 */
async function logout(token) {
  // Set the session for this specific token before signing out
  const { error } = await supabaseAdmin.auth.admin.signOut(token, 'local');

  if (error) {
    console.warn('Logout warning:', error.message);
  }

  return { message: 'Logged out successfully' };
}

/**
 * Get the current user's profile.
 */
async function getProfile(userId) {
  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !profile) {
    throw new NotFoundError('Profile not found');
  }

  return profile;
}

/**
 * Update the current user's profile.
 */
async function updateProfile(userId, updates) {
  const allowedFields = ['full_name', 'phone', 'avatar_url'];
  const sanitized = {};

  for (const key of allowedFields) {
    if (updates[key] !== undefined) {
      sanitized[key] = updates[key];
    }
  }

  if (Object.keys(sanitized).length === 0) {
    throw new BadRequestError('No valid fields to update');
  }

  sanitized.updated_at = new Date().toISOString();

  const { data: profile, error } = await supabaseAdmin
    .from('profiles')
    .update(sanitized)
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    throw new BadRequestError('Failed to update profile');
  }

  return profile;
}

/**
 * Send a password-recovery email. The response is intentionally generic so
 * callers cannot use this endpoint to discover registered accounts.
 */
async function sendPasswordResetEmail(email) {
  if (require('../config/env').env.STAGING_API_ONLY) throw new BadRequestError('Password recovery is unavailable until the staging frontend is connected.');
  const { error } = await createAuthClient().auth.resetPasswordForEmail(email, {
    redirectTo: require('../config/env').env.PASSWORD_RESET_REDIRECT_URL,
  });
  if (error) {
    // Don't expose whether an account exists; let the generic UI response stand.
    console.warn('Password reset request could not be completed:', error.message);
  }
  return { message: 'If that email is registered, a password reset link has been sent.' };
}

/**
 * Update only the authenticated user's password. The route must authenticate
 * the Supabase access token before calling this admin operation.
 */
async function updatePassword(userId, password) {
  const { data, error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
  if (error || !data?.user) {
    throw new BadRequestError('Unable to update password. Restart the reset flow and try again.');
  }
  return { message: 'Password updated successfully' };
}

module.exports = {
  register,
  login,
  logout,
  getProfile,
  updateProfile,
  sendPasswordResetEmail,
  updatePassword,
};
