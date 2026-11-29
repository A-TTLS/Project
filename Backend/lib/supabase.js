const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_KEY || '';

const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

/**
 * Resolves the authenticated user ID from a Supabase Bearer token,
 * falling back to an explicit userId in dev/testing if provided.
 */
async function resolveUserId(req, explicitUserId) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;

  if (token && supabase) {
    const { data, error } = await supabase.auth.getUser(token);
    if (!error && data?.user?.id) {
      return { userId: data.user.id, error: null };
    }
    return { userId: null, error: 'Invalid or expired authorization token' };
  }

  if (explicitUserId) {
    return { userId: String(explicitUserId), error: null };
  }

  return {
    userId: null,
    error: 'Authentication required (Bearer token or userId)',
  };
}

module.exports = {
  supabase,
  isSupabaseConfigured,
  resolveUserId,
};
