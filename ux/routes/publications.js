const express = require('express');
const Publication = require('../models/Publication');
const { verifyToken, requireFaculty } = require('../middleware/auth');
const { validatePublication } = require('../middleware/validation');
const doiVerificationService = require('../utils/doiVerification');

const router = express.Router();

// Create new publication (draft)
router.post('/', verifyToken, requireFaculty, validatePublication, async (req, res) => {
  try {
    const { type, meta } = req.body;

    const publication = new Publication({
      ownerId: req.user._id,
      type,
      meta,
      verification: {
        status: 'draft',
        score: 0
      }
    });

    await publication.save();

    res.status(201).json({
      success: true,
      message: 'Publication draft created successfully',
      publication
    });

  } catch (error) {
    console.error('Publication creation error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to create publication'
    });
  }
});

// Submit publication for verification
router.post('/:id/submit', verifyToken, requireFaculty, async (req, res) => {
  try {
    const publicationId = req.params.id;
    const userId = req.user._id;

    // Find publication
    const publication = await Publication.findOne({
      _id: publicationId,
      ownerId: userId
    });

    if (!publication) {
      return res.status(404).json({
        success: false,
        message: 'Publication not found'
      });
    }

    // Check if already submitted
    if (publication.verification.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Publication has already been submitted'
      });
    }

    // Run DOI verification
    const verificationResult = await doiVerificationService.verifyPublication(publication);

    // Update publication with verification results
    publication.verification = {
      ...publication.verification,
      ...verificationResult
    };

    // Set status based on verification
    if (verificationResult.status === 'auto_approved') {
      publication.verification.status = 'sent_to_iqac';
    } else {
      publication.verification.status = 'auto_rejected';
    }

    await publication.save();

    res.json({
      success: true,
      message: 'Publication submitted and verified',
      publication,
      verification: verificationResult
    });

  } catch (error) {
    console.error('Publication submission error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to submit publication'
    });
  }
});

// Get faculty's publications
router.get('/my', verifyToken, requireFaculty, async (req, res) => {
  try {
    const userId = req.user._id;
    const { status, type, page = 1, limit = 10 } = req.query;

    // Build query
    const query = { ownerId: userId };
    
    if (status) {
      query['verification.status'] = status;
    }
    
    if (type) {
      query.type = type;
    }

    // Calculate pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Get publications with pagination
    const publications = await Publication.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit))
      .populate('ownerId', 'name initials department isHod');

    // Get total count for pagination
    const total = await Publication.countDocuments(query);

    // Group by status for tabs
    const statusCounts = await Publication.aggregate([
      { $match: { ownerId: userId } },
      { $group: { _id: '$verification.status', count: { $sum: 1 } } }
    ]);

    const statusMap = statusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    res.json({
      success: true,
      publications,
      pagination: {
        current: parseInt(page),
        total: Math.ceil(total / parseInt(limit)),
        count: total,
        limit: parseInt(limit)
      },
      statusCounts: {
        draft: statusMap.draft || 0,
        auto_rejected: statusMap.auto_rejected || 0,
        sent_to_iqac: statusMap.sent_to_iqac || 0,
        iqac_approved: statusMap.iqac_approved || 0,
        iqac_rejected: statusMap.iqac_rejected || 0
      }
    });

  } catch (error) {
    console.error('Fetch publications error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch publications'
    });
  }
});

// Get single publication
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const publicationId = req.params.id;
    const userId = req.user._id;

    // Build query based on user role
    const query = { _id: publicationId };
    
    // Faculty can only see their own publications
    if (req.user.role === 'faculty') {
      query.ownerId = userId;
    }
    // IQAC can see all publications

    const publication = await Publication.findOne(query)
      .populate('ownerId', 'name initials department isHod email')
      .populate('iqacReview.reviewedBy', 'name email');

    if (!publication) {
      return res.status(404).json({
        success: false,
        message: 'Publication not found'
      });
    }

    res.json({
      success: true,
      publication
    });

  } catch (error) {
    console.error('Fetch publication error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch publication'
    });
  }
});

// Update publication (only drafts can be updated)
router.put('/:id', verifyToken, requireFaculty, validatePublication, async (req, res) => {
  try {
    const publicationId = req.params.id;
    const userId = req.user._id;
    const { type, meta } = req.body;

    // Find publication
    const publication = await Publication.findOne({
      _id: publicationId,
      ownerId: userId
    });

    if (!publication) {
      return res.status(404).json({
        success: false,
        message: 'Publication not found'
      });
    }

    // Only allow updates to drafts or rejected publications
    if (!['draft', 'auto_rejected', 'iqac_rejected'].includes(publication.verification.status)) {
      return res.status(400).json({
        success: false,
        message: 'Cannot update publication in current status'
      });
    }

    // Update publication
    publication.type = type;
    publication.meta = meta;
    
    // Reset verification if it was previously rejected
    if (publication.verification.status !== 'draft') {
      publication.verification = {
        status: 'draft',
        score: 0,
        details: '',
        verifiedAt: null
      };
      
      // Reset IQAC review
      publication.iqacReview = {
        reviewedBy: null,
        reviewedAt: null,
        comments: '',
        action: 'pending'
      };
    }

    await publication.save();

    res.json({
      success: true,
      message: 'Publication updated successfully',
      publication
    });

  } catch (error) {
    console.error('Publication update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update publication'
    });
  }
});

// Delete publication (only drafts can be deleted)
router.delete('/:id', verifyToken, requireFaculty, async (req, res) => {
  try {
    const publicationId = req.params.id;
    const userId = req.user._id;

    // Find publication
    const publication = await Publication.findOne({
      _id: publicationId,
      ownerId: userId
    });

    if (!publication) {
      return res.status(404).json({
        success: false,
        message: 'Publication not found'
      });
    }

    // Only allow deletion of drafts
    if (publication.verification.status !== 'draft') {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete publication that has been submitted'
      });
    }

    await Publication.findByIdAndDelete(publicationId);

    res.json({
      success: true,
      message: 'Publication deleted successfully'
    });

  } catch (error) {
    console.error('Publication deletion error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete publication'
    });
  }
});

module.exports = router;