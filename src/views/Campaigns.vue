
<template>
  <main class="campaigns-page">
    <section class="campaigns-hero">
      <div class="hero-content">
        <span class="eyebrow">BE PART OF THE CHANGE</span>
        <h1>Campaigns that <span>change lives.</span></h1>
        <p>
          Every campaign represents an opportunity to serve, empower and
          transform communities. Discover where your support can make a difference.
        </p>
      </div>
    </section>

    <section class="campaign-list section-container">
      <div class="section-heading">
        <div>
          <span class="eyebrow purple-text">MAKE AN IMPACT</span>
          <h2>Explore our campaigns</h2>
          <p>Discover the initiatives we're working on together.</p>
        </div>

        <span class="campaign-count" v-if="pagination.total">
          {{ pagination.total }} campaigns
        </span>
      </div>

      <div v-if="loading" class="status-message">
        Loading campaigns...
      </div>

      <div v-else-if="error" class="status-message error">
        <p>{{ error }}</p>
        <button
        class="retry-button"
        @click="loadCampaigns(pagination.page)"
        >
            Try again
        </button>
      </div>

      <div v-else-if="campaigns.length === 0" class="empty-state">
        <span class="empty-icon">♡</span>
        <h3>New campaigns are on the way.</h3>
        <p>
          We are preparing new opportunities to make a difference.
          Please check back soon.
        </p>
      </div>

      <template v-else>
        <div class="campaign-grid">
          <article
            v-for="campaign in campaigns"
            :key="campaign.id"
            class="campaign-card"
          >
            <div class="campaign-image">
              <img
                v-if="campaign.imageUrl"
                :src="campaign.imageUrl"
                :alt="campaign.title"
                loading="lazy"
              />

              <div v-else class="image-placeholder">
                <span>US4Africa</span>
              </div>

              <span v-if="campaign.isFeatured" class="featured-label">
                FEATURED
              </span>
            </div>

            <div class="campaign-body">
              <h3>{{ campaign.title }}</h3>

              <p class="campaign-description">
                {{ campaign.shortDescription || campaign.description }}
              </p>

              <div class="progress-info">
                <div>
                  <strong>{{ formatMoney(campaign.raisedAmount, campaign.currency) }}</strong>
                  <span> raised</span>
                </div>

                <span>{{ campaign.progressPercent }}%</span>
              </div>

              <div
                class="progress-track"
                role="progressbar"
                :aria-valuenow="campaign.progressPercent"
                aria-valuemin="0"
                aria-valuemax="100"
                :aria-label="`${campaign.title} fundraising progress`"
              >
                <div
                  class="progress-fill"
                  :style="{ width: `${campaign.progressPercent}%` }"
                ></div>
              </div>

              <div class="goal-info">
                <span>Goal</span>
                <strong>
                  {{ formatMoney(campaign.goalAmount, campaign.currency) }}
                </strong>
              </div>

              <div class="campaign-footer">
                <span v-if="campaign.endDate">
                  Ends {{ formatDate(campaign.endDate) }}
                </span>
                <span v-else>Support this initiative</span>

                <RouterLink
                  :to="{
                    name: 'campaign-detail',
                    params: { slug: campaign.slug }
                  }"
                  class="campaign-link"
                >
                  Learn more →
                </RouterLink>
              </div>
            </div>
          </article>
        </div>

        <div v-if="pagination.totalPages > 1" class="pagination">
          <button
            :disabled="pagination.page <= 1"
            @click="changePage(pagination.page - 1)"
          >
            ← Previous
          </button>

          <span>
            Page {{ pagination.page }} of {{ pagination.totalPages }}
          </span>

          <button
            :disabled="pagination.page >= pagination.totalPages"
            @click="changePage(pagination.page + 1)"
          >
            Next →
          </button>
        </div>
      </template>
    </section>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { publicApiRequest } from '../services/publicApi';
import type { Campaign, CampaignListResponse } from '../types/campaign';

const campaigns = ref<Campaign[]>([]);
const loading = ref(true);
const error = ref('');

const pagination = ref({
  page: 1,
  limit: 9,
  total: 0,
  totalPages: 0
});

function formatMoney(amount: string, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0
  }).format(Number(amount));
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).format(new Date(date));
}

async function loadCampaigns(page = pagination.value.page) {
  loading.value = true;
  error.value = '';

  try {
    const response = await publicApiRequest<CampaignListResponse>(
      `/campaigns?page=${page}&limit=${pagination.value.limit}`
    );

    campaigns.value = response.campaigns;
    pagination.value = response.pagination;
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'Unable to load campaigns.';
  } finally {
    loading.value = false;
  }
}

