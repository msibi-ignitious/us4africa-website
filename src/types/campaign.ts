
export type CampaignStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Campaign {
  id: string;
  title: string;
  slug: string;
  shortDescription: string | null;
  description: string;
  imageUrl: string | null;
  goalAmount: string;
  raisedAmount: string;
  progressPercent: number;
  currency: string;
  isFeatured: boolean;
  status?: CampaignStatus;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  publishedAt: string | null;
}

export interface CampaignListResponse {
  campaigns: Campaign[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CampaignDetailResponse {
  campaign: Campaign;
}
