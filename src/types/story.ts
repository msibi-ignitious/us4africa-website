export type StoryStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface Story {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  imageUrl: string | null;
  date: string;
  readTime: string | null;
  featured: boolean;
  introduction: string | null;
  paragraphs: string[];
  status: StoryStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoryListResponse {
  stories: Story[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface StoryDetailResponse {
  story: Story;
}