function changePage(page: number) {
  loadCampaigns(page);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

onMounted(() => loadCampaigns(1));
</script>

<style scoped>
.campaigns-page {
  --purple: #682d91;
  --purple-dark: #45205f;
  --red: #c62836;
  --ink: #25212a;
  --muted: #706b75;
  --line: #ece8ef;
  color: var(--ink);
  background: white;
}

.campaigns-hero {
  min-height: 310px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 65px 6%;
  text-align: center;
  background: #f8f4fb;
}

.hero-content {
  max-width: 760px;
}

.eyebrow {
  color: var(--red);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 2px;
}

.campaigns-hero h1 {
  margin: 18px 0;
  font-size: clamp(38px, 5vw, 58px);
  line-height: 1.1;
  letter-spacing: -2px;
  font-weight: 800;
}

.campaigns-hero h1 span {
  color: var(--purple);
}

.campaigns-hero p {
  max-width: 650px;
  margin: auto;
  color: var(--muted);
  line-height: 1.8;
  font-size: 15px;
}

.section-container {
  max-width: 1200px;
  width: 88%;
  margin: auto;
}

.campaign-list {
  padding: 75px 0 95px;
}

.section-heading {
  display: flex;
  justify-content: space-between;
  align-items: end;
  gap: 20px;
  margin-bottom: 35px;
}

.purple-text {
  color: var(--purple);
}

.section-heading h2 {
  font-size: clamp(29px, 3.5vw, 42px);
  font-weight: 800;
  margin: 12px 0;
}

.section-heading p {
  color: var(--muted);
  font-size: 14px;
}

.campaign-count {
  color: var(--purple);
  font-size: 13px;
  font-weight: 700;
}

.campaign-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 25px;
}

.campaign-card {
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 9px;
  background: white;
  transition: transform .2s, box-shadow .2s;
}

.campaign-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 15px 35px #29133d12;
}

.campaign-image {
  height: 225px;
  position: relative;
  background: #f1eaf5;
}

.campaign-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.image-placeholder {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--purple);
  font-weight: 800;
  letter-spacing: 2px;
  background: #f1eaf5;
}

.featured-label {
  position: absolute;
  top: 15px;
  left: 15px;
  padding: 7px 10px;
  color: white;
  background: var(--red);
  border-radius: 3px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1px;
}

.campaign-body {
  padding: 22px;
}

.campaign-body h3 {
  font-size: 20px;
  line-height: 1.35;
  margin-bottom: 10px;
}

.campaign-description {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.75;
  min-height: 68px;
  margin-bottom: 22px;
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.progress-info,
.goal-info {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}

.progress-info strong {
  color: var(--purple);
  font-size: 17px;
}

.progress-info > span {
  color: var(--red);
  font-weight: 800;
}

.progress-track {
  height: 7px;
  margin: 12px 0;
  overflow: hidden;
  border-radius: 20px;
  background: #eee8f1;
}

.progress-fill {
  height: 100%;
  background: var(--purple);
  border-radius: inherit;
}

.goal-info {
  color: var(--muted);
  margin-bottom: 20px;
}

.goal-info strong {
  color: var(--ink);
}

.campaign-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding-top: 17px;
  border-top: 1px solid var(--line);
  font-size: 11px;
  color: var(--muted);
}

.campaign-link {
  color: var(--purple);
  font-weight: 800;
  white-space: nowrap;
  text-decoration: none;
}

.campaign-link:hover {
  color: var(--red);
}

.status-message,
.empty-state {
  padding: 65px 20px;
  text-align: center;
  color: var(--muted);
  background: #faf8fc;
  border-radius: 8px;
}

.error {
  color: var(--red);
}

.retry-button {
  border: none;
  background: var(--purple);
  color: white;
  padding: 10px 18px;
  border-radius: 4px;
  cursor: pointer;
}

.empty-icon {
  font-size: 42px;
  color: var(--purple);
}

.empty-state h3 {
  color: var(--ink);
  margin: 15px 0;
}

.empty-state p {
  line-height: 1.7;
}

.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 25px;
  margin-top: 45px;
  font-size: 13px;
}

.pagination button {
  border: 1px solid #d8c8e3;
  color: var(--purple);
  background: white;
  padding: 10px 16px;
  border-radius: 4px;
  cursor: pointer;
}

.pagination button:disabled {
  opacity: .4;
  cursor: not-allowed;
}

@media (max-width: 900px) {
  .campaign-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .campaigns-hero {
    min-height: 280px;
    padding: 55px 22px;
  }

  .campaigns-hero h1 {
    font-size: 39px;
  }

  .section-container {
    width: 90%;
  }

  .campaign-list {
    padding: 55px 0 70px;
  }

  .section-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .campaign-grid {
    grid-template-columns: 1fr;
  }

  .campaign-image {
    height: 220px;
  }

  .pagination {
    gap: 10px;
    font-size: 11px;
  }

  .pagination button {
    padding: 9px 11px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .campaign-card {
    transition: none;
  }

  .campaign-card:hover {
    transform: none;
  }
}
</style>
