
import { Router } from 'express';
import { z } from 'zod';

import { prisma } from '../db.js';
import { requireAdmin } from '../middleware/auth.js';

const router = Router();

const campaignStatus = z.enum([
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
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Invalid campaign slug.');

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

const campaignFields = {
  title: z.string().trim().min(3).max(200),
  slug: slugSchema.optional(),
  shortDescription: z.string().trim().max(300).nullable().optional(),
  description: z.string().trim().min(10).max(20000),
  imageUrl: z.string().url().max(2048).nullable().optional(),
  goalAmount: z.coerce.number().positive().max(9999999999.99),
  currency: z.string().regex(/^[A-Z]{3}$/).default('USD'),
  isFeatured: z.boolean().default(false),
  startDate: z.coerce.date().nullable().optional(),
  endDate: z.coerce.date().nullable().optional()
};

const createCampaignSchema = z.object(campaignFields);

const updateCampaignSchema = z.object({
  title: campaignFields.title.optional(),
  slug: campaignFields.slug,
  shortDescription: campaignFields.shortDescription,
  description: campaignFields.description.optional(),
  imageUrl: campaignFields.imageUrl,
  goalAmount: campaignFields.goalAmount.optional(),
  currency: z.string().regex(/^[A-Z]{3}$/).optional(),
  isFeatured: z.boolean().optional(),
  startDate: campaignFields.startDate,
  endDate: campaignFields.endDate
}).refine(
  data => Object.keys(data).length > 0,
  'At least one field must be provided.'
);

function validateCampaignDates(startDate, endDate) {
  if (startDate && endDate && startDate > endDate) {
    return false;
  }

  return true;
}

function handleCampaignError(error, res, message) {
  console.error(message, error);

  if (error.code === 'P2002') {
    return res.status(409).json({
      error: 'A campaign with this slug already exists.'
    });
  }

  if (error.code === 'P2025') {
    return res.status(404).json({
      error: 'Campaign not found.'
    });
  }

  return res.status(500).json({
    error: message
  });
}

// Calculate fundraising progress from PAID donations.
// The campaign currency is used for all donations linked to it.
async function addFundraisingProgress(campaigns) {
  if (!campaigns.length) return [];

  const campaignIds = campaigns.map(campaign => campaign.id);

  const totals = await prisma.donation.groupBy({
    by: ['campaignId'],
    where: {
      campaignId: { in: campaignIds },
      status: 'PAID'
    },
    _sum: {
      amount: true
    }
  });

  const totalsMap = new Map(
    totals.map(item => [
      item.campaignId,
      item._sum.amount?.toString() || '0.00'
    ])
  );

  return campaigns.map(campaign => {
    const raisedAmount = totalsMap.get(campaign.id) || '0.00';
    const raised = Number(raisedAmount);
    const goal = Number(campaign.goalAmount);

    return {
      ...campaign,
      goalAmount: campaign.goalAmount.toString(),
      raisedAmount,
      progressPercent: Math.min(
        100,
        Number(((raised / goal) * 100).toFixed(1))
      )
    };
  });
}


// =====================================================
// PUBLIC ENDPOINTS
// =====================================================

// GET /api/campaigns
// Return published campaigns, newest first.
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

    const [campaigns, total] = await prisma.$transaction([
      prisma.campaign.findMany({
        where,
        orderBy: {
          createdAt: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.campaign.count({ where })
    ]);

    const results = await addFundraisingProgress(campaigns);

    return res.json({
      campaigns: results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to retrieve campaigns.'
    );
  }
});


// GET /api/campaigns/:slug
// Return an individual published campaign.
router.get('/:slug', async (req, res) => {
  const parsedSlug = slugSchema.safeParse(req.params.slug);

  if (!parsedSlug.success) {
    return res.status(400).json({
      error: 'Invalid campaign slug.'
    });
  }

  try {
    const campaign = await prisma.campaign.findFirst({
      where: {
        slug: parsedSlug.data,
        status: 'PUBLISHED'
      }
    });

    if (!campaign) {
      return res.status(404).json({
        error: 'Campaign not found.'
      });
    }

    const [result] = await addFundraisingProgress([campaign]);

    return res.json({ campaign: result });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to retrieve campaign.'
    );
  }
});


// =====================================================
// ADMIN ENDPOINTS
// All routes below require administrator authentication.
// =====================================================

// GET /api/campaigns/admin/all
// List all campaigns, including drafts and archived campaigns.
router.get('/admin/all', requireAdmin, async (req, res) => {
  const parsedPagination = paginationSchema.safeParse(req.query);

  if (!parsedPagination.success) {
    return res.status(400).json({
      error: 'Invalid pagination parameters.'
    });
  }

  const status = req.query.status;

  if (status !== undefined && !campaignStatus.safeParse(status).success) {
    return res.status(400).json({
      error: 'Invalid campaign status.'
    });
  }

  const { page, limit } = parsedPagination.data;

  const where = status ? { status } : {};

  try {
    const [campaigns, total] = await prisma.$transaction([
      prisma.campaign.findMany({
        where,
        orderBy: {
          createdAt: 'desc'
        },
        skip: (page - 1) * limit,
        take: limit
      }),
      prisma.campaign.count({ where })
    ]);

    const results = await addFundraisingProgress(campaigns);

    return res.json({
      campaigns: results,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to retrieve campaigns.'
    );
  }
});


// POST /api/campaigns
// Create a new campaign as a draft.
router.post('/', requireAdmin, async (req, res) => {
  const parsed = createCampaignSchema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid campaign information.',
      details: parsed.error.flatten()
    });
  }

  const data = parsed.data;

  const slug = data.slug || slugify(data.title);

  if (!slug) {
    return res.status(400).json({
      error: 'Unable to generate a campaign slug.'
    });
  }

  if (!validateCampaignDates(data.startDate, data.endDate)) {
    return res.status(400).json({
      error: 'Campaign end date cannot be earlier than its start date.'
    });
  }

  try {
    const campaign = await prisma.campaign.create({
      data: {
        title: data.title,
        slug,
        shortDescription: data.shortDescription,
        description: data.description,
        imageUrl: data.imageUrl,
        goalAmount: data.goalAmount,
        currency: data.currency,
        isFeatured: data.isFeatured,
        startDate: data.startDate,
        endDate: data.endDate,
        status: 'DRAFT'
      }
    });

    return res.status(201).json({
      message: 'Campaign created successfully as a draft.',
      campaign
    });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to create campaign.'
    );
  }
});


