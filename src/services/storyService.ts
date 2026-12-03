import { publicApiRequest } from './publicApi';
import type {
  StoryListResponse,
  StoryDetailResponse
} from '../types/story';

export async function fetchStories(
  page = 1,
  limit = 20
): Promise<StoryListResponse> {
  return publicApiRequest<StoryListResponse>(
    `/stories?page=${page}&limit=${limit}`
  );
}

export async function fetchStory(
  slug: string
): Promise<StoryDetailResponse> {
  return publicApiRequest<StoryDetailResponse>(
    `/stories/${encodeURIComponent(slug)}`
  );
}