
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import AdminNavigation from "../../components/admin/AdminNavigation.vue";
import { apiRequest } from "../../services/api";

type CampaignStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

interface Campaign {
  id: string;
  title: string;
  slug: string;
  shortDescription?: string | null;
  description: string;
  imageUrl?: string | null;
  goalAmount: string | number;
  raisedAmount?: string | number;
  progressPercent?: number;
  currency: string;
  status: CampaignStatus;
  isFeatured: boolean;
  startDate?: string | null;
  endDate?: string | null;
  createdAt: string;
  publishedAt?: string | null;
}

interface CampaignResponse {
  campaigns: Campaign[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface CampaignForm {
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  imageUrl: string;
  goalAmount: number;
  currency: string;
  isFeatured: boolean;
  startDate: string;
  endDate: string;
}

const campaigns = ref<Campaign[]>([]);
const loading = ref(false);
const saving = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const selectedStatus = ref("");
const showForm = ref(false);
const editingCampaign = ref<Campaign | null>(null);

const emptyForm = (): CampaignForm => ({
  title: "",
  slug: "",
  shortDescription: "",
  description: "",
  imageUrl: "",
  goalAmount: 1000,
  currency: "USD",
  isFeatured: false,
  startDate: "",
  endDate: "",
});

const form = reactive<CampaignForm>(emptyForm());

const pageTitle = computed(() =>
  editingCampaign.value ? "Edit Campaign" : "Create Campaign"
);

const publishedCount = computed(
  () => campaigns.value.filter(c => c.status === "PUBLISHED").length
);

const draftCount = computed(
  () => campaigns.value.filter(c => c.status === "DRAFT").length
);

const archivedCount = computed(
  () => campaigns.value.filter(c => c.status === "ARCHIVED").length
);

function formatAmount(amount: string | number, currency: string) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));
}

