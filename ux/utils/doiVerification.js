const axios = require('axios');
const stringSimilarity = require('string-similarity');

class DOIVerificationService {
  constructor() {
    this.crossrefBaseUrl = process.env.CROSSREF_API_URL || 'https://api.crossref.org/works';
    this.timeoutMs = 10000; // 10 seconds timeout
  }

  // Main verification function
  async verifyPublication(publication) {
    try {
      const { meta, type } = publication;
      
      if (!meta.doiUrl) {
        return {
          score: 0,
          status: 'auto_rejected',
          details: 'No DOI provided for verification'
        };
      }

      // Extract DOI from URL
      const doi = this.extractDOI(meta.doiUrl);
      if (!doi) {
        return {
          score: 0,
          status: 'auto_rejected',
          details: 'Invalid DOI format'
        };
      }

      // Fetch metadata from CrossRef
      const crossrefData = await this.fetchCrossRefMetadata(doi);
      if (!crossrefData) {
        return {
          score: 0,
          status: 'auto_rejected',
          details: 'DOI not found in CrossRef database'
        };
      }

      // Calculate similarity score
      const score = this.calculateSimilarityScore(meta, crossrefData, type);
      
      // Determine status based on score
      const status = score >= 90 ? 'auto_approved' : 'auto_rejected';
      
      return {
        score: Math.round(score),
        status,
        details: this.generateVerificationDetails(score, crossrefData),
        verifiedAt: new Date()
      };

    } catch (error) {
      console.error('DOI Verification Error:', error);
      return {
        score: 0,
        status: 'auto_rejected',
        details: 'Verification failed due to technical error'
      };
    }
  }

  // Extract DOI from URL
  extractDOI(doiUrl) {
    try {
      // Common DOI patterns
      const patterns = [
        /doi\.org\/(.+)$/i,
        /dx\.doi\.org\/(.+)$/i,
        /^10\..+/i
      ];

      for (const pattern of patterns) {
        const match = doiUrl.match(pattern);
        if (match) {
          return match[1] || match[0];
        }
      }

      return null;
    } catch (error) {
      console.error('DOI extraction error:', error);
      return null;
    }
  }

  // Fetch metadata from CrossRef API
  async fetchCrossRefMetadata(doi) {
    try {
      const url = `${this.crossrefBaseUrl}/${encodeURIComponent(doi)}`;
      const response = await axios.get(url, {
        timeout: this.timeoutMs,
        headers: {
          'User-Agent': 'Publication-Management-System/1.0 (mailto:admin@example.com)'
        }
      });

      if (response.data && response.data.message) {
        return response.data.message;
      }

      return null;
    } catch (error) {
      console.error('CrossRef API error:', error);
      return null;
    }
  }

  // Calculate similarity score between submitted data and CrossRef data
  calculateSimilarityScore(submittedMeta, crossrefData, publicationType) {
    let totalScore = 0;
    let weights = {
      title: 40,
      authors: 30,
      venue: 30
    };

    // Title similarity
    const submittedTitle = this.normalizeString(submittedMeta.title);
    const crossrefTitle = this.normalizeString(crossrefData.title?.[0] || '');
    const titleSimilarity = stringSimilarity.compareTwoStrings(submittedTitle, crossrefTitle);
    totalScore += titleSimilarity * weights.title;

    // Authors similarity
    const authorSimilarity = this.calculateAuthorSimilarity(
      submittedMeta.authors,
      crossrefData.author || []
    );
    totalScore += authorSimilarity * weights.authors;

    // Venue similarity (journal/conference/book)
    const venueSimilarity = this.calculateVenueSimilarity(
      submittedMeta,
      crossrefData,
      publicationType
    );
    totalScore += venueSimilarity * weights.venue;

    return totalScore;
  }

  // Calculate author similarity
  calculateAuthorSimilarity(submittedAuthors, crossrefAuthors) {
    if (!submittedAuthors.length || !crossrefAuthors.length) {
      return 0;
    }

    const normalizedSubmitted = submittedAuthors.map(author => 
      this.normalizeString(author)
    );

    const normalizedCrossref = crossrefAuthors.map(author => {
      const given = author.given || '';
      const family = author.family || '';
      return this.normalizeString(`${given} ${family}`.trim());
    });

    let totalSimilarity = 0;
    let matches = 0;

    for (const submittedAuthor of normalizedSubmitted) {
      let bestMatch = 0;
      for (const crossrefAuthor of normalizedCrossref) {
        const similarity = stringSimilarity.compareTwoStrings(submittedAuthor, crossrefAuthor);
        bestMatch = Math.max(bestMatch, similarity);
      }
      if (bestMatch > 0.7) { // Consider it a match if similarity > 70%
        matches++;
        totalSimilarity += bestMatch;
      }
    }

    return matches > 0 ? totalSimilarity / normalizedSubmitted.length : 0;
  }

  // Calculate venue similarity (journal/conference/book)
  calculateVenueSimilarity(submittedMeta, crossrefData, publicationType) {
    let submittedVenue = '';
    let crossrefVenue = '';

    switch (publicationType) {
      case 'journal':
        submittedVenue = submittedMeta.journalNumber || '';
        crossrefVenue = crossrefData['container-title']?.[0] || '';
        break;
      case 'conference':
        submittedVenue = submittedMeta.conferenceName || '';
        crossrefVenue = crossrefData['container-title']?.[0] || crossrefData['event']?.name || '';
        break;
      case 'book':
        submittedVenue = submittedMeta.bookVolume || '';
        crossrefVenue = crossrefData['container-title']?.[0] || crossrefData.title?.[0] || '';
        break;
      default:
        return 0;
    }

    const normalizedSubmitted = this.normalizeString(submittedVenue);
    const normalizedCrossref = this.normalizeString(crossrefVenue);

    if (!normalizedSubmitted || !normalizedCrossref) {
      return 0;
    }

    return stringSimilarity.compareTwoStrings(normalizedSubmitted, normalizedCrossref);
  }

  // Normalize string for comparison
  normalizeString(str) {
    return str
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Generate verification details
  generateVerificationDetails(score, crossrefData) {
    const details = [`Verification Score: ${Math.round(score)}%`];
    
    if (crossrefData.title?.[0]) {
      details.push(`CrossRef Title: ${crossrefData.title[0]}`);
    }
    
    if (crossrefData['container-title']?.[0]) {
      details.push(`CrossRef Venue: ${crossrefData['container-title'][0]}`);
    }
    
    if (crossrefData.author && crossrefData.author.length > 0) {
      const authors = crossrefData.author.map(author => 
        `${author.given || ''} ${author.family || ''}`.trim()
      ).filter(name => name);
      details.push(`CrossRef Authors: ${authors.join(', ')}`);
    }

    return details.join(' | ');
  }
}

module.exports = new DOIVerificationService();