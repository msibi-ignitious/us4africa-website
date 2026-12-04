
import { createRequire } from 'node:module';
import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';

import multer from 'multer';
import mammoth from 'mammoth';
//import pdfParse from 'pdf-parse';

const router = Router();
const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse');

// =====================================================
// STORY DOCUMENT UPLOAD CONFIGURATION
// =====================================================

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1
  },
  fileFilter: (req, file, callback) => {
    const allowedTypes = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ];

    if (!allowedTypes.includes(file.mimetype)) {
      return callback(
        new Error('Only Word (.docx) and PDF (.pdf) files are allowed.')
      );
    }

    callback(null, true);
  }
});

function handleDocumentUpload(req, res, next) {
  upload.single('document')(req, res, error => {
    if (error) {
      return res.status(400).json({
        error: error.code === 'LIMIT_FILE_SIZE'
          ? 'Document exceeds the 5 MB upload limit.'
          : error.message
      });
    }

    next();
  });
}

const storyStatus = z.enum([
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED'
]);

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20)
});

const slugSchema = z.string()
  .min(1)
  .max(150)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid story slug.');

function slugify(value) {
  return value
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 150)
    .replace(/-+$/g, '');
}

const storyFields = {
  title: z.string().trim().min(3).max(200),
  slug: slugSchema.optional(),
  category: z.string().trim().min(2).max(100),
  excerpt: z.string().trim().min(10).max(500),
  imageUrl: z.string().url().max(2048).nullable().optional(),
  date: z.coerce.date().optional(),
  readTime: z.string().trim().max(50).nullable().optional(),
  featured: z.boolean().default(false),
  introduction: z.string().trim().max(5000).nullable().optional(),
  paragraphs: z.array(z.string().trim().min(1).max(10000)).max(100).default([])
};

const createStorySchema = z.object(storyFields);

const updateStorySchema = z.object({
  title: storyFields.title.optional(),
  slug: storyFields.slug,
  category: storyFields.category.optional(),
  excerpt: storyFields.excerpt.optional(),
  imageUrl: storyFields.imageUrl,
  date: storyFields.date,
  readTime: storyFields.readTime,
  featured: z.boolean().optional(),
  introduction: storyFields.introduction,
  paragraphs: z.array(z.string().trim().min(1).max(10000)).max(100).optional()
}).refine(
  data => Object.keys(data).length > 0,
  'At least one field must be provided.'
);

function handleStoryError(error, res, message) {
  console.error(message, error);

  if (error.code === 'P2002') {
    return res.status(409).json({
      error: 'A story with this slug already exists.'
    });
  }

  if (error.code === 'P2025') {
    return res.status(404).json({
      error: 'Story not found.'
    });
  }

  return res.status(500).json({
    error: message
  });
}

// =====================================================
// DOCUMENT EXTRACTION ENDPOINT
// =====================================================

