const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { validateRegistration, validateLogin } = require('../middleware/validation');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

// Register new user
router.post('/register', validateRegistration, async (req, res) => {
  try {
    const { name, email, password, confirmPassword, role, initials, isHod = false } = req.body;
    
    // Check if passwords match (additional check, though frontend should handle this too)
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'User with this email already exists'
      });
    }

    // Check for duplicate initials
    const existingInitials = await User.findOne({ 
      initials: initials.toUpperCase()
    });
    if (existingInitials) {
      return res.status(400).json({
        success: false,
        message: 'These initials are already in use. Please choose different initials.'
      });
    }

    // Check if passwords match (additional check, though frontend should handle this too)
    if (password !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: 'Passwords do not match'
      });
    }

    // Create new user
    const userData = {
      name: name.trim(),
      email: email.toLowerCase(),
      passwordHash: password, // Will be hashed by pre-save middleware
      role,
      initials: initials.toUpperCase(),
      isHod: role === 'faculty' ? (isHod || false) : false // Only set isHod for faculty, force false for IQAC
    };
    
    console.log('Creating user with data:', JSON.stringify(userData, null, 2));

    const user = new User(userData);
    
    console.log('Creating user:', { 
      name: user.name, 
      email: user.email, 
      role: user.role,
      initials: user.initials,
      isHod: user.isHod
    });

    await user.save();

    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: user._id, 
        role: user.role,
        department: user.department 
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    // Set secure HTTP-only cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    // Create user object without password hash
    const userResponse = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      initials: user.initials,
      isHod: user.isHod
    };

    console.log('Registration successful:', userResponse);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: {
        token,
        user: userResponse
      }
    });

  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed. Please try again.'
    });
  }
});

// Login user
router.post('/login', validateLogin, async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user by email
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      console.log(`Login failed: No user found with email ${email}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Check if account is active
    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact administrator.'
      });
    }

    // Verify password
    console.log(`Verifying password for user: ${user.email}`);
    console.log(`Stored password hash: ${user.passwordHash ? 'exists' : 'missing'}`);
    
    const isPasswordValid = await user.comparePassword(password);
    if (!isPasswordValid) {
      console.log(`Invalid password for user: ${user.email}`);
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password'
      });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    // Generate JWT token
    const token = jwt.sign(
      { 
        userId: user._id, 
        role: user.role,
        department: user.department 
      },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );

    // Set secure HTTP-only cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    // Create user object without password hash
    const userResponse = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      initials: user.initials,
      isHod: user.isHod,
      lastLogin: user.lastLogin
    };

    console.log('Login successful:', userResponse);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        token,
        user: userResponse
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed. Please try again.'
    });
  }
});

// Logout user
router.post('/logout', (req, res) => {
  try {
    // Clear the token cookie
    res.clearCookie('token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict'
    });

    res.json({
      success: true,
      message: 'Logout successful'
    });

  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({
      success: false,
      message: 'Logout failed'
    });
  }
});

// Get current user profile
router.get('/profile', verifyToken, async (req, res) => {
  try {
    res.json({
      success: true,
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        department: req.user.department,
        initials: req.user.initials,
        isHod: req.user.isHod,
        lastLogin: req.user.lastLogin,
        createdAt: req.user.createdAt
      }
    });

  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch profile'
    });
  }
});

// Update user profile
router.put('/profile', verifyToken, async (req, res) => {
  try {
    const { name, department, initials, isHod } = req.body;
    const userId = req.user._id;

    // Validate inputs
    if (name && (name.length < 2 || name.length > 100)) {
      return res.status(400).json({
        success: false,
        message: 'Name must be between 2 and 100 characters'
      });
    }

    if (department && !['CSE', 'IoT', 'CSBS', 'DS', 'ECE', 'AECE', 'EE', 'ME', 'CH', 'CE'].includes(department)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid department'
      });
    }

    if (initials && (initials.length < 1 || initials.length > 10)) {
      return res.status(400).json({
        success: false,
        message: 'Initials must be between 1 and 10 characters'
      });
    }

    // Check for duplicate initials if updating
    if (initials && (initials.toUpperCase() !== req.user.initials || department !== req.user.department)) {
      const existingInitials = await User.findOne({ 
        initials: initials.toUpperCase(), 
        department: department || req.user.department,
        _id: { $ne: userId }
      });
      
      if (existingInitials) {
        return res.status(400).json({
          success: false,
          message: 'Faculty initials already exist in this department'
        });
      }
    }

    // Update user
    const updateData = {};
    if (name) updateData.name = name.trim();
    if (department) updateData.department = department;
    if (initials) updateData.initials = initials.toUpperCase();
    if (typeof isHod === 'boolean') updateData.isHod = isHod;

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      updateData,
      { new: true, runValidators: true }
    );

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        department: updatedUser.department,
        initials: updatedUser.initials,
        isHod: updatedUser.isHod
      }
    });

  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update profile'
    });
  }
});

// Verify token endpoint
router.get('/verify', verifyToken, (req, res) => {
  res.json({
    success: true,
    message: 'Token is valid',
    user: {
      id: req.user._id,
      role: req.user.role,
      department: req.user.department
    }
  });
});

module.exports = router;