export interface User {
  id: string;
  name: string;
  email: string;
  role: 'faculty' | 'iqac';
  department?: string;
  isHod?: boolean;
  facultyInitials?: string;
  token?: string; // JWT token for authentication
}

export interface Publication {
  id: string;
  type: 'journal' | 'conference' | 'book';
  authors: string;
  title: string;
  journalNumber?: string;
  conferenceName?: string;
  volume?: string;
  doiUrl?: string;
  status: 'draft' | 'auto-rejected' | 'auto-approved' | 'iqac-approved' | 'iqac-rejected';
  submittedAt: string;
  matchScore?: number;
  rejectionNotes?: string;
  facultyId: string;
  facultyInitials: string;
}

export interface AuthResponse {
  success: boolean;
  data?: {
    user: User;
    token: string;
  };
  message?: string;
  error?: string;
}

export interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<AuthResponse>;
  register: (userData: RegisterData) => Promise<AuthResponse>;
  logout: () => void;
  loading: boolean;
}

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: 'faculty' | 'iqac';
  initials: string;
  isHod: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface StatsData {
  publicationsApproved: number;
  departmentsCovered: number;
  facultyOnboarded: number;
}

export interface ReportFilters {
  department?: string;
  facultyInitials?: string;
  fullName?: string;
  publicationType?: string;
}

export interface AnalyticsData {
  departmentCoverage: Array<{ department: string; count: number }>;
  approvalStats: Array<{ status: string; count: number }>;
  hodContributions: Array<{ name: string; publications: number }>;
}