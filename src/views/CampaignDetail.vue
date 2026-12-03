
<template>
  <main class="campaign-detail-page">
    <div class="detail-container">
      <RouterLink to="/campaigns" class="back-link">
        ← Back to campaigns
      </RouterLink>

      <div v-if="loading" class="state-message">
        Loading campaign...
      </div>

      <div v-else-if="error" class="state-message error">
        {{ error }}
        <p>
          <RouterLink to="/campaigns">Return to campaigns</RouterLink>
        </p>
      </div>

      <article v-else-if="campaign" class="campaign-detail">
        <div class="detail-image">
          <img
            v-if="campaign.imageUrl"
            :src="campaign.imageUrl"
            :alt="campaign.title"
          />
          <div v-else class="image-placeholder">US4Africa</div>
        </div>

        <div class="detail-content">
          <span v-if="campaign.isFeatured" class="featured-label">
            FEATURED CAMPAIGN
          </span>

          <span class="eyebrow">OUR CAMPAIGNS</span>

          <h1>{{ campaign.title }}</h1>

          <p class="short-description" v-if="campaign.shortDescription">
            {{ campaign.shortDescription }}
          </p>

          <div class="fundraising-panel">
            <div class="fundraising-numbers">
              <div>
                <span>Raised so far</span>
                <strong>
                  {{ formatMoney(campaign.raisedAmount, campaign.currency) }}
                </strong>
              </div>

              <div class="goal-number">
                <span>Campaign goal</span>
                <strong>
                  {{ formatMoney(campaign.goalAmount, campaign.currency) }}
                </strong>
              </div>
            </div>

            <div class="progress-track">
              <div
                class="progress-fill"
                :style="{ width: `${campaign.progressPercent}%` }"
              ></div>
            </div>

            <div class="progress-caption">
              <strong>{{ campaign.progressPercent }}% funded</strong>
              <span>Thank you for making a difference.</span>
            </div>
          </div>

          <div class="detail-actions">
            <RouterLink to="/donate" class="donate-button">
              Donate Today →
            </RouterLink>

            <button type="button" class="share-button" @click="shareCampaign">
              <span aria-hidden="true">↗</span> Share campaign
            </button>
          </div>

          <div class="campaign-dates">
            <div v-if="campaign.startDate">
              <span>START DATE</span>
              <strong>{{ formatDate(campaign.startDate) }}</strong>
            </div>

            <div v-if="campaign.endDate">
              <span>END DATE</span>
              <strong>{{ formatDate(campaign.endDate) }}</strong>
            </div>
          </div>
        </div>

        <section class="description-section">
          <span class="eyebrow">THE STORY BEHIND THE CAMPAIGN</span>
          <h2>About this campaign</h2>
          <p class="full-description">{{ campaign.description }}</p>
        </section>
      </article>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { publicApiRequest } from '../services/publicApi';
import type { Campaign, CampaignDetailResponse } from '../types/campaign';

const route = useRoute();

const campaign = ref<Campaign | null>(null);
const loading = ref(true);
const error = ref('');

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
    month: 'long',
    year: 'numeric'
  }).format(new Date(date));
}

async function loadCampaign() {
  const slug = String(route.params.slug || '');

  loading.value = true;
  error.value = '';
  campaign.value = null;

  try {
    const response = await publicApiRequest<CampaignDetailResponse>(
      `/campaigns/${encodeURIComponent(slug)}`
    );

    campaign.value = response.campaign;
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'Unable to retrieve this campaign.';
  } finally {
    loading.value = false;
  }
}

async function shareCampaign() {
  const url = window.location.href;

  try {
    if (navigator.share) {
      await navigator.share({
        title: campaign.value?.title || 'US4Africa Campaign',
        text: campaign.value?.shortDescription || 'Support this campaign.',
        url
      });
    } else {
      await navigator.clipboard.writeText(url);
      alert('Campaign link copied!');
    }
  } catch (err) {
    if (err instanceof Error && err.name !== 'AbortError') {
      console.error('Unable to share campaign:', err);
    }
  }
}

watch(() => route.params.slug, loadCampaign);

onMounted(loadCampaign);
</script>