function formatDate(date?: string | null) {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function statusLabel(status: CampaignStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function setMessage(message: string, type: "success" | "error") {
  successMessage.value = type === "success" ? message : "";
  errorMessage.value = type === "error" ? message : "";
}

async function loadCampaigns() {
  loading.value = true;
  errorMessage.value = "";

  try {
    const query = selectedStatus.value
      ? `?status=${selectedStatus.value}`
      : "";

    const response = await apiRequest<CampaignResponse>(
      `/campaigns/admin/all${query}`
    );

    campaigns.value = response.campaigns;
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "Unable to load campaigns.";
  } finally {
    loading.value = false;
  }
}

function openCreateForm() {
  editingCampaign.value = null;
  Object.assign(form, emptyForm());
  showForm.value = true;
  errorMessage.value = "";
  successMessage.value = "";
}

function openEditForm(campaign: Campaign) {
  editingCampaign.value = campaign;

  Object.assign(form, {
    title: campaign.title,
    slug: campaign.slug,
    shortDescription: campaign.shortDescription || "",
    description: campaign.description,
    imageUrl: campaign.imageUrl || "",
    goalAmount: Number(campaign.goalAmount),
    currency: campaign.currency,
    isFeatured: campaign.isFeatured,
    startDate: campaign.startDate
      ? campaign.startDate.slice(0, 10)
      : "",
    endDate: campaign.endDate
      ? campaign.endDate.slice(0, 10)
      : "",
  });

  showForm.value = true;
  errorMessage.value = "";
  successMessage.value = "";
}

function closeForm() {
  showForm.value = false;
  editingCampaign.value = null;
}

function campaignPayload() {
  return {
    title: form.title.trim(),
    slug: form.slug.trim() || undefined,
    shortDescription: form.shortDescription.trim() || null,
    description: form.description.trim(),
    imageUrl: form.imageUrl.trim() || null,
    goalAmount: Number(form.goalAmount),
    currency: form.currency.toUpperCase(),
    isFeatured: form.isFeatured,
    startDate: form.startDate
      ? new Date(`${form.startDate}T00:00:00`).toISOString()
      : null,
    endDate: form.endDate
      ? new Date(`${form.endDate}T00:00:00`).toISOString()
      : null,
  };
}

async function saveCampaign() {
  errorMessage.value = "";
  successMessage.value = "";

  if (!form.title.trim() || form.title.trim().length < 3) {
    errorMessage.value = "Campaign title must be at least 3 characters.";
    return;
  }

  if (!form.description.trim() || form.description.trim().length < 10) {
    errorMessage.value = "Please provide a description of at least 10 characters.";
    return;
  }

  if (!form.goalAmount || Number(form.goalAmount) <= 0) {
    errorMessage.value = "Please enter a valid fundraising goal.";
    return;
  }

  if (
    form.startDate &&
    form.endDate &&
    form.endDate < form.startDate
  ) {
    errorMessage.value = "The end date cannot be earlier than the start date.";
    return;
  }

  saving.value = true;

  try {
    const payload = campaignPayload();

    if (editingCampaign.value) {
      await apiRequest(
        `/campaigns/${editingCampaign.value.id}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        }
      );

      setMessage("Campaign updated successfully.", "success");
    } else {
      await apiRequest("/campaigns", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setMessage("Campaign created successfully as a draft.", "success");
    }

    closeForm();
    await loadCampaigns();
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "Unable to save campaign.";
  } finally {
    saving.value = false;
  }
}

async function publishCampaign(campaign: Campaign) {
  if (
    !window.confirm(
      `Publish "${campaign.title}"? It will become visible on the public website.`
    )
  ) {
    return;
  }

  try {
    await apiRequest(`/campaigns/${campaign.id}/publish`, {
      method: "PATCH",
    });

    setMessage("Campaign published successfully.", "success");
    await loadCampaigns();
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Unable to publish campaign.",
      "error"
    );
  }
}

async function archiveCampaign(campaign: Campaign) {
  if (!window.confirm(`Archive "${campaign.title}"?`)) return;

  try {
    await apiRequest(`/campaigns/${campaign.id}/archive`, {
      method: "PATCH",
    });

    setMessage("Campaign archived successfully.", "success");
    await loadCampaigns();
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Unable to archive campaign.",
      "error"
    );
  }
}

async function deleteCampaign(campaign: Campaign) {
  if (
    !window.confirm(
      `Permanently delete "${campaign.title}"? This action cannot be undone.`
    )
  ) {
    return;
  }

  try {
    await apiRequest(`/campaigns/${campaign.id}`, {
      method: "DELETE",
    });

    setMessage("Campaign deleted successfully.", "success");
    await loadCampaigns();
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Unable to delete campaign.",
      "error"
    );
  }
}

onMounted(loadCampaigns);
</script>

<template>
  <div class="campaign-admin">
    <AdminNavigation />

    <main class="admin-content">
      <div class="page-heading">
        <div>
          <p class="eyebrow">FUNDRAISING MANAGEMENT</p>
          <h1>Campaigns</h1>
          <p class="subtitle">
            Create and manage fundraising campaigns for US4Africa.
          </p>
        </div>

        <button class="primary-button" @click="openCreateForm">
          + Create Campaign
        </button>
      </div>

      <div v-if="successMessage" class="alert success-alert">
        {{ successMessage }}
      </div>

      <div v-if="errorMessage && !showForm" class="alert error-alert">
        {{ errorMessage }}
      </div>

      <section class="stats-grid">
        <div class="stat-card">
          <span>Total campaigns</span>
          <strong>{{ campaigns.length }}</strong>
        </div>

        <div class="stat-card">
          <span>Published</span>
          <strong>{{ publishedCount }}</strong>
        </div>

        <div class="stat-card">
          <span>Drafts</span>
          <strong>{{ draftCount }}</strong>
        </div>

        <div class="stat-card">
          <span>Archived</span>
          <strong>{{ archivedCount }}</strong>
        </div>
      </section>

      <section class="campaign-panel">
        <div class="panel-heading">
          <div>
            <h2>All campaigns</h2>
            <p>Manage campaign information and publication status.</p>
          </div>

          <select
            v-model="selectedStatus"
            class="status-filter"
            @change="loadCampaigns"
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Drafts</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>

        <div v-if="loading" class="empty-state">
          Loading campaigns...
        </div>

        <div v-else-if="campaigns.length === 0" class="empty-state">
          <h3>No campaigns found</h3>
          <p>Create your first campaign to get started.</p>
          <button class="primary-button" @click="openCreateForm">
            Create Campaign
          </button>
        </div>

        <div v-else class="campaign-list">
          <article
            v-for="campaign in campaigns"
            :key="campaign.id"
            class="campaign-item"
          >
            <div class="campaign-image">
              <img
                v-if="campaign.imageUrl"
                :src="campaign.imageUrl"
                :alt="campaign.title"
              />
              <div v-else class="image-placeholder">
                US4Africa
              </div>
            </div>

            <div class="campaign-details">
              <div class="campaign-title-row">
                <h3>{{ campaign.title }}</h3>

                <span
                  class="status-badge"
                  :class="campaign.status.toLowerCase()"
                >
                  {{ statusLabel(campaign.status) }}
                </span>
              </div>

              <p class="campaign-description">
                {{ campaign.shortDescription || campaign.description }}
              </p>

              <div class="campaign-progress">
                <div class="progress-labels">
                  <span>
                    Raised:
                    {{ formatAmount(campaign.raisedAmount || 0, campaign.currency) }}
                  </span>
                  <span>
                    Goal:
                    {{ formatAmount(campaign.goalAmount, campaign.currency) }}
                  </span>
                </div>

                <div class="progress-track">
                  <div
                    class="progress-fill"
                    :style="{
                      width: `${Math.min(campaign.progressPercent || 0, 100)}%`
                    }"
                  ></div>
                </div>
              </div>

              <div class="campaign-meta">
                <span>Created {{ formatDate(campaign.createdAt) }}</span>
                <span v-if="campaign.isFeatured" class="featured-label">
                  Featured
                </span>
              </div>

              <div class="campaign-actions">
                <button
                  class="action-button edit-button"
                  @click="openEditForm(campaign)"
                >
                  Edit
                </button>

                <button
                  v-if="campaign.status === 'DRAFT'"
                  class="action-button publish-button"
                  @click="publishCampaign(campaign)"
                >
                  Publish
                </button>

                <button
                  v-if="campaign.status === 'PUBLISHED'"
                  class="action-button archive-button"
                  @click="archiveCampaign(campaign)"
                >
                  Archive
                </button>

                <button
                  class="action-button delete-button"
                  @click="deleteCampaign(campaign)"
                >
                  Delete
                </button>
              </div>
            </div>
          </article>
        </div>
      </section>
    </main>

    <div v-if="showForm" class="modal-backdrop" @click.self="closeForm">
      <section class="campaign-modal">
        <div class="modal-heading">
          <div>
            <p class="eyebrow">CAMPAIGN DETAILS</p>
            <h2>{{ pageTitle }}</h2>
          </div>

          <button class="close-button" @click="closeForm">×</button>
        </div>

        <div v-if="errorMessage" class="alert error-alert">
          {{ errorMessage }}
        </div>

        <form @submit.prevent="saveCampaign">
          <div class="form-group">
            <label for="title">Campaign title *</label>
            <input
              id="title"
              v-model="form.title"
              type="text"
              required
              minlength="3"
              maxlength="200"
              placeholder="e.g. Let the Children Play"
            />
          </div>

          <div class="form-group">
            <label for="slug">Campaign URL slug</label>
            <input
              id="slug"
              v-model="form.slug"
              type="text"
              placeholder="Leave blank to generate from the title"
            />
            <small>Use lowercase letters, numbers and hyphens.</small>
          </div>

          <div class="form-group">
            <label for="shortDescription">Short description</label>
            <textarea
              id="shortDescription"
              v-model="form.shortDescription"
              rows="2"
              maxlength="300"
              placeholder="A short summary for campaign cards"
            ></textarea>
          </div>

          <div class="form-group">
            <label for="description">Full description *</label>
            <textarea
              id="description"
              v-model="form.description"
              rows="6"
              required
              minlength="10"
              maxlength="20000"
              placeholder="Explain the purpose and impact of this campaign..."
            ></textarea>
          </div>

          <div class="form-group">
            <label for="imageUrl">Campaign image URL</label>
            <input
              id="imageUrl"
              v-model="form.imageUrl"
              type="url"
              placeholder="https://example.com/campaign-image.jpg"
            />
            <small>For now, use a publicly accessible image URL.</small>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="goalAmount">Fundraising goal *</label>
              <input
                id="goalAmount"
                v-model.number="form.goalAmount"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </div>

            <div class="form-group">
              <label for="currency">Currency *</label>
              <select id="currency" v-model="form.currency">
                <option value="USD">USD</option>
                <option value="ZAR">ZAR</option>
                <option value="EUR">EUR</option>
                <option value="GBP">GBP</option>
                <option value="SZL">SZL</option>
              </select>
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="startDate">Start date</label>
              <input
                id="startDate"
                v-model="form.startDate"
                type="date"
              />
            </div>

            <div class="form-group">
              <label for="endDate">End date</label>
              <input
                id="endDate"
                v-model="form.endDate"
                type="date"
              />
            </div>
          </div>

          <label class="featured-checkbox">
            <input v-model="form.isFeatured" type="checkbox" />
            <span>Feature this campaign on the website</span>
          </label>

          <div class="form-note">
            New campaigns are saved as drafts. You can publish them after
            reviewing the information.
          </div>

          <div class="modal-actions">
            <button
              type="button"
              class="secondary-button"
              @click="closeForm"
            >
              Cancel
            </button>

            <button
              type="submit"
              class="primary-button"
              :disabled="saving"
            >
              {{ saving ? "Saving..." : "Save Campaign" }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
.campaign-admin {
  min-height: 100vh;
  background: #f7f7fb;
  color: #282132;
}

.admin-content {
  max-width: 1400px;
  margin: 0 auto;
  padding: 40px 5%;
}

.page-heading,
.panel-heading,
.modal-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.page-heading {
  margin-bottom: 30px;
}

.eyebrow {
  color: #c6283d;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 1.5px;
  margin-bottom: 8px;
}

h1 {
  font-size: 2rem;
  color: #351052;
  margin: 0 0 8px;
}

.subtitle,
.panel-heading p {
  color: #706777;
  margin: 0;
}

.primary-button {
  border: 0;
  border-radius: 7px;
  padding: 12px 20px;
  background: #54208c;
  color: white;
  font-weight: 700;
  cursor: pointer;
}

.primary-button:hover {
  background: #351052;
}

.primary-button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 18px;
  margin-bottom: 28px;
}

.stat-card,
.campaign-panel {
  background: white;
  border: 1px solid #eae3ef;
  border-radius: 12px;
}

.stat-card {
  padding: 22px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.stat-card span {
  color: #706777;
  font-size: 0.9rem;
}

.stat-card strong {
  color: #54208c;
  font-size: 1.8rem;
}

.campaign-panel {
  padding: 26px;
}

.panel-heading {
  margin-bottom: 25px;
}

.panel-heading h2 {
  color: #351052;
  margin: 0 0 6px;
  font-size: 1.25rem;
}

.status-filter,
.form-group input,
.form-group textarea,
.form-group select {
  width: 100%;
  border: 1px solid #ddd4e6;
  border-radius: 7px;
  padding: 11px 12px;
  background: white;
  color: #282132;
  font: inherit;
  box-sizing: border-box;
}

.status-filter {
  width: auto;
  min-width: 160px;
}

.campaign-list {
  display: flex;
  flex-direction: column;
}

.campaign-item {
  display: grid;
  grid-template-columns: 180px 1fr;
  gap: 22px;
  padding: 22px 0;
  border-top: 1px solid #eee8f2;
}

.campaign-image {
  width: 180px;
  height: 145px;
  overflow: hidden;
  border-radius: 9px;
  background: #f1eaf7;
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
  color: #54208c;
  font-weight: 800;
}

.campaign-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}

.campaign-title-row h3 {
  margin: 0;
  color: #351052;
  font-size: 1.1rem;
}

.status-badge {
  border-radius: 20px;
  padding: 5px 10px;
  font-size: 0.75rem;
  font-weight: 700;
}

.status-badge.draft {
  background: #fff2d9;
  color: #8a5b00;
}

.status-badge.published {
  background: #e4f5e9;
  color: #23723a;
}

.status-badge.archived {
  background: #eeeaf1;
  color: #665b70;
}

.campaign-description {
  color: #706777;
  margin: 10px 0 16px;
  line-height: 1.5;
}

.progress-labels {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: #706777;
  font-size: 0.82rem;
  margin-bottom: 7px;
}

.progress-track {
  height: 8px;
  background: #eee8f2;
  border-radius: 10px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: #54208c;
  border-radius: 10px;
}

.campaign-meta {
  display: flex;
  gap: 15px;
  margin-top: 12px;
  color: #8a8290;
  font-size: 0.8rem;
}

.featured-label {
  color: #c6283d;
  font-weight: 700;
}

.campaign-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  margin-top: 15px;
}

.action-button,
.secondary-button {
  border: 1px solid #ddd4e6;
  border-radius: 6px;
  background: white;
  padding: 8px 13px;
  font-weight: 700;
  cursor: pointer;
}

.edit-button {
  color: #54208c;
}

.publish-button {
  color: #23723a;
  border-color: #b9dec3;
}

.archive-button {
  color: #8a5b00;
  border-color: #ead8a8;
}

.delete-button {
  color: #c6283d;
  border-color: #efc4cb;
}

.empty-state {
  text-align: center;
  padding: 55px 15px;
  color: #706777;
}

.empty-state h3 {
  color: #351052;
}

.empty-state .primary-button {
  margin-top: 15px;
}

.alert {
  padding: 13px 16px;
  border-radius: 7px;
  margin-bottom: 18px;
}

.success-alert {
  color: #23723a;
  background: #e4f5e9;
}

.error-alert {
  color: #a51e32;
  background: #fcebed;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(24, 13, 33, 0.65);
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 30px 15px;
  overflow-y: auto;
}

.campaign-modal {
  background: white;
  border-radius: 13px;
  width: 100%;
  max-width: 720px;
  padding: 28px;
  margin: auto;
  box-shadow: 0 15px 50px rgba(0, 0, 0, 0.2);
}

.modal-heading {
  margin-bottom: 24px;
}

.modal-heading h2 {
  margin: 0;
  color: #351052;
}

.close-button {
  border: 0;
  background: transparent;
  color: #706777;
  font-size: 2rem;
  cursor: pointer;
}

.form-group {
  margin-bottom: 17px;
}

.form-group label {
  display: block;
  margin-bottom: 7px;
  color: #351052;
  font-weight: 700;
  font-size: 0.9rem;
}

.form-group small {
  display: block;
  margin-top: 6px;
  color: #8a8290;
}

.form-group textarea {
  resize: vertical;
}

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
}

.featured-checkbox {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #54208c;
  font-weight: 700;
  margin: 8px 0 18px;
}

.featured-checkbox input {
  width: 17px;
  height: 17px;
  accent-color: #54208c;
}

.form-note {
  padding: 12px;
  background: #f6f0fb;
  color: #54208c;
  border-radius: 7px;
  font-size: 0.85rem;
  line-height: 1.5;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 22px;
}

.secondary-button {
  padding: 12px 18px;
  color: #54208c;
}

@media (max-width: 800px) {
  .stats-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .campaign-item {
    grid-template-columns: 130px 1fr;
    gap: 15px;
  }

  .campaign-image {
    width: 130px;
    height: 120px;
  }
}

@media (max-width: 560px) {
  .admin-content {
    padding: 25px 4%;
  }

  .page-heading,
  .panel-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .page-heading .primary-button {
    width: 100%;
  }

  .stats-grid {
    gap: 10px;
  }

  .stat-card {
    padding: 15px;
  }

  .campaign-panel {
    padding: 17px;
  }

  .campaign-item {
    grid-template-columns: 1fr;
  }

  .campaign-image {
    width: 100%;
    height: 180px;
  }

  .progress-labels {
    flex-direction: column;
    gap: 4px;
  }

  .form-row {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .campaign-modal {
    padding: 20px;
  }
}
</style>
