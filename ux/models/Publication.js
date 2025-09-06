const mongoose = require('mongoose');

const publicationSchema = new mongoose.Schema({
  ownerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Owner ID is required']
  },
  type: {
    type: String,
    required: [true, 'Publication type is required'],
    enum: {
      values: ['journal', 'conference', 'book'],
      message: 'Type must be journal, conference, or book'
    }
  },
  meta: {
    authors: {
      type: [String],
      required: [true, 'Authors are required'],
      validate: {
        validator: function(v) {
          return v && v.length > 0;
        },
        message: 'At least one author is required'
      }
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [500, 'Title cannot exceed 500 characters']
    },
    // Journal specific fields
    journalNumber: {
      type: String,
      trim: true,
      required: function() {
        return this.type === 'journal';
      }
    },
    // Conference specific fields
    conferenceName: {
      type: String,
      trim: true,
      required: function() {
        return this.type === 'conference';
      }
    },
    // Book specific fields
    bookVolume: {
      type: String,
      trim: true,
      required: function() {
        return this.type === 'book';
      }
    },
    // Common optional field
    doiUrl: {
      type: String,
      trim: true,
      validate: {
        validator: function(v) {
          if (!v) return true; // Optional field
          return /^https?:\/\/.+/.test(v);
        },
        message: 'DOI URL must be a valid URL'
      }
    }
  },
  verification: {
    score: {
      type: Number,
      default: 0,
      min: 0,
      max: 100
    },
    status: {
      type: String,
      enum: ['draft', 'auto_rejected', 'auto_approved', 'sent_to_iqac', 'iqac_approved', 'iqac_rejected'],
      default: 'draft'
    },
    details: {
      type: String,
      default: ''
    },
    verifiedAt: {
      type: Date,
      default: null
    }
  },
  iqacReview: {
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    comments: {
      type: String,
      default: ''
    },
    action: {
      type: String,
      enum: ['approved', 'rejected', 'pending'],
      default: 'pending'
    }
  },
  isInMasterDb: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Indexes for better query performance
publicationSchema.index({ ownerId: 1, 'verification.status': 1 });
publicationSchema.index({ 'verification.status': 1, isInMasterDb: 1 });
publicationSchema.index({ createdAt: -1 });

// Virtual for getting owner details
publicationSchema.virtual('owner', {
  ref: 'User',
  localField: 'ownerId',
  foreignField: '_id',
  justOne: true
});

// Virtual for getting reviewer details
publicationSchema.virtual('reviewer', {
  ref: 'User',
  localField: 'iqacReview.reviewedBy',
  foreignField: '_id',
  justOne: true
});

// Ensure virtual fields are serialized
publicationSchema.set('toJSON', { virtuals: true });
publicationSchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('Publication', publicationSchema);