// POST /api/stories/extract-document
// Extract story details from a Word or PDF document.
router.post(
  '/extract-document',
  requireAdmin,
  handleDocumentUpload,
  async (req, res) => {
    if (!req.file) {
      return res.status(400).json({
        error: 'Please select a document to upload.'
      });
    }

    try {
      const buffer = req.file.buffer;
      const filename = req.file.originalname.toLowerCase();

      let extractedText = '';

      if (filename.endsWith('.pdf')) {
        if (buffer.subarray(0, 5).toString() !== '%PDF-') {
          return res.status(400).json({
            error: 'The uploaded file is not a valid PDF.'
          });
        }

        const result = await pdfParse(buffer);
        extractedText = result.text;
      } else if (filename.endsWith('.docx')) {
        if (buffer.subarray(0, 2).toString() !== 'PK') {
          return res.status(400).json({
            error: 'The uploaded file is not a valid Word document.'
          });
        }

        const result = await mammoth.extractRawText({ buffer });
        extractedText = result.value;
      } else {
        return res.status(400).json({
          error: 'Only DOCX and PDF documents are supported.'
        });
      }

      extractedText = extractedText
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      if (!extractedText || extractedText.length < 30) {
        return res.status(422).json({
          error: 'The document does not contain enough readable text.'
        });
      }

      if (extractedText.length > 100000) {
        return res.status(422).json({
          error: 'The document contains too much text.'
        });
      }

      const blocks = extractedText
        .split(/\n\s*\n/)
        .map(block => block.trim())
        .filter(Boolean);

      if (
        blocks.length > 100 ||
        blocks.some(block => block.length > 10000)
      ) {
        return res.status(422).json({
          error: 'The document has too many or excessively long paragraphs.'
        });
      }

      const lines = extractedText
        .split('\n')
        .map(line => line.trim())
        .filter(Boolean);

      const title = lines[0].slice(0, 200);

      const storyBlocks = [...blocks];

      if (storyBlocks.length > 0 && storyBlocks[0].startsWith(lines[0])) {
        storyBlocks[0] = storyBlocks[0]
          .slice(lines[0].length)
          .trim();
      }

      const contentBlocks = storyBlocks.filter(Boolean);

      if (contentBlocks.length === 0) {
        return res.status(422).json({
          error: 'No story content could be extracted.'
        });
      }

      const introduction = contentBlocks[0];
      const paragraphs = contentBlocks.slice(1);

      const excerptSource = contentBlocks.join(' ');

      const excerpt = excerptSource.length > 450
        ? excerptSource.slice(0, 447).trim() + '...'
        : excerptSource;

      const categoryRules = [
        {
          keywords: ['children', 'child', 'kids', 'school'],
          category: 'Children Outreach'
        },
        {
          keywords: ['youth', 'young people', 'discipleship'],
          category: 'Youth'
        },
        {
          keywords: ['leadership', 'leader', 'mentorship'],
          category: 'Leadership Development'
        },
        {
          keywords: ['community', 'families', 'development'],
          category: 'Community Development'
        }
      ];

      const lowerText = extractedText.toLowerCase();

      const matchedCategory = categoryRules.find(rule =>
        rule.keywords.some(keyword => lowerText.includes(keyword))
      );

      const wordCount = extractedText.split(/\s+/).length;
      const readTime = `${Math.max(1, Math.ceil(wordCount / 200))} min read`;

      return res.json({
        message: 'Document extracted successfully.',
        story: {
          title,
          category: matchedCategory
            ? matchedCategory.category
            : 'Community Development',
          excerpt,
          date: new Date().toISOString(),
          readTime,
          introduction,
          paragraphs
        }
      });

    } catch (error) {
      console.error('Story document extraction failed:', error);

      return res.status(422).json({
        error: 'Unable to extract the document. Please check that it is a valid, readable Word or PDF file.'
      });
    }
  }
);


// =====================================================
// ADMIN ENDPOINTS
// Keep these before the public /:slug route.
// =====================================================

// GET /api/stories/admin/all
// List all stories, including drafts and archived stories.
router.get('/admin/all', requireAdmin, async (req, res) => {
  const parsedPagination = paginationSchema.safeParse(req.query);

  if (!parsedPagination.success) {
    return res.status(400).json({
      error: 'Invalid pagination parameters.'
    });
  }

  const status = req.query.status;

  if (status !== undefined && !storyStatus.safeParse(status).success) {
    return res.status(400).json({
      error: 'Invalid story status.'
    });
  }

  const { page, limit } = parsedPagination.data;
  const where = status ? { status } : {};

  try {
    const [stories, total] = await prisma.$transaction([
      prisma.story.findMany({
        where,
        orderBy: [
          { date: 'desc' },
          { createdAt: 'desc' }
        ],
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.story.count({ where })
    ]);

    return res.json({
      stories,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to retrieve stories.'
    );
  }
});


// POST /api/stories
// Create a new story as a draft.
router.post('/', requireAdmin, async (req, res) => {
  const parsed = createStorySchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid story information.',
      details: parsed.error.flatten()
    });
  }

  const data = parsed.data;
  const slug = data.slug || slugify(data.title);

  if (!slug) {
    return res.status(400).json({
      error: 'Unable to generate a story slug.'
    });
  }

  try {
    const story = await prisma.story.create({
      data: {
        ...data,
        slug,
        status: 'DRAFT'
      }
    });

    return res.status(201).json({
      message: 'Story created successfully as a draft.',
      story
    });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to create story.'
    );
  }
});


