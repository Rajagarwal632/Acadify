import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, AuthContextType, RegisterData, AuthResponse } from '@/types';
import { apiService } from '@/lib/api';
import { toast } from 'sonner';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuthStatus();
  }, []);

  const checkAuthStatus = async () => {
    try {
      const response = await apiService.getCurrentUser();
      if (response.success && response.data) {
        setUser(response.data);
      }
    } catch (error) {
      console.error('Auth check failed:', error);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string): Promise<AuthResponse> => {
    try {
      setLoading(true);
      const response = await apiService.login(email, password);
      
      if (response.success && response.data) {
        // The response data contains both user and token
        const { user, token } = response.data;
        
        if (token) {
          localStorage.setItem('token', token);
        }
        
        if (user && 'role' in user) {
          setUser(user);
          toast.success('Login successful!');
          return { 
            success: true, 
            data: { user, token } 
          };
        }
      }
      
      const errorMsg = response.error || 'Invalid email or password';
      toast.error(errorMsg);
      return { 
        success: false, 
        error: errorMsg 
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed';
      toast.error(message);
      return { success: false, error: message };
    } finally {
      setLoading(false);
    }
  };

  const register = async (userData: RegisterData): Promise<AuthResponse> => {
    try {
      setLoading(true);
      // Ensure we're only sending the required fields to the API

      const response = await apiService.register(userData);
      
      if (response.success && response.data) {
        // The response data contains both user and token
        const { user, token } = response.data;
        
        if (token) {
          localStorage.setItem('token', token);
        }
        
        if (user) {
          setUser(user);
          toast.success('Registration successful!');
          return { 
            success: true, 
            data: { user, token } 
          };
        }
      }
      
      const errorMsg = response.error || 'Registration failed';
      toast.error(errorMsg);
      return { 
        success: false, 
        error: errorMsg 
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed';
      toast.error(message);
      return { success: false, error: message };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await apiService.logout();
      setUser(null);
      toast.success('Logged out successfully');
    } catch (error) {
      console.error('Logout error:', error);
      // Still clear user state even if API call fails
      setUser(null);
    }
  };

  const value: AuthContextType = {
    user,
    login,
    register,
    logout,
    loading,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};