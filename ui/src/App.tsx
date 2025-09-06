import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from '@/components/ThemeProvider';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import Navbar from '@/components/Navbar';
import ProtectedRoute from '@/components/ProtectedRoute';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Register from './pages/Register';
import FacultyDashboard from './pages/FacultyDashboard';
import IQACDashboard from './pages/IQACDashboard';
import NotFound from './pages/NotFound';

const queryClient = new QueryClient();

// Component to handle role-based redirects
const RoleBasedRedirect = () => {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role === 'faculty') {
    return <Navigate to="/faculty-dashboard" replace />;
  }

  if (user.role === 'iqac') {
    return <Navigate to="/iqac-dashboard" replace />;
  }

  return <Navigate to="/" replace />;
};

const AppContent = () => {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        
        {/* Dashboard redirect based on role */}
        <Route path="/dashboard" element={<RoleBasedRedirect />} />
        
        {/* Protected Routes */}
        <Route 
          path="/faculty-dashboard" 
          element={
            <ProtectedRoute requiredRole="faculty">
              <FacultyDashboard />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/iqac-dashboard" 
          element={
            <ProtectedRoute requiredRole="iqac">
              <IQACDashboard />
            </ProtectedRoute>
          } 
        />
        
        {/* 404 Route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider defaultTheme="system" storageKey="acadpub-theme">
      <TooltipProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppContent />
            <Toaster />
          </BrowserRouter>
        </AuthProvider>
      </TooltipProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;