
import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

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
