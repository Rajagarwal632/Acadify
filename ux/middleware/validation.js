const Joi = require('joi');

// User registration validation
const validateRegistration = (req, res, next) => {
  const schema = Joi.object({
    name: Joi.string().trim().min(2).max(100).required(),
    email: Joi.string().email().required(),
    password: Joi.string().min(6).max(50).required(),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required()
      .messages({ 'any.only': 'Passwords do not match' }),
    role: Joi.string().valid('faculty', 'iqac').required(),
    initials: Joi.string().trim().min(1).max(10).required()
      .pattern(/^[A-Z]{1,10}$/)
      .messages({ 'string.pattern.base': 'Initials must be 1-10 uppercase letters' }),
    isHod: Joi.when('role', {
      is: 'iqac',
      then: Joi.boolean().valid(false).default(false),
      otherwise: Joi.boolean().default(false)
    })
  });

  const { error } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      message: error.details[0].message
    });
  }

  next();
};

// User login validation
const validateLogin = (req, res, next) => {
  const schema = Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  });

  const { error } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      message: error.details[0].message
    });
  }

  next();
};

// Publication validation
const validatePublication = (req, res, next) => {
  const baseSchema = {
    type: Joi.string().valid('journal', 'conference', 'book').required(),
    meta: Joi.object({
      authors: Joi.array().items(Joi.string().trim().min(1)).min(1).required(),
      title: Joi.string().trim().min(1).max(500).required(),
      doiUrl: Joi.string().uri().allow('', null).optional()
    }).required()
  };

  // Add conditional validation based on publication type
  const { type } = req.body;
  
  if (type === 'journal') {
    baseSchema.meta = baseSchema.meta.keys({
      journalNumber: Joi.string().trim().min(1).required()
    });
  } else if (type === 'conference') {
    baseSchema.meta = baseSchema.meta.keys({
      conferenceName: Joi.string().trim().min(1).required()
    });
  } else if (type === 'book') {
    baseSchema.meta = baseSchema.meta.keys({
      bookVolume: Joi.string().trim().min(1).required()
    });
  }

  const schema = Joi.object(baseSchema);

  const { error } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      message: error.details[0].message
    });
  }

  next();
};

// IQAC review validation
const validateIqacReview = (req, res, next) => {
  const schema = Joi.object({
    action: Joi.string().valid('approved', 'rejected').required(),
    comments: Joi.string().allow('').max(1000).optional()
  });

  const { error } = schema.validate(req.body);
  if (error) {
    return res.status(400).json({
      success: false,
      message: error.details[0].message
    });
  }

  next();
};

module.exports = {
  validateRegistration,
  validateLogin,
  validatePublication,
  validateIqacReview
};