// PUT /api/stories/:id
// Update an existing story.
router.put('/:id', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);
  const parsed = updateStorySchema.safeParse(req.body);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid story ID.'
    });
  }

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid story information.',
      details: parsed.error.flatten()
    });
  }

  const data = parsed.data;

  try {
    const story = await prisma.story.update({
      where: { id: parsedId.data },
      data
    });

    return res.json({
      message: 'Story updated successfully.',
      story
    });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to update story.'
    );
  }
});


// PATCH /api/stories/:id/publish
// Publish a story.
router.patch('/:id/publish', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid story ID.'
    });
  }

  try {
    const story = await prisma.story.findUnique({
      where: { id: parsedId.data }
    });

    if (!story) {
      return res.status(404).json({
        error: 'Story not found.'
      });
    }

    if (story.status === 'ARCHIVED') {
      return res.status(409).json({
        error: 'Archived stories must be restored before publishing.'
      });
    }

    if (!story.title || !story.slug || !story.category || !story.excerpt) {
      return res.status(400).json({
        error: 'Complete the story information before publishing.'
      });
    }

    const updated = await prisma.story.update({
      where: { id: story.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: story.publishedAt || new Date()
      }
    });

    return res.json({
      message: 'Story published successfully.',
      story: updated
    });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to publish story.'
    );
  }
});


// PATCH /api/stories/:id/archive
// Archive a story.
router.patch('/:id/archive', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid story ID.'
    });
  }

  try {
    const story = await prisma.story.update({
      where: { id: parsedId.data },
      data: {
        status: 'ARCHIVED'
      }
    });

    return res.json({
      message: 'Story archived successfully.',
      story
    });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to archive story.'
    );
  }
});


// DELETE /api/stories/:id
// Permanently delete a story.
router.delete('/:id', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid story ID.'
    });
  }

  try {
    await prisma.story.delete({
      where: { id: parsedId.data }
    });

    return res.json({
      message: 'Story deleted successfully.'
    });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to delete story.'
    );
  }
});


// =====================================================
// PUBLIC ENDPOINTS
// =====================================================

// GET /api/stories
// Return published stories, newest first.
router.get('/', async (req, res) => {
  const parsed = paginationSchema.safeParse(req.query);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid pagination parameters.'
    });
  }

  const { page, limit } = parsed.data;

  try {
    const where = {
      status: 'PUBLISHED'
    };

    const [stories, total] = await prisma.$transaction([
      prisma.story.findMany({
        where,
        orderBy: [
          { date: 'desc' },
          { createdAt: 'desc' }
        ],
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.story.count({ where })
    ]);

    return res.json({
      stories,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to retrieve stories.'
    );
  }
});


// GET /api/stories/:slug
// Return an individual published story.
router.get('/:slug', async (req, res) => {
  const parsedSlug = slugSchema.safeParse(req.params.slug);

  if (!parsedSlug.success) {
    return res.status(400).json({
      error: 'Invalid story slug.'
    });
  }

  try {
    const story = await prisma.story.findFirst({
      where: {
        slug: parsedSlug.data,
        status: 'PUBLISHED'
      }
    });

    if (!story) {
      return res.status(404).json({
        error: 'Story not found.'
      });
    }

    return res.json({ story });
  } catch (error) {
    return handleStoryError(
      error,
      res,
      'Unable to retrieve story.'
    );
  }
});

export default router;
