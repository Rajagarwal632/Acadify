const express = require('express');
const User = require('../models/User');
const Publication = require('../models/Publication');
const { verifyToken, requireFaculty } = require('../middleware/auth');

const router = express.Router();

// Get faculty dashboard stats
router.get('/dashboard/stats', verifyToken, requireFaculty, async (req, res) => {
  try {
    const userId = req.user._id;

    // Get publication counts by status
    const statusCounts = await Publication.aggregate([
      { $match: { ownerId: userId } },
      { $group: { _id: '$verification.status', count: { $sum: 1 } } }
    ]);

    const statusMap = statusCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    // Get publication counts by type
    const typeCounts = await Publication.aggregate([
      { $match: { ownerId: userId } },
      { $group: { _id: '$type', count: { $sum: 1 } } }
    ]);

    const typeMap = typeCounts.reduce((acc, item) => {
      acc[item._id] = item.count;
      return acc;
    }, {});

    // Get recent publications
    const recentPublications = await Publication.find({ ownerId: userId })
      .sort({ createdAt: -1 })
      .limit(5)
      .select('type meta.title verification.status createdAt');

    // Calculate success rate
    const totalSubmitted = (statusMap.auto_approved || 0) + 
                          (statusMap.auto_rejected || 0) + 
                          (statusMap.sent_to_iqac || 0) + 
                          (statusMap.iqac_approved || 0) + 
                          (statusMap.iqac_rejected || 0);
    
    const approved = (statusMap.iqac_approved || 0);
    const successRate = totalSubmitted > 0 ? Math.round((approved / totalSubmitted) * 100) : 0;

    res.json({
      success: true,
      stats: {
        total: Object.values(statusMap).reduce((sum, count) => sum + count, 0),
        draft: statusMap.draft || 0,
        pending: (statusMap.sent_to_iqac || 0),
        approved: statusMap.iqac_approved || 0,
        rejected: (statusMap.auto_rejected || 0) + (statusMap.iqac_rejected || 0),
        successRate,
        byType: {
          journal: typeMap.journal || 0,
          conference: typeMap.conference || 0,
          book: typeMap.book || 0
        }
      },
      recentPublications
    });

  } catch (error) {
    console.error('Faculty dashboard stats error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch dashboard statistics'
    });
  }
});

// Get faculty profile with department info
router.get('/profile', verifyToken, requireFaculty, async (req, res) => {
  try {
    const userId = req.user._id;

    // Get user with publication counts
    const user = await User.findById(userId).select('-passwordHash');
    
    // Get publication statistics
    const publicationStats = await Publication.aggregate([
      { $match: { ownerId: userId } },
      {
        $group: {
          _id: null,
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
      }
    ]);

    const stats = publicationStats[0] || { total: 0, approved: 0, pending: 0 };

    res.json({
      success: true,
      profile: {
        ...user.toJSON(),
        publicationStats: stats
      }
    });

  } catch (error) {
    console.error('Faculty profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch profile'
    });
  }
});

// Update faculty profile
router.put('/profile', verifyToken, requireFaculty, async (req, res) => {
  try {
    const userId = req.user._id;
    const { department, isHod } = req.body;

    // Validate department
    const validDepartments = ['CSE', 'IoT', 'CSBS', 'DS', 'ECE', 'AECE', 'EE', 'ME', 'CH', 'CE'];
    if (department && !validDepartments.includes(department)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid department'
      });
    }

    // Update user
    const updateData = {};
    if (department) updateData.department = department;
    if (typeof isHod === 'boolean') updateData.isHod = isHod;

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    ).select('-passwordHash');

    res.json({
      success: true,
      message: 'Profile updated successfully',
      profile: updatedUser
    });

  } catch (error) {
    console.error('Faculty profile update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update profile'
    });
  }
});

// Get department colleagues (for collaboration)
router.get('/colleagues', verifyToken, requireFaculty, async (req, res) => {
  try {
    const department = req.user.department;

    // Get other faculty in same department
    const colleagues = await User.find({
      department,
      role: 'faculty',
      _id: { $ne: req.user._id },
      isActive: true
    })
    .select('name initials isHod')
    .sort({ name: 1 });

    res.json({
      success: true,
      colleagues
    });

  } catch (error) {
    console.error('Colleagues fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch colleagues'
    });
  }
});

module.exports = router;