# Publication Management System Backend

A robust Node.js backend for managing academic publications with automated DOI verification and IQAC approval workflow.

## Features

- **JWT Authentication** with role-based access control
- **DOI Auto-Verification** using CrossRef API
- **Publication Management** with draft, submission, and approval workflow
- **IQAC Review System** with approve/reject functionality
- **Advanced Search & Filtering** for publications and faculty
- **CSV Export** for reports and analytics
- **Real-time Dashboard** statistics
- **Secure API** with rate limiting and validation

## Tech Stack

- **Node.js** with Express.js
- **MongoDB** with Mongoose ODM
- **JWT** for authentication
- **bcrypt** for password hashing
- **Joi** for input validation
- **CrossRef API** for DOI verification
- **CSV Writer** for report generation

## Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Set up environment variables:**
   ```bash
   cp .env.example .env
   ```
   Update the `.env` file with your MongoDB connection string and other configurations.

3. **Start MongoDB** (make sure MongoDB is running on your system)

4. **Run the server:**
   ```bash
   # Development mode
   npm run dev
   
   # Production mode
   npm start
   ```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/profile` - Get user profile
- `PUT /api/auth/profile` - Update user profile

### Faculty
- `GET /api/faculty/dashboard/stats` - Get dashboard statistics
- `GET /api/faculty/profile` - Get faculty profile
- `PUT /api/faculty/profile` - Update faculty profile
- `GET /api/faculty/colleagues` - Get department colleagues

### Publications
- `POST /api/publications` - Create publication draft
- `POST /api/publications/:id/submit` - Submit for verification
- `GET /api/publications/my` - Get faculty's publications
- `GET /api/publications/:id` - Get single publication
- `PUT /api/publications/:id` - Update publication
- `DELETE /api/publications/:id` - Delete publication

### IQAC
- `GET /api/iqac/search` - Search faculty by initials
- `GET /api/iqac/faculty/:id/publications` - Get faculty publications
- `GET /api/iqac/pending` - Get pending publications
- `POST /api/iqac/review/:id` - Review publication
- `GET /api/iqac/dashboard/stats` - Get IQAC dashboard stats
- `GET /api/iqac/reports/export` - Generate CSV reports
- `GET /api/iqac/reports/download/:filename` - Download reports

## Database Models

### User Model
- name, email, passwordHash
- role (faculty/iqac)
- department, initials, isHod
- timestamps and validation

### Publication Model
- ownerId (reference to User)
- type (journal/conference/book)
- meta (authors, title, venue details, DOI)
- verification (score, status, details)
- iqacReview (reviewer, comments, action)
- timestamps and indexes

## Workflow

1. **Faculty Registration** → JWT authentication
2. **Publication Creation** → Draft status
3. **DOI Verification** → Auto-approve/reject based on similarity score
4. **IQAC Review** → Manual approval for high-scoring publications
5. **Master Database** → Approved publications stored permanently
6. **Reports & Analytics** → CSV export with filtering options

## Security Features

- JWT tokens with secure HTTP-only cookies
- bcrypt password hashing (cost factor 12)
- Rate limiting (100 requests per 15 minutes)
- Input validation with Joi
- Role-based access control
- CORS protection
- Helmet security headers

## Environment Variables

```env
MONGODB_URI=mongodb://localhost:27017/publication_management
JWT_SECRET=your_super_secret_jwt_key
JWT_EXPIRES_IN=7d
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:3000
CROSSREF_API_URL=https://api.crossref.org/works
```

## Error Handling

Comprehensive error handling with:
- Custom error middleware
- Mongoose validation errors
- JWT token errors
- Database connection errors
- API rate limiting errors

## Testing

Run the server and test endpoints using tools like Postman or curl:

```bash
# Health check
curl http://localhost:5000/health

# Register user
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@test.com","password":"password123","confirmPassword":"password123","role":"faculty","department":"CSE","initials":"TU"}'
```