// PUT /api/campaigns/:id
// Update an existing campaign.
router.put('/:id', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);
  const parsed = updateCampaignSchema.safeParse(req.body);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid campaign ID.'
    });
  }

  if (!parsed.success) {
    return res.status(400).json({
      error: 'Invalid campaign information.',
      details: parsed.error.flatten()
    });
  }

  const data = parsed.data;

  if (data.slug) {
    data.slug = data.slug;
  }

  try {
    const existing = await prisma.campaign.findUnique({
      where: { id: parsedId.data }
    });

    if (!existing) {
      return res.status(404).json({
        error: 'Campaign not found.'
      });
    }

    const startDate = data.startDate !== undefined
      ? data.startDate
      : existing.startDate;

    const endDate = data.endDate !== undefined
      ? data.endDate
      : existing.endDate;

    if (!validateCampaignDates(startDate, endDate)) {
      return res.status(400).json({
        error: 'Campaign end date cannot be earlier than its start date.'
      });
    }

    const campaign = await prisma.campaign.update({
      where: { id: parsedId.data },
      data
    });

    return res.json({
      message: 'Campaign updated successfully.',
      campaign
    });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to update campaign.'
    );
  }
});


// PATCH /api/campaigns/:id/publish
// Publish a campaign.
router.patch('/:id/publish', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid campaign ID.'
    });
  }

  try {
    const campaign = await prisma.campaign.findUnique({
      where: { id: parsedId.data }
    });

    if (!campaign) {
      return res.status(404).json({
        error: 'Campaign not found.'
      });
    }

    if (campaign.status === 'ARCHIVED') {
      return res.status(409).json({
        error: 'Archived campaigns must be restored before publishing.'
      });
    }

    if (!campaign.description || !campaign.title || !campaign.slug) {
      return res.status(400).json({
        error: 'Complete the campaign information before publishing.'
      });
    }

    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: 'PUBLISHED',
        publishedAt: campaign.publishedAt || new Date()
      }
    });

    return res.json({
      message: 'Campaign published successfully.',
      campaign: updated
    });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to publish campaign.'
    );
  }
});


// PATCH /api/campaigns/:id/archive
// Archive a campaign.
router.patch('/:id/archive', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid campaign ID.'
    });
  }

  try {
    const campaign = await prisma.campaign.update({
      where: { id: parsedId.data },
      data: {
        status: 'ARCHIVED'
      }
    });

    return res.json({
      message: 'Campaign archived successfully.',
      campaign
    });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to archive campaign.'
    );
  }
});


// DELETE /api/campaigns/:id
// Permanently delete a campaign.
router.delete('/:id', requireAdmin, async (req, res) => {
  const parsedId = z.string().min(1).max(100).safeParse(req.params.id);

  if (!parsedId.success) {
    return res.status(400).json({
      error: 'Invalid campaign ID.'
    });
  }

  try {
    await prisma.campaign.delete({
      where: { id: parsedId.data }
    });

    return res.json({
      message: 'Campaign deleted successfully.'
    });
  } catch (error) {
    return handleCampaignError(
      error,
      res,
      'Unable to delete campaign.'
    );
  }
});

export default router;
