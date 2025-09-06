import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { 
  User, 
  FileText, 
  Plus, 
  Edit, 
  Save, 
  X,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { apiService } from '@/lib/api';
import { Publication, User as UserType } from '@/types';
import { toast } from 'sonner';

const FacultyDashboard: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<Partial<UserType>>({
    department: '',
    isHod: false,
    facultyInitials: '',
  });
  const [publications, setPublications] = useState<Publication[]>([]);
  const [newPublication, setNewPublication] = useState({
    type: 'journal' as 'journal' | 'conference' | 'book',
    authors: '',
    title: '',
    journalNumber: '',
    conferenceName: '',
    volume: '',
    doiUrl: '',
  });
  const [editingPublication, setEditingPublication] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const departments = [
    'CSE', 'IoT', 'CSBS', 'DS', 'ECE', 'AECE', 'EE', 'ME', 'CH', 'CE'
  ];

  useEffect(() => {
    if (user) {
      setProfile({
        department: user.department || '',
        isHod: user.isHod || false,
        facultyInitials: user.facultyInitials || '',
      });
    }
    fetchPublications();
  }, [user]);

  const fetchPublications = async () => {
    try {
      const response = await apiService.getMyPublications();
      if (response.success && response.data) {
        setPublications(response.data);
      }
    } catch (error) {
      toast.error('Failed to fetch publications');
    }
  };

  const handleProfileUpdate = async () => {
    if (!profile.facultyInitials?.trim()) {
      toast.error('Faculty initials are required');
      return;
    }

    setLoading(true);
    try {
      const response = await apiService.updateProfile(profile);
      if (response.success) {
        toast.success('Profile updated successfully');
      }
    } catch (error) {
      toast.error('Failed to update profile');
    } finally {
      setLoading(false);
    }
  };

  const handlePublicationSubmit = async () => {
    if (!newPublication.authors.trim() || !newPublication.title.trim()) {
      toast.error('Authors and title are required');
      return;
    }

    if (newPublication.type === 'journal' && !newPublication.journalNumber.trim()) {
      toast.error('Journal number is required for journal publications');
      return;
    }

    if (newPublication.type === 'conference' && !newPublication.conferenceName.trim()) {
      toast.error('Conference name is required for conference publications');
      return;
    }

    if (newPublication.type === 'book' && !newPublication.volume.trim()) {
      toast.error('Volume is required for book publications');
      return;
    }

    setLoading(true);
    try {
      const publicationData = {
        ...newPublication,
        meta: {
          authors: newPublication.authors.split(',').map(author => author.trim()),
          title: newPublication.title,
          journalNumber: newPublication.journalNumber,
          conferenceName: newPublication.conferenceName,
          bookVolume: newPublication.volume,
          doiUrl: newPublication.doiUrl
        }
      };
      
      const response = await apiService.submitPublication(publicationData);
      if (response.success) {
        toast.success('Publication submitted successfully');
        setNewPublication({
          type: 'journal',
          authors: '',
          title: '',
          journalNumber: '',
          conferenceName: '',
          volume: '',
          doiUrl: '',
        });
        fetchPublications();
      }
    } catch (error) {
      toast.error('Failed to submit publication');
    } finally {
      setLoading(false);
    }
  };

  const handlePublicationEdit = async (id: string, updatedData: Partial<Publication>) => {
    setLoading(true);
    try {
      const response = await apiService.updatePublication(id, updatedData);
      if (response.success) {
        toast.success('Publication updated successfully');
        setEditingPublication(null);
        fetchPublications();
      }
    } catch (error) {
      toast.error('Failed to update publication');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: Publication['status']) => {
    const statusConfig = {
      draft: { color: 'bg-gray-500', label: 'Draft', icon: Clock },
      'auto-rejected': { color: 'bg-red-500', label: 'Auto-Rejected', icon: XCircle },
      'auto-approved': { color: 'bg-blue-500', label: 'Pending IQAC', icon: AlertCircle },
      'iqac-approved': { color: 'bg-green-500', label: 'IQAC Approved', icon: CheckCircle },
      'iqac-rejected': { color: 'bg-red-500', label: 'IQAC Rejected', icon: XCircle },
    };

    const config = statusConfig[status];
    const Icon = config.icon;

    return (
      <Badge className={`${config.color} text-white`}>
        <Icon className="w-3 h-3 mr-1" />
        {config.label}
      </Badge>
    );
  };

  const groupedPublications = {
    draft: publications.filter(p => p.status === 'draft'),
    'auto-rejected': publications.filter(p => p.status === 'auto-rejected'),
    'auto-approved': publications.filter(p => p.status === 'auto-approved'),
    'iqac-approved': publications.filter(p => p.status === 'iqac-approved'),
    'iqac-rejected': publications.filter(p => p.status === 'iqac-rejected'),
  };

  const renderPublicationForm = (isEdit = false, publication?: Publication) => {
    const data = isEdit && publication ? publication : newPublication;
    const setData = isEdit ? 
      (field: string, value: string) => {
        // Handle edit mode updates
      } : 
      (field: string, value: string) => {
        // Reset type-specific fields when type changes
        if (field === 'type') {
          const updatedPublication = {
            ...newPublication,
            journalNumber: '',
            conferenceName: '',
            volume: ''
          };
          updatedPublication.type = value as 'journal' | 'conference' | 'book';
          setNewPublication(updatedPublication);
        } else {
          setNewPublication(prev => ({ ...prev, [field]: value }));
        }
      };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Publication Type</Label>
            <Select
              value={data.type}
              onValueChange={(value) => setData('type', value)}
              disabled={loading}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="journal">Journal</SelectItem>
                <SelectItem value="conference">Conference</SelectItem>
                <SelectItem value="book">Book</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-2">
          <Label>Authors</Label>
          <Textarea
            placeholder="Enter all authors (comma separated)"
            value={data.authors}
            onChange={(e) => setData('authors', e.target.value)}
            disabled={loading}
          />
        </div>

        <div className="space-y-2">
          <Label>Title</Label>
          <Textarea
            placeholder="Enter publication title"
            value={data.title}
            onChange={(e) => setData('title', e.target.value)}
            disabled={loading}
          />
        </div>

        {/* Journal Specific Fields */}
        {data.type === 'journal' && (
          <div className="space-y-4 p-4 border rounded-lg bg-muted/20">
            <h4 className="font-medium">Journal Details</h4>
            <div className="space-y-2">
              <Label htmlFor="journalNumber">Journal Number *</Label>
              <Input
                id="journalNumber"
                placeholder="e.g., Volume 12, Issue 3"
                value={data.journalNumber || ''}
                onChange={(e) => setData('journalNumber', e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Include volume and issue numbers if applicable
              </p>
            </div>
          </div>
        )}

        {/* Conference Specific Fields */}
        {data.type === 'conference' && (
          <div className="space-y-4 p-4 border rounded-lg bg-muted/20">
            <h4 className="font-medium">Conference Details</h4>
            <div className="space-y-2">
              <Label htmlFor="conferenceName">Conference Name *</Label>
              <Input
                id="conferenceName"
                placeholder="e.g., International Conference on Computer Science"
                value={data.conferenceName || ''}
                onChange={(e) => setData('conferenceName', e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Full name of the conference
              </p>
            </div>
          </div>
        )}

        {/* Book Specific Fields */}
        {data.type === 'book' && (
          <div className="space-y-4 p-4 border rounded-lg bg-muted/20">
            <h4 className="font-medium">Book Details</h4>
            <div className="space-y-2">
              <Label htmlFor="volume">Volume / Edition *</Label>
              <Input
                id="volume"
                placeholder="e.g., 1st Edition, Volume 2"
                value={data.volume || ''}
                onChange={(e) => setData('volume', e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Include volume number or edition if applicable
              </p>
            </div>
          </div>
        )}

        {/* Common Fields */}
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="doiUrl">DOI URL {data.type === 'conference' ? '(Optional)' : ''}</Label>
            <Input
              id="doiUrl"
              placeholder="https://doi.org/10.xxxx/xxxxx"
              value={data.doiUrl || ''}
              onChange={(e) => setData('doiUrl', e.target.value)}
              disabled={loading}
              type="url"
            />
            <p className="text-xs text-muted-foreground">
              {data.type === 'conference' 
                ? 'Optional: Include the Digital Object Identifier (DOI) if available'
                : 'Include the Digital Object Identifier (DOI) if available'}
            </p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">Faculty Dashboard</h1>
          <p className="text-muted-foreground">Welcome back, {user?.name}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Profile Section */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center">
                <User className="mr-2 h-5 w-5" />
                Profile & Department
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Department</Label>
                <Select
                  value={profile.department}
                  onValueChange={(value) => setProfile(prev => ({ ...prev, department: value }))}
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select department" />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map(dept => (
                      <SelectItem key={dept} value={dept}>{dept}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="isHod"
                  checked={profile.isHod}
                  onCheckedChange={(checked) => 
                    setProfile(prev => ({ ...prev, isHod: checked as boolean }))
                  }
                  disabled={loading}
                />
                <Label htmlFor="isHod">I am HOD</Label>
              </div>

              <div className="space-y-2">
                <Label>Faculty Initials *</Label>
                <Input
                  placeholder="Enter your initials (e.g., JD)"
                  value={profile.facultyInitials}
                  onChange={(e) => setProfile(prev => ({ ...prev, facultyInitials: e.target.value }))}
                  disabled={loading}
                />
              </div>

              <Button onClick={handleProfileUpdate} disabled={loading} className="w-full">
                <Save className="mr-2 h-4 w-4" />
                Update Profile
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="submit" className="space-y-6">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="submit">Submit Publication</TabsTrigger>
              <TabsTrigger value="submissions">My Submissions</TabsTrigger>
            </TabsList>

            <TabsContent value="submit">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Plus className="mr-2 h-5 w-5" />
                    Submit New Publication
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {renderPublicationForm()}
                  <Separator className="my-4" />
                  <Button onClick={handlePublicationSubmit} disabled={loading} className="w-full">
                    <FileText className="mr-2 h-4 w-4" />
                    Submit Publication
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="submissions">
              <Tabs defaultValue="draft" className="space-y-4">
                <TabsList className="grid w-full grid-cols-5">
                  <TabsTrigger value="draft">
                    Draft ({groupedPublications.draft.length})
                  </TabsTrigger>
                  <TabsTrigger value="auto-rejected">
                    Auto-Rejected ({groupedPublications['auto-rejected'].length})
                  </TabsTrigger>
                  <TabsTrigger value="auto-approved">
                    Pending IQAC ({groupedPublications['auto-approved'].length})
                  </TabsTrigger>
                  <TabsTrigger value="iqac-approved">
                    Approved ({groupedPublications['iqac-approved'].length})
                  </TabsTrigger>
                  <TabsTrigger value="iqac-rejected">
                    Rejected ({groupedPublications['iqac-rejected'].length})
                  </TabsTrigger>
                </TabsList>

                {Object.entries(groupedPublications).map(([status, pubs]) => (
                  <TabsContent key={status} value={status} className="space-y-4">
                    {pubs.length === 0 ? (
                      <Card>
                        <CardContent className="py-8 text-center text-muted-foreground">
                          No publications in this category
                        </CardContent>
                      </Card>
                    ) : (
                      pubs.map((pub) => (
                        <Card key={pub.id}>
                          <CardContent className="pt-6">
                            <div className="flex justify-between items-start mb-4">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-2">
                                  <Badge variant="outline">{pub.type}</Badge>
                                  {getStatusBadge(pub.status)}
                                  {pub.matchScore && (
                                    <Badge variant="secondary">
                                      Match: {pub.matchScore}%
                                    </Badge>
                                  )}
                                </div>
                                <h3 className="font-semibold mb-1">{pub.title}</h3>
                                <p className="text-sm text-muted-foreground mb-2">
                                  Authors: {pub.authors}
                                </p>
                                {pub.journalNumber && (
                                  <p className="text-sm text-muted-foreground">
                                    Journal: {pub.journalNumber}
                                  </p>
                                )}
                                {pub.conferenceName && (
                                  <p className="text-sm text-muted-foreground">
                                    Conference: {pub.conferenceName}
                                  </p>
                                )}
                                {pub.volume && (
                                  <p className="text-sm text-muted-foreground">
                                    Volume: {pub.volume}
                                  </p>
                                )}
                                {pub.doiUrl && (
                                  <p className="text-sm text-muted-foreground">
                                    DOI: <a href={pub.doiUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">{pub.doiUrl}</a>
                                  </p>
                                )}
                                <p className="text-xs text-muted-foreground mt-2">
                                  Submitted: {new Date(pub.submittedAt).toLocaleDateString()}
                                </p>
                              </div>
                              
                              {(status === 'auto-rejected' || status === 'iqac-rejected') && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setEditingPublication(pub.id)}
                                >
                                  <Edit className="h-4 w-4 mr-1" />
                                  Edit & Resubmit
                                </Button>
                              )}
                            </div>
                            
                            {pub.rejectionNotes && (
                              <Alert>
                                <AlertCircle className="h-4 w-4" />
                                <AlertDescription>
                                  <strong>Rejection Notes:</strong> {pub.rejectionNotes}
                                </AlertDescription>
                              </Alert>
                            )}
                          </CardContent>
                        </Card>
                      ))
                    )}
                  </TabsContent>
                ))}
              </Tabs>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
};

export default FacultyDashboard;