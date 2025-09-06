const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const path = require('path');
const fs = require('fs').promises;

class CSVExportService {
  constructor() {
    this.exportDir = path.join(__dirname, '../exports');
    this.ensureExportDir();
  }

  async ensureExportDir() {
    try {
      await fs.mkdir(this.exportDir, { recursive: true });
    } catch (error) {
      console.error('Error creating export directory:', error);
    }
  }

  // Generate CSV for publications report
  async generatePublicationsCSV(publications, filters = {}) {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `publications_report_${timestamp}.csv`;
      const filepath = path.join(this.exportDir, filename);

      const csvWriter = createCsvWriter({
        path: filepath,
        header: [
          { id: 'facultyName', title: 'Faculty Name' },
          { id: 'facultyInitials', title: 'Faculty Initials' },
          { id: 'department', title: 'Department' },
          { id: 'isHod', title: 'Is HOD' },
          { id: 'publicationType', title: 'Publication Type' },
          { id: 'title', title: 'Title' },
          { id: 'authors', title: 'Authors' },
          { id: 'venue', title: 'Venue/Journal/Conference' },
          { id: 'doiUrl', title: 'DOI URL' },
          { id: 'verificationScore', title: 'Verification Score' },
          { id: 'status', title: 'Status' },
          { id: 'submissionDate', title: 'Submission Date' },
          { id: 'approvalDate', title: 'Approval Date' },
          { id: 'iqacComments', title: 'IQAC Comments' }
        ]
      });

      const csvData = publications.map(pub => {
        const owner = pub.owner || {};
        let venue = '';
        
        switch (pub.type) {
          case 'journal':
            venue = pub.meta.journalNumber || '';
            break;
          case 'conference':
            venue = pub.meta.conferenceName || '';
            break;
          case 'book':
            venue = pub.meta.bookVolume || '';
            break;
        }

        return {
          facultyName: owner.name || '',
          facultyInitials: owner.initials || '',
          department: owner.department || '',
          isHod: owner.isHod ? 'Yes' : 'No',
          publicationType: pub.type ? pub.type.charAt(0).toUpperCase() + pub.type.slice(1) : '',
          title: pub.meta.title || '',
          authors: pub.meta.authors ? pub.meta.authors.join(', ') : '',
          venue: venue,
          doiUrl: pub.meta.doiUrl || '',
          verificationScore: pub.verification.score || 0,
          status: this.formatStatus(pub.verification.status),
          submissionDate: pub.createdAt ? new Date(pub.createdAt).toLocaleDateString() : '',
          approvalDate: pub.iqacReview.reviewedAt ? new Date(pub.iqacReview.reviewedAt).toLocaleDateString() : '',
          iqacComments: pub.iqacReview.comments || ''
        };
      });

      await csvWriter.writeRecords(csvData);

      return {
        filename,
        filepath,
        recordCount: csvData.length,
        filters: filters
      };
    } catch (error) {
      console.error('CSV Export Error:', error);
      throw new Error('Failed to generate CSV report');
    }
  }

  // Generate analytics CSV
  async generateAnalyticsCSV(analyticsData) {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `analytics_report_${timestamp}.csv`;
      const filepath = path.join(this.exportDir, filename);

      const csvWriter = createCsvWriter({
        path: filepath,
        header: [
          { id: 'metric', title: 'Metric' },
          { id: 'value', title: 'Value' },
          { id: 'percentage', title: 'Percentage' },
          { id: 'category', title: 'Category' }
        ]
      });

      const csvData = [];

      // Department-wise data
      if (analyticsData.departmentStats) {
        analyticsData.departmentStats.forEach(dept => {
          csvData.push({
            metric: `${dept.department} - Total Publications`,
            value: dept.total,
            percentage: dept.percentage ? `${dept.percentage}%` : '',
            category: 'Department'
          });
        });
      }

      // Status-wise data
      if (analyticsData.statusStats) {
        analyticsData.statusStats.forEach(status => {
          csvData.push({
            metric: `${this.formatStatus(status.status)} Publications`,
            value: status.count,
            percentage: status.percentage ? `${status.percentage}%` : '',
            category: 'Status'
          });
        });
      }

      // Publication type data
      if (analyticsData.typeStats) {
        analyticsData.typeStats.forEach(type => {
          csvData.push({
            metric: `${type.type.charAt(0).toUpperCase() + type.type.slice(1)} Publications`,
            value: type.count,
            percentage: type.percentage ? `${type.percentage}%` : '',
            category: 'Publication Type'
          });
        });
      }

      await csvWriter.writeRecords(csvData);

      return {
        filename,
        filepath,
        recordCount: csvData.length
      };
    } catch (error) {
      console.error('Analytics CSV Export Error:', error);
      throw new Error('Failed to generate analytics CSV report');
    }
  }

  // Clean up old export files (older than 24 hours)
  async cleanupOldFiles() {
    try {
      const files = await fs.readdir(this.exportDir);
      const now = Date.now();
      const oneDayAgo = now - (24 * 60 * 60 * 1000);

      for (const file of files) {
        const filepath = path.join(this.exportDir, file);
        const stats = await fs.stat(filepath);
        
        if (stats.mtime.getTime() < oneDayAgo) {
          await fs.unlink(filepath);
          console.log(`Cleaned up old export file: ${file}`);
        }
      }
    } catch (error) {
      console.error('Error cleaning up old files:', error);
    }
  }

  // Format status for display
  formatStatus(status) {
    const statusMap = {
      'draft': 'Draft',
      'auto_rejected': 'Auto Rejected',
      'auto_approved': 'Auto Approved',
      'sent_to_iqac': 'Sent to IQAC',
      'iqac_approved': 'IQAC Approved',
      'iqac_rejected': 'IQAC Rejected'
    };

    return statusMap[status] || status;
  }

  // Get file for download
  async getExportFile(filename) {
    try {
      const filepath = path.join(this.exportDir, filename);
      const stats = await fs.stat(filepath);
      
      return {
        filepath,
        size: stats.size,
        mtime: stats.mtime
      };
    } catch (error) {
      throw new Error('Export file not found');
    }
  }
}

module.exports = new CSVExportService();