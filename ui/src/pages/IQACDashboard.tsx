import React, { useState, useEffect, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { 
  Search, 
  FileText, 
  Download, 
  CheckCircle, 
  XCircle, 
  MessageSquare,
  BarChart3,
  Users,
  TrendingUp,
  Award,
  Loader2
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiService } from '@/lib/api';
import { Publication, User, ReportFilters, AnalyticsData } from '@/types';
import { toast } from 'sonner';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

interface FacultySearchResponse {
  success: boolean;
  data?: User[];
  faculty?: User | User[];
  publications?: Publication[];
  message?: string;
  error?: string;
  requiresDisambiguation?: boolean;
}

const IQACDashboard: React.FC = () => {
  const { user } = useAuth();
  const [searchInitials, setSearchInitials] = useState('');
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [selectedFaculty, setSelectedFaculty] = useState<User | null>(null);
  const [facultySubmissions, setFacultySubmissions] = useState<Publication[]>([]);
  const [searchMessage, setSearchMessage] = useState<{type: 'info' | 'error' | 'success', text: string} | null>(null);
  const [reportFilters, setReportFilters] = useState<ReportFilters>({});
  const [reportResults, setReportResults] = useState<Publication[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [reviewNotes, setReviewNotes] = useState('');

  const departments = useMemo(() => {
    const defaultDepartments = ['CSE', 'IoT', 'CSBS', 'DS', 'ECE', 'AECE', 'EE', 'ME', 'CH', 'CE'];
    const resultDepartments = Array.from(
      new Set([
        ...defaultDepartments,
        ...(searchResults || []).map(f => f.department).filter(Boolean) as string[]
      ])
    );
    return resultDepartments.sort();
  }, [searchResults]);

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    try {
      const response = await apiService.getAnalytics();
      if (response.success && response.data) {
        setAnalytics(response.data);
      }
    } catch (error) {
      console.error('Failed to fetch analytics:', error);
    }
  };

  const handleFacultySearch = async () => {
    if (!searchInitials.trim()) {
      setSearchMessage({ type: 'error', text: 'Please enter faculty initials' });
      return;
    }

    setLoading(true);
    setSearchMessage(null);
    setSearchResults([]);
    setSelectedFaculty(null);
    setFacultySubmissions([]);

    const handleFacultySelect = (faculty: User) => {
      setSelectedFaculty(faculty);
      setSearchMessage({ 
        type: 'success', 
        text: `Viewing publications for: ${faculty.name} (${faculty.department || 'No department'})` 
      });
      fetchFacultySubmissions(faculty.id);
    };

    try {
      const response = await apiService.searchFaculty(searchInitials) as FacultySearchResponse;
      console.log('Search response:', response);
      
      if (response.success) {
        // Handle case where we get a single faculty with publications
        if (response.faculty && !Array.isArray(response.faculty) && response.publications) {
          const faculty = response.faculty as User;
          setSearchResults([faculty]);
          setFacultySubmissions(response.publications);
          handleFacultySelect(faculty);
        } 
        // Handle case where we get multiple faculty members
        else if (response.faculty && Array.isArray(response.faculty)) {
          const facultyList = response.faculty as User[];
          setSearchResults(facultyList);
          setSearchMessage({ 
            type: 'info', 
            text: `Found ${facultyList.length} faculty members. Please select one.` 
          });
        }
        // Handle case where we get data array directly
        else if (response.data && Array.isArray(response.data)) {
          setSearchResults(response.data);
          if (response.data.length === 1) {
            handleFacultySelect(response.data[0]);
          } else if (response.data.length > 0) {
            setSearchMessage({
              type: 'info',
              text: `Found ${response.data.length} faculty members. Please select one.`
            });
          } else {
            setSearchMessage({
              type: 'info',
              text: `No faculty found with initials "${searchInitials}"`
            });
          }
        }
        // No faculty found
        else {
          setSearchMessage({ 
            type: 'info', 
            text: `No faculty found with initials "${searchInitials}"` 
          });
        }
      } else {
        setSearchMessage({ 
          type: 'error', 
          text: response.message || 'Failed to search faculty' 
        });
      }
    } catch (error) {
      console.error('Search error:', error);
      setSearchMessage({ 
        type: 'error', 
        text: error instanceof Error ? error.message : 'An error occurred while searching' 
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchFacultySubmissions = async (facultyId: string) => {
    setLoading(true);
    try {
      const response = await apiService.getFacultySubmissions(facultyId);
      if (response.success && response.data) {
        setFacultySubmissions(response.data);
        if (response.data.length === 0) {
          setSearchMessage(prev => ({ 
            type: 'info', 
            text: prev?.text + ' No publications found for this faculty.' 
          }));
        }
      } else {
        setSearchMessage({
          type: 'error',
          text: response.error || 'Failed to fetch faculty submissions'
        });
      }
    } catch (error) {
      setSearchMessage({
        type: 'error',
        text: error instanceof Error ? error.message : 'Failed to fetch faculty submissions'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleReviewSubmission = async (id: string, action: 'approve' | 'reject') => {
    setLoading(true);
    try {
      const response = await apiService.reviewSubmission(id, action, reviewNotes);
      if (response.success) {
        toast.success(`Publication ${action}d successfully`);
        setReviewNotes('');
        if (selectedFaculty) {
          fetchFacultySubmissions(selectedFaculty.id);
        }
      }
    } catch (error) {
      toast.error(`Failed to ${action} publication`);
    } finally {
      setLoading(false);
    }
  };

  const handleAddComment = async (id: string, comment: string) => {
    if (!comment.trim()) return;

    setLoading(true);
    try {
      const response = await apiService.addComment(id, comment);
      if (response.success) {
        toast.success('Comment added successfully');
        if (selectedFaculty) {
          fetchFacultySubmissions(selectedFaculty.id);
        }
      }
    } catch (error) {
      toast.error('Failed to add comment');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateReport = async () => {
    setLoading(true);
    try {
      const response = await apiService.generateReport(reportFilters);
      if (response.success && response.data) {
        setReportResults(response.data);
        toast.success('Report generated successfully');
      }
    } catch (error) {
      toast.error('Failed to generate report');
    } finally {
      setLoading(false);
    }
  };

  const handleExportCSV = async () => {
    setLoading(true);
    try {
      const response = await apiService.exportReportCSV(reportFilters);
      if (response.success && response.data) {
        // Create and download CSV file
        const blob = new Blob([response.data], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `publications_report_${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        toast.success('Report exported successfully');
      }
    } catch (error) {
      toast.error('Failed to export report');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: Publication['status']) => {
    const statusConfig = {
      'auto-approved': { color: 'bg-blue-500', label: 'Pending Review' },
      'iqac-approved': { color: 'bg-green-500', label: 'Approved' },
      'iqac-rejected': { color: 'bg-red-500', label: 'Rejected' },
    };

    const config = statusConfig[status as keyof typeof statusConfig];
    if (!config) return null;

    return (
      <Badge className={`${config.color} text-white`}>
        {config.label}
      </Badge>
    );
  };

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">IQAC Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {user?.name}</p>
        </div>
      </div>

      <Tabs defaultValue="search" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="search">Faculty Search & Review</TabsTrigger>
          <TabsTrigger value="reports">Reports & Export</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        <TabsContent value="search" className="space-y-6">
          {/* Faculty Search */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <Search className="mr-2 h-5 w-5" />
                Faculty Search
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex gap-4">
                <div className="flex-1">
                  <div className="space-y-2">
                    <div className="flex space-x-2">
                      <Input
                        placeholder="Enter faculty initials"
                        value={searchInitials}
                        onChange={(e) => setSearchInitials(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleFacultySearch()}
                        className="flex-1"
                        disabled={loading}
                      />
                      <Button 
                        onClick={handleFacultySearch} 
                        disabled={loading || !searchInitials.trim()}
                      >
                        {loading ? (
                          <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Searching...
                          </>
                        ) : (
                          'Search'
                        )}
                      </Button>
                    </div>
                    
                    {searchMessage && (
                      <div className={`text-sm p-2 rounded-md ${
                        searchMessage.type === 'error' 
                          ? 'bg-red-100 text-red-700' 
                          : searchMessage.type === 'success'
                          ? 'bg-green-100 text-green-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}>
                        {searchMessage.text}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {searchResults.length > 1 && (
                <div className="space-y-2">
                  <Label>Multiple faculty found. Please select:</Label>
                  <div className="grid gap-2">
                    {searchResults.map((faculty) => (
                      <Card key={faculty.id} className="cursor-pointer hover:bg-muted/50" 
                            onClick={() => {
                              setSelectedFaculty(faculty);
                              fetchFacultySubmissions(faculty.id);
                            }}>
                        <CardContent className="py-3">
                          <div className="flex justify-between items-center">
                            <div>
                              <p className="font-medium">{faculty.name}</p>
                              <p className="text-sm text-muted-foreground">
                                {faculty.department} • {faculty.facultyInitials}
                              </p>
                            </div>
                            {faculty.isHod && <Badge>HOD</Badge>}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Faculty Submissions */}
          {selectedFaculty && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  <div className="flex items-center">
                    <FileText className="mr-2 h-5 w-5" />
                    Submissions for {selectedFaculty.name}
                  </div>
                  <Badge variant="outline">
                    {selectedFaculty.department} • {selectedFaculty.facultyInitials}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {facultySubmissions.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    No submissions found for this faculty
                  </p>
                ) : (
                  facultySubmissions.map((submission) => (
                    <Card key={submission.id} className="border-l-4 border-l-blue-500">
                      <CardContent className="pt-6">
                        <div className="space-y-4">
                          <div className="flex items-center space-x-2">
                            <span>{selectedFaculty.name}</span>
                            {selectedFaculty.isHod && (
                              <Badge variant="outline">HOD</Badge>
                            )}
                            <Badge variant="outline">{selectedFaculty.department || 'No Dept'}</Badge>
                          </div>
                          {getStatusBadge(submission.status)}
                          {submission.matchScore && (
                            <Badge variant="secondary">
                              Match: {submission.matchScore}%
                            </Badge>
                          )}
                          <div className="flex justify-between items-start">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                              </div>
                              <h3 className="font-semibold mb-2">{submission.title}</h3>
                              <p className="text-sm text-muted-foreground mb-2">
                                Authors: {submission.authors}
                              </p>
                              {submission.journalNumber && (
                                <p className="text-sm text-muted-foreground">
                                  Journal: {submission.journalNumber}
                                </p>
                              )}
                              {submission.conferenceName && (
                                <p className="text-sm text-muted-foreground">
                                  Conference: {submission.conferenceName}
                                </p>
                              )}
                              {submission.volume && (
                                <p className="text-sm text-muted-foreground">
                                  Volume: {submission.volume}
                                </p>
                              )}
                              {submission.doiUrl && (
                                <p className="text-sm text-muted-foreground">
                                  DOI: <a href={submission.doiUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{submission.doiUrl}</a>
                                </p>
                              )}
                              <p className="text-xs text-muted-foreground mt-2">
                                Submitted: {new Date(submission.submittedAt).toLocaleDateString()}
                              </p>
                            </div>
                          </div>

                          {submission.status === 'auto-approved' && (
                            <div className="space-y-3">
                              <Separator />
                              <div className="space-y-3">
                                <Label>Review Notes (Optional)</Label>
                                <Textarea
                                  placeholder="Add notes for faculty..."
                                  value={reviewNotes}
                                  onChange={(e) => setReviewNotes(e.target.value)}
                                />
                                <div className="flex gap-2">
                                  <Button
                                    onClick={() => handleReviewSubmission(submission.id, 'approve')}
                                    disabled={loading}
                                    className="bg-green-600 hover:bg-green-700"
                                  >
                                    <CheckCircle className="mr-2 h-4 w-4" />
                                    Approve
                                  </Button>
                                  <Button
                                    onClick={() => handleReviewSubmission(submission.id, 'reject')}
                                    disabled={loading}
                                    variant="destructive"
                                  >
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Reject
                                  </Button>
                                  <Button
                                    onClick={() => handleAddComment(submission.id, reviewNotes)}
                                    disabled={loading || !reviewNotes.trim()}
                                    variant="outline"
                                  >
                                    <MessageSquare className="mr-2 h-4 w-4" />
                                    Add Comment
                                  </Button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="reports" className="space-y-6">
          {/* Report Generator */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <FileText className="mr-2 h-5 w-5" />
                Report Generator
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Department</Label>
                  <Select
                    value={reportFilters.department ?? 'all'}
                    onValueChange={(value: string) => 
                      setReportFilters(prev => ({
                        ...prev,
                        department: value === 'all' ? undefined : value
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="All departments" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All departments</SelectItem>
                      {departments?.map((dept: string) => (
                        <SelectItem key={dept} value={dept}>
                          {dept}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Publication Type</Label>
                  <Select
                    value={reportFilters.publicationType ?? 'all'}
                    onValueChange={(value: string) => 
                      setReportFilters(prev => ({
                        ...prev,
                        publicationType: value === 'all' ? undefined : value
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="All types" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All types</SelectItem>
                      <SelectItem value="journal">Journal</SelectItem>
                      <SelectItem value="conference">Conference</SelectItem>
                      <SelectItem value="book">Book</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Faculty Initials</Label>
                  <Input
                    placeholder="Enter faculty initials"
                    value={reportFilters.facultyInitials || ''}
                    onChange={(e) => 
                      setReportFilters(prev => ({ ...prev, facultyInitials: e.target.value || undefined }))
                    }
                  />
                </div>

                <div className="space-y-2">
                  <Label>Full Name</Label>
                  <Input
                    placeholder="Enter faculty name"
                    value={reportFilters.fullName || ''}
                    onChange={(e) => 
                      setReportFilters(prev => ({ ...prev, fullName: e.target.value || undefined }))
                    }
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <Button onClick={handleGenerateReport} disabled={loading}>
                  <BarChart3 className="mr-2 h-4 w-4" />
                  Generate Report
                </Button>
                <Button onClick={handleExportCSV} disabled={loading || reportResults.length === 0} variant="outline">
                  <Download className="mr-2 h-4 w-4" />
                  Export CSV
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Report Results */}
          {reportResults.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Report Results ({reportResults.length} publications)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-gray-200 dark:border-gray-700">
                    <thead>
                      <tr className="bg-muted">
                        <th className="border border-gray-200 dark:border-gray-700 px-4 py-2 text-left">Title</th>
                        <th className="border border-gray-200 dark:border-gray-700 px-4 py-2 text-left">Authors</th>
                        <th className="border border-gray-200 dark:border-gray-700 px-4 py-2 text-left">Type</th>
                        <th className="border border-gray-200 dark:border-gray-700 px-4 py-2 text-left">Faculty</th>
                        <th className="border border-gray-200 dark:border-gray-700 px-4 py-2 text-left">Status</th>
                        <th className="border border-gray-200 dark:border-gray-700 px-4 py-2 text-left">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportResults.map((pub) => (
                        <tr key={pub.id}>
                          <td className="border border-gray-200 dark:border-gray-700 px-4 py-2">{pub.title}</td>
                          <td className="border border-gray-200 dark:border-gray-700 px-4 py-2">{pub.authors}</td>
                          <td className="border border-gray-200 dark:border-gray-700 px-4 py-2">
                            <Badge variant="outline">{pub.type}</Badge>
                          </td>
                          <td className="border border-gray-200 dark:border-gray-700 px-4 py-2">{pub.facultyInitials}</td>
                          <td className="border border-gray-200 dark:border-gray-700 px-4 py-2">
                            {getStatusBadge(pub.status)}
                          </td>
                          <td className="border border-gray-200 dark:border-gray-700 px-4 py-2">
                            {new Date(pub.submittedAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="analytics" className="space-y-6">
          {analytics && (
            <>
              {/* Overview Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">Total Departments</p>
                        <p className="text-2xl font-bold">{analytics.departmentCoverage.length}</p>
                      </div>
                      <Users className="h-8 w-8 text-muted-foreground" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">Total Publications</p>
                        <p className="text-2xl font-bold">
                          {analytics.approvalStats.reduce((sum, stat) => sum + stat.count, 0)}
                        </p>
                      </div>
                      <FileText className="h-8 w-8 text-muted-foreground" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">HOD Contributors</p>
                        <p className="text-2xl font-bold">{analytics.hodContributions.length}</p>
                      </div>
                      <Award className="h-8 w-8 text-muted-foreground" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Department Coverage</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={analytics.departmentCoverage}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="department" />
                        <YAxis />
                        <Tooltip />
                        <Bar dataKey="count" fill="#8884d8" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Approval Statistics</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={analytics.approvalStats}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                          outerRadius={80}
                          fill="#8884d8"
                          dataKey="count"
                        >
                          {analytics.approvalStats.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>

              {/* HOD Contributions */}
              <Card>
                <CardHeader>
                  <CardTitle>HOD Contributions</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={analytics.hodContributions}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="name" />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="publications" fill="#82ca9d" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default IQACDashboard;