<style scoped>
.campaign-detail-page {
  --purple: #682d91;
  --purple-dark: #45205f;
  --red: #c62836;
  --ink: #25212a;
  --muted: #706b75;
  --line: #ece8ef;
  background: white;
  color: var(--ink);
  min-height: 70vh;
}

.detail-container {
  max-width: 1150px;
  width: 88%;
  margin: auto;
  padding: 45px 0 90px;
}

.back-link {
  display: inline-block;
  margin-bottom: 30px;
  color: var(--purple);
  font-size: 13px;
  font-weight: 700;
  text-decoration: none;
}

.campaign-detail {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 45px;
}

.detail-image {
  height: 480px;
  overflow: hidden;
  border-radius: 10px;
  background: #f1eaf5;
}

.detail-image img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.image-placeholder {
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--purple);
  font-weight: 800;
}

.featured-label {
  display: inline-block;
  padding: 6px 10px;
  background: var(--red);
  color: white;
  border-radius: 3px;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1px;
  margin-bottom: 16px;
}

.eyebrow {
  display: block;
  color: var(--purple);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 2px;
  margin-bottom: 12px;
}

.detail-content h1 {
  font-size: clamp(32px, 4vw, 45px);
  font-weight: 800;
  line-height: 1.15;
  margin-bottom: 17px;
}

.short-description {
  color: var(--muted);
  font-size: 15px;
  line-height: 1.8;
  margin-bottom: 28px;
}

.fundraising-panel {
  background: #faf8fc;
  padding: 22px;
  border: 1px solid var(--line);
  border-radius: 8px;
}

.fundraising-numbers {
  display: flex;
  justify-content: space-between;
  gap: 15px;
}

.fundraising-numbers span,
.campaign-dates span {
  display: block;
  color: var(--muted);
  font-size: 11px;
  margin-bottom: 7px;
}

.fundraising-numbers strong {
  display: block;
  color: var(--purple);
  font-size: 19px;
}

.goal-number {
  text-align: right;
}

.goal-number strong {
  color: var(--ink);
}

.progress-track {
  height: 9px;
  background: #e8deee;
  border-radius: 20px;
  overflow: hidden;
  margin: 20px 0 12px;
}

.progress-fill {
  height: 100%;
  background: var(--purple);
  border-radius: inherit;
}

.progress-caption {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 11px;
  color: var(--muted);
}

.progress-caption strong {
  color: var(--red);
}

.detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-top: 25px;
}

.donate-button,
.share-button {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  min-height: 47px;
  padding: 12px 20px;
  border-radius: 5px;
  font-size: 12px;
  font-weight: 750;
  text-decoration: none;
  cursor: pointer;
}

.donate-button {
  color: white;
  background: var(--red);
}

.donate-button:hover {
  background: var(--purple-dark);
}

.share-button {
  color: var(--purple);
  border: 1px solid #d8c8e3;
  background: white;
}

.campaign-dates {
  display: flex;
  gap: 50px;
  margin-top: 30px;
}

.campaign-dates strong {
  font-size: 13px;
}

.description-section {
  grid-column: 1 / -1;
  border-top: 1px solid var(--line);
  padding-top: 40px;
  margin-top: 10px;
}

.description-section h2 {
  font-size: 30px;
  font-weight: 800;
  margin-bottom: 20px;
}

.full-description {
  color: var(--muted);
  font-size: 15px;
  line-height: 2;
  white-space: pre-line;
  max-width: 850px;
}

.state-message {
  padding: 70px 20px;
  text-align: center;
  color: var(--muted);
}

.state-message.error {
  color: var(--red);
}

.state-message a {
  color: var(--purple);
}

@media (max-width: 750px) {
  .detail-container {
    width: 90%;
    padding-top: 30px;
  }

  .campaign-detail {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .detail-image {
    height: 300px;
  }

  .description-section {
    grid-column: auto;
  }

  .campaign-dates {
    gap: 30px;
  }
}

@media (max-width: 450px) {
  .detail-image {
    height: 240px;
  }

  .fundraising-numbers strong {
    font-size: 16px;
  }

  .progress-caption {
    flex-direction: column;
  }
}
</style>
