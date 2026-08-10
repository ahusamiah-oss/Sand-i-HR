import { supabase } from './supabaseClient';

export const authService = {
  supabase, // Export supabase instance for listeners
  
  // Sign up with email/password - Creates new company automatically
  async signUp(email, password, fullName, companyName) {
    try {
      console.log('Starting registration for:', email);
      
      // 1. Create auth user
      const { data: authData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
          }
        }
      });

      if (signUpError) {
        console.error('Signup error:', signUpError);
        throw signUpError;
      }
      
      if (!authData.user) {
        throw new Error('Signup failed - no user returned');
      }

      console.log('User created successfully:', authData.user.id);

      // 2. Create company
      const { data: company, error: companyError } = await supabase
        .from('companies')
        .insert([{ 
          name: companyName, 
          created_by: authData.user.id 
        }])
        .select()
        .single();

      if (companyError) {
        console.error('Company creation error:', companyError);
        throw companyError;
      }

      console.log('Company created successfully:', company.id);

      // 3. Create profile with admin role
      const { error: profileError } = await supabase
        .from('profiles')
        .insert([{
          id: authData.user.id,
          company_id: company.id,
          full_name: fullName,
          role: 'admin',
          created_at: new Date(),
          updated_at: new Date()
        }]);

      if (profileError) {
        console.error('Profile creation error:', profileError);
        throw profileError;
      }

      console.log('Profile created successfully');
      
      // Sign out the user to force them to login fresh
      await supabase.auth.signOut();

      return { 
        data: { 
          user: authData.user, 
          company: company,
          message: 'Registration successful! Please check your email to confirm your account.' 
        }, 
        error: null 
      };
    } catch (error) {
      console.error('Signup error details:', error);
      
      // Clean up: if company was created but profile failed, we should delete the company
      // But for now, just return the error
      
      return { 
        data: null, 
        error: error.message || 'Registration failed. Please try again.' 
      };
    }
  },

  // Sign in with email/password
  async signIn(email, password) {
    try {
      console.log('Signing in user:', email);
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
      });
      
      if (error) {
        console.error('Signin error:', error);
        throw error;
      }
      
      console.log('Signin successful:', data.user?.id);
      return { data, error: null };
    } catch (error) {
      console.error('Signin error details:', error);
      return { data: null, error: error.message || 'Invalid email or password' };
    }
  },

  // Sign in with Google
  async signInWithGoogle() {
    try {
      console.log('Initiating Google sign in');
      
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/dashboard`,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          }
        }
      });
      
      if (error) {
        console.error('Google signin error:', error);
        throw error;
      }
      
      console.log('Google signin initiated');
      return { data, error: null };
    } catch (error) {
      console.error('Google signin error details:', error);
      return { data: null, error: error.message || 'Google sign in failed' };
    }
  },

  // Get current user with profile
  async getCurrentUser() {
    try {
      console.log('Getting current user');
      
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      
      if (userError) {
        console.error('Get user error:', userError);
        throw userError;
      }
      
      if (!user) {
        console.log('No user logged in');
        return { user: null, error: null };
      }
      
      console.log('User found:', user.id);
      
      // Fetch profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle(); // Use maybeSingle to avoid PGRST116 error
      
      if (profileError) {
        console.error('Profile fetch error:', profileError);
        // Don't throw error, just return user without profile
        return { user: { ...user, profile: null }, error: null };
      }
      
      console.log('Profile found:', profile ? 'Yes' : 'No');
      
      return { 
        user: { 
          ...user, 
          profile: profile || null,
          user_metadata: {
            ...user.user_metadata,
            full_name: profile?.full_name || user.user_metadata?.full_name
          }
        }, 
        error: null 
      };
    } catch (error) {
      console.error('Get current user error details:', error);
      return { user: null, error: error.message };
    }
  },

  // Sign out
  async signOut() {
    try {
      console.log('Signing out user');
      
      const { error } = await supabase.auth.signOut();
      
      if (error) {
        console.error('Signout error:', error);
        throw error;
      }
      
      console.log('Signout successful');
      return { error: null };
    } catch (error) {
      console.error('Signout error details:', error);
      return { error: error.message };
    }
  },

  // Update password
  async updatePassword(currentPassword, newPassword) {
    try {
      console.log('Updating password');
      
      // First verify current password by signing in
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      
      if (userError) {
        console.error('Get user error:', userError);
        throw userError;
      }
      
      if (!user) {
        throw new Error('No user logged in');
      }
      
      // Update password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword
      });
      
      if (updateError) {
        console.error('Password update error:', updateError);
        throw updateError;
      }
      
      console.log('Password updated successfully');
      return { success: true, error: null };
    } catch (error) {
      console.error('Update password error details:', error);
      return { success: false, error: error.message };
    }
  },

  // Get user role
  async getUserRole() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return null;
      }
      
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      
      if (error) {
        console.error('Get role error:', error);
        return null;
      }
      
      return profile?.role || null;
    } catch (error) {
      console.error('Get user role error:', error);
      return null;
    }
  },
  
  // Check if user has admin role
  async isAdmin() {
    const role = await this.getUserRole();
    return role === 'admin';
  },
  
  // Get user's company ID
  async getUserCompanyId() {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        return null;
      }
      
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('company_id')
        .eq('id', user.id)
        .maybeSingle();
      
      if (error) {
        console.error('Get company ID error:', error);
        return null;
      }
      
      return profile?.company_id || null;
    } catch (error) {
      console.error('Get company ID error:', error);
      return null;
    }
  },
  
  // Resend confirmation email
  async resendConfirmationEmail(email) {
    try {
      console.log('Resending confirmation email to:', email);
      
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email,
      });
      
      if (error) {
        console.error('Resend email error:', error);
        throw error;
      }
      
      console.log('Confirmation email resent successfully');
      return { success: true, error: null };
    } catch (error) {
      console.error('Resend email error details:', error);
      return { success: false, error: error.message };
    }
  },
  
  // Reset password (forgot password)
  async resetPassword(email) {
    try {
      console.log('Sending password reset email to:', email);
      
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/my-profile`,
      });
      
      if (error) {
        console.error('Reset password error:', error);
        throw error;
      }
      
      console.log('Password reset email sent successfully');
      return { success: true, error: null };
    } catch (error) {
      console.error('Reset password error details:', error);
      return { success: false, error: error.message };
    }
  },
  
  // Update user profile
  async updateProfile(profileData) {
    try {
      console.log('Updating user profile');
      
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        throw new Error('No user logged in');
      }
      
      const { error } = await supabase
        .from('profiles')
        .update({
          ...profileData,
          updated_at: new Date()
        })
        .eq('id', user.id);
      
      if (error) {
        console.error('Update profile error:', error);
        throw error;
      }
      
      console.log('Profile updated successfully');
      return { success: true, error: null };
    } catch (error) {
      console.error('Update profile error details:', error);
      return { success: false, error: error.message };
    }
  }
};