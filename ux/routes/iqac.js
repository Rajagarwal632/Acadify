const express = require('express');
const User = require('../models/User');
const Publication = require('../models/Publication');
const { verifyToken, requireIqac } = require('../middleware/auth');
const { validateIqacReview } = require('../middleware/validation');
const csvExportService = require('../utils/csvExport');

const router = express.Router();

// Search faculty by initials
router.get('/search', verifyToken, requireIqac, async (req, res) => {
  try {
    const { initials } = req.query;

    if (!initials || initials.length < 1) {
      return res.status(400).json({
        success: false,
        message: 'Faculty initials are required'
      });
    }

    // Find faculty with matching initials
    const faculty = await User.find({
      initials: { $regex: new RegExp(initials, 'i') },
      role: 'faculty',
      isActive: true
    })
    .select('name initials department isHod email')
    .sort({ name: 1 });

    // If multiple faculty found, return list for disambiguation
    if (faculty.length > 1) {
      return res.json({
        success: true,
        message: 'Multiple faculty found with similar initials',
        faculty,
        requiresDisambiguation: true
      });
    }

    // If single faculty found, get their publications
    if (faculty.length === 1) {
      const facultyMember = faculty[0];
      
      const publications = await Publication.find({
        ownerId: facultyMember._id,
        'verification.status': { $in: ['sent_to_iqac', 'iqac_approved', 'iqac_rejected'] }
      })
      .sort({ createdAt: -1 })
      .populate('ownerId', 'name initials department isHod');

      return res.json({
        success: true,
        faculty: facultyMember,
        publications,
        requiresDisambiguation: false
      });
    }

    // No faculty found
    res.status(404).json({
      success: false,
      message: 'No faculty found with the provided initials'
    });

  } catch (error) {
    console.error('Faculty search error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to search faculty'
    });
  }
});

// Get faculty publications by faculty ID
router.get('/faculty/:facultyId/publications', verifyToken, requireIqac, async (req, res) => {
  try {
    const { facultyId } = req.params;
    const { status, type, page = 1, limit = 10 } = req.query;

    // Verify faculty exists
    const faculty = await User.findById(facultyId).select('name initials department isHod');
    if (!faculty) {
      return res.status(404).json({
        success: false,
        message: 'Faculty not found'
      });
    }

    // Build query
    const query = { 
      ownerId: facultyId,
      'verification.status': { $in: ['sent_to_iqac', 'iqac_approved', 'iqac_rejected'] }
    };
    
    if (status) {
      query['verification.status'] = status;
    }
    
    if (type) {
      query.type = type;
    }

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get publications
    const publications = await Publication.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('ownerId', 'name initials department isHod')
      .populate('iqacReview.reviewedBy', 'name');

    // Get total count
    const total = await Publication.countDocuments(query);

    res.json({
      success: true,
      faculty,
      publications,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / parseInt(limit)),
        count: total,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Faculty publications fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch faculty publications'
    });
  }
});

// Get all pending publications for review
router.get('/pending', verifyToken, requireIqac, async (req, res) => {
  try {
    const { department, type, page = 1, limit = 20 } = req.query;

    // Build query
    const query = { 'verification.status': 'sent_to_iqac' };
    
    if (type) {
      query.type = type;
    }

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get publications with owner details
    let publications = await Publication.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('ownerId', 'name initials department isHod');

    // Filter by department if specified
    if (department) {
      publications = publications.filter(pub => pub.ownerId.department === department);
    }

    // Get total count
    const total = await Publication.countDocuments(query);

    res.json({
      success: true,
      publications,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / parseInt(limit)),
        count: total,
        limit: parseInt(limit)
      }
    });

  } catch (error) {
    console.error('Pending publications fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch pending publications'
    });
  }
});

// Review publication (approve/reject)
router.post('/review/:publicationId', verifyToken, requireIqac, validateIqacReview, async (req, res) => {
  try {
    const { publicationId } = req.params;
    const { action, comments } = req.body;
    const reviewerId = req.user._id;

    // Find publication
    const publication = await Publication.findById(publicationId)
      .populate('ownerId', 'name initials department');

    if (!publication) {
      return res.status(404).json({
        success: false,
        message: 'Publication not found'
      });
    }

    // Check if publication is in correct status for review
    if (publication.verification.status !== 'sent_to_iqac') {
      return res.status(400).json({
        success: false,
        message: 'Publication is not available for review'
      });
    }

    // Update publication with IQAC review
    publication.iqacReview = {
      reviewedBy: reviewerId,
      reviewedAt: new Date(),
      comments: comments || '',
      action
    };

    // Update verification status
    if (action === 'approved') {
      publication.verification.status = 'iqac_approved';
      publication.isInMasterDb = true;
    } else {
      publication.verification.status = 'iqac_rejected';
      publication.isInMasterDb = false;
    }

    await publication.save();

    res.json({
      success: true,
      message: `Publication ${action} successfully`,
      publication
    });

  } catch (error) {
    console.error('Publication review error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to review publication'
    });
  }
});

