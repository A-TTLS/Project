import { supabase, isSupabaseConfigured } from './supabaseClient';

export interface UserProfile {
  name: string;
  username: string;
  email: string;
}

export interface UserMeasurements {
  gender: string;
  age: string;
  height: string;
  weight: string;
  target: string;
  units: "metric" | "imperial";
}

export type ActivityLevel = "seated" | "light" | "moderate" | "very";

/** 3–20 letters, numbers, dots or underscores, with an optional leading @ */
export const USERNAME_PATTERN = /^@?[A-Za-z0-9._]{3,20}$/;

export function validateUsername(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Please choose a username.";
  if (!USERNAME_PATTERN.test(value)) {
    return "Username must be 3–20 characters: letters, numbers, dots or underscores only.";
  }
  return null;
}

/** Realistic ranges for profile setup, in metric units */
export const MEASUREMENT_LIMITS = {
  age: { min: 13, max: 100 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 30, max: 300 },
};

export const authService = {
  /**
   * Google OAuth Sign-In via Supabase
   */
  async signInWithGoogle(): Promise<{ success: boolean; user?: { email: string; name: string }; error?: string }> {
    if (!isSupabaseConfigured) {
      return { success: false, error: "Google sign-in is not available right now. Please use email and password." };
    }
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
      // The browser is now redirecting to Google
      return { success: true };
    } catch (err: any) {
      console.warn('Supabase Google OAuth error:', err?.message);
      return { success: false, error: "Google sign-in failed. Please try again or use email and password." };
    }
  },

  /**
   * Email/Password Sign-In via Supabase Auth
   */
  async signInWithEmail(email: string, password: string): Promise<{ success: boolean; error?: string; user?: any }> {
    if (!email || !password) {
      return { success: false, error: "Please enter both email and password." };
    }

    if (isSupabaseConfigured) {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

        if (error) {
          return { success: false, error: error.message };
        }

        const fullName = data.user.user_metadata?.full_name || email.split('@')[0];
        const rawUsername = data.user.user_metadata?.username || `@${email.split('@')[0]}`;
        const username = rawUsername.startsWith('@') ? rawUsername : `@${rawUsername}`;

        return {
          success: true,
          user: {
            id: data.user.id,
            email: data.user.email,
            name: fullName,
            username: username,
          },
        };
      } catch (err: any) {
        return { success: false, error: err.message || "Failed to sign in." };
      }
    }

    return { success: false, error: "Sign-in is not available right now. Please try again later." };
  },

  /**
   * New User Registration via Supabase Auth
   */
  async register(profile: UserProfile, password: string): Promise<{ success: boolean; error?: string; user?: any; needsConfirmation?: boolean }> {
    if (!profile.name || !profile.username || !profile.email || !password) {
      return { success: false, error: "All registration fields are required." };
    }

    const trimmedUsername = profile.username.trim();
    const cleanUsername = trimmedUsername.startsWith('@') ? trimmedUsername : `@${trimmedUsername}`;
    const usernameError = validateUsername(cleanUsername);
    if (usernameError) return { success: false, error: usernameError };

    if (isSupabaseConfigured) {
      try {
        // Usernames are unique in profiles; check before creating the auth user
        const { data: taken } = await supabase
          .from('profiles')
          .select('id')
          .ilike('username', cleanUsername)
          .maybeSingle();
        if (taken) {
          return { success: false, error: `${cleanUsername} is already taken. Please choose another username.` };
        }

        const { data, error } = await supabase.auth.signUp({
          email: profile.email.trim().toLowerCase(),
          password,
          options: {
            data: {
              full_name: profile.name.trim(),
              username: cleanUsername,
            },
          },
        });

        if (error) {
          return { success: false, error: error.message };
        }

        // Supabase returns a user with no identities when the email is already registered
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          return { success: false, error: "An account with this email already exists. Please sign in instead." };
        }

        // Also ensure a profiles row is created or synced
        if (data.user && data.session) {
          const { error: profileError } = await supabase.from('profiles').upsert({
            id: data.user.id,
            email: profile.email.trim().toLowerCase(),
            full_name: profile.name.trim(),
            username: cleanUsername,
            daily_calorie_target: 1850,
            streak_days: 1,
            snap_points: 100,
          });
          if (profileError) {
            console.warn('Profile create error:', profileError.message);
            const duplicate = /duplicate|unique/i.test(profileError.message);
            return {
              success: false,
              error: duplicate
                ? `${cleanUsername} is already taken. Please choose another username.`
                : "Your account was created, but your profile could not be saved. Please sign in to try again.",
            };
          }
        }

        return {
          success: true,
          // Email confirmation is on: no session until the user clicks the link
          needsConfirmation: !data.session,
          user: {
            id: data.user?.id,
            email: profile.email.trim(),
            name: profile.name.trim(),
            username: cleanUsername,
          },
        };
      } catch (err: any) {
        return { success: false, error: err.message || "Registration failed." };
      }
    }

    return { success: false, error: "Registration is not available right now. Please try again later." };
  },

  /**
   * Save user measurement and activity goals to Supabase `profiles` table
   */
  async saveOnboarding(
    measurements: UserMeasurements,
    activity: ActivityLevel,
    targets?: { kcal: number; carbs: number; protein: number; fat: number }
  ): Promise<boolean> {
    const imperial = measurements.units === 'imperial';
    const kg = Math.round(((parseFloat(measurements.weight) || 0) / (imperial ? 2.20462 : 1)) * 10) / 10;
    const targetKg = Math.round(((parseFloat(measurements.target) || 0) / (imperial ? 2.20462 : 1)) * 10) / 10;
    const cm = Math.round(((parseFloat(measurements.height) || 0) / (imperial ? 0.393701 : 1)) * 10) / 10;
    const age = parseInt(measurements.age) || null;

    // Cache onboarding measurements to localStorage for immediate resilience across page reloads
    try {
      const cached = {
        gender: measurements.gender,
        age,
        height_cm: cm,
        current_weight_kg: kg,
        target_weight_kg: targetKg,
        activity_level: activity,
        daily_calorie_target: targets?.kcal || 1850,
        target_protein_g: targets?.protein || 90,
        target_carbs_g: targets?.carbs || 180,
        target_fat_g: targets?.fat || 50,
      };
      localStorage.setItem('caloriesnap_onboarding_data', JSON.stringify(cached));
    } catch {}

    if (isSupabaseConfigured) {
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { error } = await supabase.from('profiles').upsert({
            id: user.id,
            email: user.email,
            full_name: user.user_metadata?.full_name,
            gender: measurements.gender,
            age,
            height_cm: cm,
            current_weight_kg: kg,
            target_weight_kg: targetKg,
            activity_level: activity,
            daily_calorie_target: targets?.kcal || 1850,
            target_protein_g: targets?.protein || 90,
            target_carbs_g: targets?.carbs || 180,
            target_fat_g: targets?.fat || 50,
            updated_at: new Date().toISOString(),
          });
          if (error) {
            console.warn('Supabase onboarding save error:', error.message);
            return false;
          }
        }
      } catch (err) {
        console.warn('Supabase onboarding save error:', err);
        return false;
      }
    }

    return true;
  },

  /**
   * Sign out current user
   */
  async signOut(): Promise<void> {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
  },
};
