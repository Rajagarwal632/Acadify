import { User, Publication, RegisterData, StatsData, ReportFilters, AnalyticsData, ApiResponse } from '@/types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

class ApiService {
  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ApiResponse<T>> {
    try {
      const url = `${API_BASE_URL}${endpoint}`;
      const headers = new Headers();
      headers.append('Content-Type', 'application/json');
      
      // Add authorization header if token exists
      const token = localStorage.getItem('token');
      if (token) {
        headers.append('Authorization', `Bearer ${token}`);
      }

      const response = await fetch(url, {
        method: options.method || 'GET',
        headers: {
          ...Object.fromEntries(headers),
          ...(options.headers || {})
        },
        credentials: 'include',
        mode: 'cors',
        ...options,
      });

      // Handle non-JSON responses
      const contentType = response.headers.get('content-type');
      let data;
      
      if (contentType && contentType.includes('application/json')) {
        data = await response.json();
      } else {
        const text = await response.text();
        throw new Error(text || 'Invalid response from server');
      }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'API request failed');
      }

      return data;
    } catch (error) {
      console.error('API Error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  // Authentication
  async login(email: string, password: string): Promise<ApiResponse<{ user: User; token: string }>> {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();
      
      if (!response.ok) {
        return {
          success: false,
          error: data.message || 'Login failed',
        };
      }

      // The response should have a data object with user and token
      if (data.success && data.data) {
        const { user, token } = data.data;
        
        if (token) {
          localStorage.setItem('token', token);
        }

        return {
          success: true,
          data: { user, token }
        };
      }

      return {
        success: false,
        error: 'Invalid response format from server',
      };
    } catch (error) {
      console.error('Login error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Network error',
      };
    }
  }

  async register(userData: RegisterData): Promise<ApiResponse<{ user: User; token: string }>> {
    try {
      console.log('Sending registration request:', {
        url: `${API_BASE_URL}/auth/register`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(userData, null, 2),
      });

      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify(userData),
      });

      console.log('Registration response status:', response.status);
      const responseText = await response.text();
      console.log('Registration response text:', responseText);
      
      if (!response.ok) {
        let errorMessage = 'Registration failed';
        try {
          const errorData = responseText ? JSON.parse(responseText) : {};
          errorMessage = errorData.message || errorMessage;
        } catch (e) {
          console.error('Error parsing error response:', e);
        }
        return {
          success: false,
          error: errorMessage,
        };
      }

      const data = responseText ? JSON.parse(responseText) : {};
      if (data.success && data.data) {
        const { user, token } = data.data;
        if (token) localStorage.setItem('token', token);
        return { 
          success: true, 
          data: { user, token } 
        };
      }
      
      return { 
        success: false, 
        error: data.message || 'Registration failed' 
      };
    } catch (error) {
      console.error('Registration error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Registration failed',
      };
    }
  }

  async logout(): Promise<ApiResponse<void>> {
    return this.request<void>('/auth/logout', {
      method: 'POST',
    });
  }

  async getCurrentUser(): Promise<ApiResponse<User>> {
    return this.request<User>('/auth/profile');
  }

  // Faculty Profile
  async updateProfile(profileData: Partial<User>): Promise<ApiResponse<User>> {
    return this.request<User>('/faculty/profile', {
      method: 'PUT',
      body: JSON.stringify(profileData),
    });
  }

  // Publications
  async submitPublication(publication: Omit<Publication, 'id' | 'submittedAt' | 'status' | 'facultyId' | 'facultyInitials'>): Promise<ApiResponse<Publication>> {
    return this.request<Publication>('/publications', {
      method: 'POST',
      body: JSON.stringify(publication),
    });
  }

  async getMyPublications(): Promise<ApiResponse<Publication[]>> {
    return this.request<Publication[]>('/publications/my');
  }

  async updatePublication(id: string, publication: Partial<Publication>): Promise<ApiResponse<Publication>> {
    return this.request<Publication>(`/publications/${id}`, {
      method: 'PUT',
      body: JSON.stringify(publication),
    });
  }

  // IQAC Functions
  async searchFaculty(initials: string): Promise<ApiResponse<User[]>> {
    return this.request<User[]>(`/iqac/search?initials=${encodeURIComponent(initials)}`);
  }

  async getFacultySubmissions(facultyId: string): Promise<ApiResponse<Publication[]>> {
    return this.request<Publication[]>(`/iqac/faculty/${facultyId}/publications`);
  }

  async reviewSubmission(id: string, action: 'approve' | 'reject', notes?: string): Promise<ApiResponse<Publication>> {
    return this.request<Publication>(`/iqac/submissions/${id}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, notes }),
    });
  }

  async addComment(id: string, comment: string): Promise<ApiResponse<Publication>> {
    return this.request<Publication>(`/iqac/submissions/${id}/comment`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    });
  }

  // Reports and Analytics
  async generateReport(filters: ReportFilters): Promise<ApiResponse<Publication[]>> {
    const queryParams = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) queryParams.append(key, value);
    });
    
    return this.request<Publication[]>(`/iqac/reports?${queryParams.toString()}`);
  }

  async exportReportCSV(filters: ReportFilters): Promise<ApiResponse<string>> {
    const queryParams = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value) queryParams.append(key, value);
    });
    
    return this.request<string>(`/iqac/reports/export?${queryParams.toString()}`);
  }

  async getAnalytics(): Promise<ApiResponse<AnalyticsData>> {
    return this.request<AnalyticsData>('/iqac/dashboard/stats');
  }

  // Landing Page Stats
  async getStats(): Promise<ApiResponse<StatsData>> {
    return this.request<StatsData>('/stats');
  }
}

export const apiService = new ApiService();