// Get IQAC dashboard statistics
router.get('/dashboard/stats', verifyToken, requireIqac, async (req, res) => {
  try {
    // Get overall statistics
    const totalPublications = await Publication.countDocuments({});
    const pendingReview = await Publication.countDocuments({ 'verification.status': 'sent_to_iqac' });
    const approved = await Publication.countDocuments({ 'verification.status': 'iqac_approved' });
    const rejected = await Publication.countDocuments({ 'verification.status': 'iqac_rejected' });

    // Get department-wise statistics
    const departmentStats = await Publication.aggregate([
      {
        $lookup: {
          from: 'users',
          localField: 'ownerId',
          foreignField: '_id',
          as: 'owner'
        }
      },
      { $unwind: '$owner' },
      {
        $group: {
          _id: '$owner.department',
          total: { $sum: 1 },
          approved: {
            $sum: {
              $cond: [{ $eq: ['$verification.status', 'iqac_approved'] }, 1, 0]
            }
          },
          pending: {
            $sum: {
              $cond: [{ $eq: ['$verification.status', 'sent_to_iqac'] }, 1, 0]
            }
          }
        }
      },
      { $sort: { total: -1 } }
    ]);

    // Get publication type statistics
    const typeStats = await Publication.aggregate([
      {
        $group: {
          _id: '$type',
          count: { $sum: 1 }
        }
      }
    ]);

    // Get recent activity
    const recentActivity = await Publication.find({
      'verification.status': { $in: ['sent_to_iqac', 'iqac_approved', 'iqac_rejected'] }
    })
    .sort({ updatedAt: -1 })
    .limit(10)
    .populate('ownerId', 'name initials department')
    .select('type meta.title verification.status updatedAt');

    res.json({
      success: true,
      stats: {
        total: totalPublications,
        pending: pendingReview,
        approved,
        rejected,
        approvalRate: totalPublications > 0 ? Math.round((approved / totalPublications) * 100) : 0
      },
      departmentStats,
      typeStats,
      recentActivity
    });

  } catch (error) {
    console.error('IQAC dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard statistics'
    });
  }
});

// Generate and export reports
router.get('/reports/export', verifyToken, requireIqac, async (req, res) => {
  try {
    const { 
      department, 
      facultyInitials, 
      facultyName, 
      publicationType, 
      status = 'iqac_approved',
      startDate,
      endDate 
    } = req.query;

    // Build query for approved publications
    const query = { 'verification.status': status };
    
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    if (publicationType) {
      query.type = publicationType;
    }

    // Get publications with owner details
    let publications = await Publication.find(query)
      .populate('ownerId', 'name initials department isHod')
      .populate('iqacReview.reviewedBy', 'name')
      .sort({ createdAt: -1 });

    // Apply filters
    if (department) {
      publications = publications.filter(pub => pub.ownerId.department === department);
    }

    if (facultyInitials) {
      publications = publications.filter(pub => 
        pub.ownerId.initials.toLowerCase().includes(facultyInitials.toLowerCase())
      );
    }

    if (facultyName) {
      publications = publications.filter(pub => 
        pub.ownerId.name.toLowerCase().includes(facultyName.toLowerCase())
      );
    }

    // Generate CSV
    const csvResult = await csvExportService.generatePublicationsCSV(publications, {
      department,
      facultyInitials,
      facultyName,
      publicationType,
      status,
      startDate,
      endDate
    });

    res.json({
      success: true,
      message: 'Report generated successfully',
      report: csvResult,
      downloadUrl: `/api/iqac/reports/download/${csvResult.filename}`
    });

  } catch (error) {
    console.error('Report export error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to generate report'
    });
  }
});

// Download report file
router.get('/reports/download/:filename', verifyToken, requireIqac, async (req, res) => {
  try {
    const { filename } = req.params;
    
    const fileInfo = await csvExportService.getExportFile(filename);
    
    res.download(fileInfo.filepath, filename, (err) => {
      if (err) {
        console.error('File download error:', err);
        res.status(500).json({
          success: false,
          message: 'Failed to download file'
        });
      }
    });

  } catch (error) {
    console.error('Report download error:', error);
    res.status(404).json({
      success: false,
      message: 'Report file not found'
    });
  }
});

module.exports = router;