
<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import AdminNavigation from "../../components/admin/AdminNavigation.vue";
import { apiRequest } from "../../services/api";

type StoryStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

interface Story {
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
}

interface DocumentExtractionResponse {
  message: string;
  story: {
    title: string;
    category: string;
    excerpt: string;
    date: string;
    readTime: string;
    introduction: string;
    paragraphs: string[];
  };
}

interface StoryResponse {
  stories: Story[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface StoryForm {
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  imageUrl: string;
  date: string;
  readTime: string;
  featured: boolean;
  introduction: string;
  paragraphs: string;
}

const stories = ref<Story[]>([]);
const loading = ref(false);
const saving = ref(false);
const uploadingDocument = ref(false);
const errorMessage = ref("");
const successMessage = ref("");

const selectedStatus = ref("");
const showForm = ref(false);
const editingStory = ref<Story | null>(null);

const pagination = ref({
  page: 1,
  limit: 50,
  total: 0,
  totalPages: 0,
});

const emptyForm = (): StoryForm => ({
  title: "",
  slug: "",
  category: "",
  excerpt: "",
  imageUrl: "",
  date: new Date().toISOString().slice(0, 10),
  readTime: "4 min read",
  featured: false,
  introduction: "",
  paragraphs: "",
});

const form = reactive<StoryForm>(emptyForm());

const pageTitle = computed(() =>
  editingStory.value ? "Edit Story" : "Create Story"
);

const publishedCount = computed(
  () => stories.value.filter(story => story.status === "PUBLISHED").length
);

const draftCount = computed(
  () => stories.value.filter(story => story.status === "DRAFT").length
);

const archivedCount = computed(
  () => stories.value.filter(story => story.status === "ARCHIVED").length
);

function formatDate(date?: string | null) {
  if (!date) return "—";

  return new Date(date).toLocaleDateString("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function statusLabel(status: StoryStatus) {
  return status.charAt(0) + status.slice(1).toLowerCase();
}

function setMessage(message: string, type: "success" | "error") {
  successMessage.value = type === "success" ? message : "";
  errorMessage.value = type === "error" ? message : "";
}

async function loadStories(page = 1) {
  loading.value = true;
  errorMessage.value = "";

  try {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pagination.value.limit),
    });

    if (selectedStatus.value) {
      params.set("status", selectedStatus.value);
    }

    const response = await apiRequest<StoryResponse>(
      `/stories/admin/all?${params.toString()}`
    );

    stories.value = response.stories;
    pagination.value = response.pagination;
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "Unable to load stories.";
  } finally {
    loading.value = false;
  }
}

function openCreateForm() {
  editingStory.value = null;
  Object.assign(form, emptyForm());
  showForm.value = true;
  errorMessage.value = "";
  successMessage.value = "";
}

function openEditForm(story: Story) {
  editingStory.value = story;

  Object.assign(form, {
    title: story.title,
    slug: story.slug,
    category: story.category,
    excerpt: story.excerpt,
    imageUrl: story.imageUrl || "",
    date: story.date.slice(0, 10),
    readTime: story.readTime || "",
    featured: story.featured,
    introduction: story.introduction || "",
    paragraphs: story.paragraphs.join("\n\n"),
  });

  showForm.value = true;
  errorMessage.value = "";
  successMessage.value = "";
}

function closeForm() {
  showForm.value = false;
  editingStory.value = null;
}

function storyPayload() {
  return {
    title: form.title.trim(),
    slug: form.slug.trim() || undefined,
    category: form.category.trim(),
    excerpt: form.excerpt.trim(),
    imageUrl: form.imageUrl.trim() || null,
    date: new Date(`${form.date}T12:00:00`).toISOString(),
    readTime: form.readTime.trim() || null,
    featured: form.featured,
    introduction: form.introduction.trim() || null,
    paragraphs: form.paragraphs
      .split(/\n\s*\n/)
      .map(paragraph => paragraph.trim())
      .filter(Boolean),
  };
}

async function uploadStoryDocument(event: Event) {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];

  if (!file) return;

  const validExtension = /\.(docx|pdf)$/i.test(file.name);

  if (!validExtension) {
    errorMessage.value = "Please select a Word (.docx) or PDF document.";
    target.value = "";
    return;
  }

  if (file.size > 5 * 1024 * 1024) {
    errorMessage.value = "The document must not exceed 5 MB.";
    target.value = "";
    return;
  }

  const formData = new FormData();
  formData.append("document", file);

  uploadingDocument.value = true;
  errorMessage.value = "";
  successMessage.value = "";

  try {
    const response = await apiRequest<DocumentExtractionResponse>(
      "/stories/extract-document",
      {
        method: "POST",
        body: formData,
      }
    );

    Object.assign(form, {
      title: response.story.title || "",
      slug: "",
      category: response.story.category || "",
      excerpt: response.story.excerpt || "",
      date: response.story.date
        ? response.story.date.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
      readTime: response.story.readTime || "",
      introduction: response.story.introduction || "",
      paragraphs: (response.story.paragraphs || []).join("\n\n"),
    });

    successMessage.value =
      "Document extracted successfully. Please review and complete the story details.";
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "Unable to extract the document.";
  } finally {
    uploadingDocument.value = false;
    target.value = "";
  }
}

async function saveStory() {
  errorMessage.value = "";
  successMessage.value = "";

  if (form.title.trim().length < 3) {
    errorMessage.value = "The story title must be at least 3 characters.";
    return;
  }

  if (!form.category.trim()) {
    errorMessage.value = "Please enter a story category.";
    return;
  }

  if (form.excerpt.trim().length < 10) {
    errorMessage.value = "The excerpt must be at least 10 characters.";
    return;
  }

  if (!form.date) {
    errorMessage.value = "Please select a publication date.";
    return;
  }

  saving.value = true;

  try {
    const payload = storyPayload();

    if (editingStory.value) {
      await apiRequest(`/stories/${editingStory.value.id}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      setMessage("Story updated successfully.", "success");
    } else {
      await apiRequest("/stories", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setMessage("Story created successfully as a draft.", "success");
    }

    closeForm();
    await loadStories(pagination.value.page);
  } catch (error) {
    errorMessage.value =
      error instanceof Error
        ? error.message
        : "Unable to save story.";
  } finally {
    saving.value = false;
  }
}

async function publishStory(story: Story) {
  if (!window.confirm(`Publish "${story.title}"? It will become visible on the website.`)) {
    return;
  }

  try {
    await apiRequest(`/stories/${story.id}/publish`, {
      method: "PATCH",
    });

    setMessage("Story published successfully.", "success");
    await loadStories(pagination.value.page);
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Unable to publish story.",
      "error"
    );
  }
}

async function archiveStory(story: Story) {
  if (!window.confirm(`Archive "${story.title}"?`)) return;

  try {
    await apiRequest(`/stories/${story.id}/archive`, {
      method: "PATCH",
    });

    setMessage("Story archived successfully.", "success");
    await loadStories(pagination.value.page);
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Unable to archive story.",
      "error"
    );
  }
}

async function deleteStory(story: Story) {
  if (!window.confirm(`Permanently delete "${story.title}"? This cannot be undone.`)) {
    return;
  }

  try {
    await apiRequest(`/stories/${story.id}`, {
      method: "DELETE",
    });

    setMessage("Story deleted successfully.", "success");
    await loadStories(pagination.value.page);
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : "Unable to delete story.",
      "error"
    );
  }
}

onMounted(() => loadStories());
</script>

<template>
  <div class="stories-admin">
    <AdminNavigation />

    <main class="admin-content">
      <div class="page-heading">
        <div>
          <p class="eyebrow">CONTENT MANAGEMENT</p>
          <h1>Stories</h1>
          <p class="subtitle">
            Create, edit and publish stories from the US4Africa community.
          </p>
        </div>

        <button class="primary-button" @click="openCreateForm">
          + Create Story
        </button>
      </div>

      <div v-if="successMessage" class="alert success-alert">
        {{ successMessage }}
      </div>

      <div v-if="errorMessage && !showForm" class="alert error-alert">
        {{ errorMessage }}
      </div>

      <div v-if="successMessage" class="alert success-alert">
        {{ successMessage }}
      </div>

      <section class="stats-grid">
        <div class="stat-card">
          <span>Stories shown</span>
          <strong>{{ pagination.total }}</strong>
        </div>
        <div class="stat-card">
          <span>Published on this page</span>
          <strong>{{ publishedCount }}</strong>
        </div>
        <div class="stat-card">
          <span>Drafts on this page</span>
          <strong>{{ draftCount }}</strong>
        </div>
        <div class="stat-card">
          <span>Archived on this page</span>
          <strong>{{ archivedCount }}</strong>
        </div>
      </section>

      <section class="stories-panel">
        <div class="panel-heading">
          <div>
            <h2>All stories</h2>
            <p>Newest stories appear first.</p>
          </div>

          <select
            v-model="selectedStatus"
            class="status-filter"
            @change="loadStories(1)"
          >
            <option value="">All statuses</option>
            <option value="DRAFT">Drafts</option>
            <option value="PUBLISHED">Published</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </div>

        <div v-if="loading" class="empty-state">
          Loading stories...
        </div>

        <div v-else-if="stories.length === 0" class="empty-state">
          <h3>No stories found</h3>
          <p>Create your first story to get started.</p>
          <button class="primary-button" @click="openCreateForm">
            Create Story
          </button>
        </div>

        <div v-else class="story-list">
          <article
            v-for="story in stories"
            :key="story.id"
            class="story-item"
          >
            <div class="story-image">
              <img
                v-if="story.imageUrl"
                :src="story.imageUrl"
                :alt="story.title"
              />
              <div v-else class="image-placeholder">US4Africa</div>
            </div>

            <div class="story-details">
              <div class="story-title-row">
                <h3>{{ story.title }}</h3>
                <span
                  class="status-badge"
                  :class="story.status.toLowerCase()"
                >
                  {{ statusLabel(story.status) }}
                </span>
                <span v-if="story.featured" class="featured-label">
                  Featured
                </span>
              </div>

              <p class="story-category">{{ story.category }}</p>
              <p class="story-excerpt">{{ story.excerpt }}</p>

              <div class="story-meta">
                <span>Story date: {{ formatDate(story.date) }}</span>
                <span v-if="story.readTime">{{ story.readTime }}</span>
              </div>

              <div class="story-actions">
                <button
                  class="action-button edit-button"
                  @click="openEditForm(story)"
                >
                  Edit
                </button>

                <button
                  v-if="story.status === 'DRAFT'"
                  class="action-button publish-button"
                  @click="publishStory(story)"
                >
                  Publish
                </button>

                <button
                  v-if="story.status === 'PUBLISHED'"
                  class="action-button archive-button"
                  @click="archiveStory(story)"
                >
                  Archive
                </button>

                <button
                  class="action-button delete-button"
                  @click="deleteStory(story)"
                >
                  Delete
                </button>
              </div>
            </div>
          </article>
        </div>

        <div v-if="pagination.totalPages > 1" class="pagination">
          <button
            :disabled="pagination.page <= 1 || loading"
            @click="loadStories(pagination.page - 1)"
          >
            Previous
          </button>

          <span>
            Page {{ pagination.page }} of {{ pagination.totalPages }}
          </span>

          <button
            :disabled="pagination.page >= pagination.totalPages || loading"
            @click="loadStories(pagination.page + 1)"
          >
            Next
          </button>
        </div>
      </section>
    </main>

    <div
      v-if="showForm"
      class="modal-backdrop"
      @click.self="closeForm"
    >
      <section class="story-modal">
        <div class="modal-heading">
          <div>
            <p class="eyebrow">STORY DETAILS</p>
            <h2>{{ pageTitle }}</h2>
          </div>
          <button class="close-button" @click="closeForm">×</button>
        </div>

        <div v-if="errorMessage" class="alert error-alert">
          {{ errorMessage }}
        </div>

        <form @submit.prevent="saveStory">
          <div v-if="!editingStory" class="document-upload">
            <label for="story-document">Import story from Word or PDF</label>

            <input
              id="story-document"
              type="file"
              accept=".docx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf"
              :disabled="uploadingDocument || saving"
              @change="uploadStoryDocument"
            />

            <small>
              Upload a DOCX or text-based PDF (maximum 5 MB).
              The content will be extracted into the fields below for you to review.
            </small>

            <p v-if="uploadingDocument" class="upload-status">
              Extracting document...
            </p>
          </div>
          <div class="form-group">
            <label for="story-title">Title *</label>
            <input
              id="story-title"
              v-model="form.title"
              required
              minlength="3"
              maxlength="200"
              placeholder="Enter the story title"
            />
          </div>

          <div class="form-group">
            <label for="story-slug">URL slug</label>
            <input
              id="story-slug"
              v-model="form.slug"
              placeholder="Leave blank to generate from title"
            />
            <small>Use lowercase letters, numbers and hyphens.</small>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="story-category">Category *</label>
              <input
                id="story-category"
                v-model="form.category"
                required
                placeholder="e.g. Youth"
              />
            </div>

            <div class="form-group">
              <label for="story-date">Story date *</label>
              <input
                id="story-date"
                v-model="form.date"
                type="date"
                required
              />
            </div>
          </div>

          <div class="form-group">
            <label for="story-excerpt">Excerpt *</label>
            <textarea
              id="story-excerpt"
              v-model="form.excerpt"
              rows="3"
              required
              minlength="10"
              maxlength="500"
              placeholder="A short summary displayed on story cards"
            />
          </div>

          <div class="form-group">
            <label for="story-image">Image URL</label>
            <input
              id="story-image"
              v-model="form.imageUrl"
              type="url"
              placeholder="https://example.com/story-image.jpg"
            />
            <small>Use a publicly accessible image URL.</small>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label for="story-read-time">Reading time</label>
              <input
                id="story-read-time"
                v-model="form.readTime"
                placeholder="e.g. 4 min read"
              />
            </div>

            <label class="featured-checkbox">
              <input v-model="form.featured" type="checkbox" />
              <span>Feature this story</span>
            </label>
          </div>

          <div class="form-group">
            <label for="story-introduction">Introduction</label>
            <textarea
              id="story-introduction"
              v-model="form.introduction"
              rows="4"
              placeholder="Write the opening paragraph..."
            />
          </div>

          <div class="form-group">
            <label for="story-paragraphs">Story paragraphs</label>
            <textarea
              id="story-paragraphs"
              v-model="form.paragraphs"
              rows="10"
              placeholder="Write your first paragraph.

Leave a blank line between paragraphs.

Write your next paragraph here."
            />
            <small>Separate each paragraph with a blank line.</small>
          </div>

          <div class="form-note">
            New stories are saved as drafts. Review the story before publishing it.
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
              {{ saving ? "Saving..." : "Save Story" }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped>
.stories-admin {
  min-height: 100vh;
  background: #f7f7fb;
  color: #282132;
}

.admin-content {
  max-width: 1400px;
  margin: auto;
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

.page-heading { margin-bottom: 30px; }

.eyebrow {
  color: #c6283d;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 1.5px;
  margin-bottom: 8px;
}

h1 {
  color: #351052;
  font-size: 2rem;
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

.primary-button:hover { background: #351052; }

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
.stories-panel {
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

.stories-panel { padding: 26px; }
.panel-heading { margin-bottom: 25px; }

.panel-heading h2 {
  color: #351052;
  margin: 0 0 6px;
  font-size: 1.25rem;
}

.status-filter,
.form-group input,
.form-group textarea {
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

.story-list { display: flex; flex-direction: column; }

.story-item {
  display: grid;
  grid-template-columns: 180px 1fr;
  gap: 22px;
  padding: 22px 0;
  border-top: 1px solid #eee8f2;
}

.story-image {
  width: 180px;
  height: 145px;
  overflow: hidden;
  border-radius: 9px;
  background: #f1eaf7;
}

.story-image img {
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

.story-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}

.story-title-row h3 {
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

.status-badge.draft { background: #fff2d9; color: #8a5b00; }
.status-badge.published { background: #e4f5e9; color: #23723a; }
.status-badge.archived { background: #eeeaf1; color: #665b70; }

.featured-label {
  color: #c6283d;
  font-size: 0.8rem;
  font-weight: 700;
}

.story-category {
  color: #54208c;
  font-size: 0.8rem;
  font-weight: 700;
  margin: 8px 0;
}

.story-excerpt {
  color: #706777;
  line-height: 1.5;
  margin: 8px 0 12px;
}

.story-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 15px;
  color: #8a8290;
  font-size: 0.8rem;
}

.story-actions {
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

.edit-button { color: #54208c; }
.publish-button { color: #23723a; border-color: #b9dec3; }
.archive-button { color: #8a5b00; border-color: #ead8a8; }
.delete-button { color: #c6283d; border-color: #efc4cb; }

.empty-state {
  text-align: center;
  padding: 55px 15px;
  color: #706777;
}

.empty-state h3 { color: #351052; }
.empty-state .primary-button { margin-top: 15px; }

.alert {
  padding: 13px 16px;
  border-radius: 7px;
  margin-bottom: 18px;
}

.success-alert { color: #23723a; background: #e4f5e9; }
.error-alert { color: #a51e32; background: #fcebed; }

.pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 18px;
  padding-top: 22px;
  color: #706777;
}

.pagination button {
  padding: 8px 14px;
  border: 1px solid #ddd4e6;
  border-radius: 6px;
  background: white;
  color: #54208c;
  cursor: pointer;
}

.pagination button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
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

.story-modal {
  background: white;
  border-radius: 13px;
  width: 100%;
  max-width: 760px;
  padding: 28px;
  margin: auto;
  box-shadow: 0 15px 50px rgba(0, 0, 0, 0.2);
}

.modal-heading { margin-bottom: 24px; }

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

.form-group { margin-bottom: 17px; }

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

.form-group textarea { resize: vertical; }

.form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 15px;
  align-items: center;
}

.featured-checkbox {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #54208c;
  font-weight: 700;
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

.document-upload {
  margin-bottom: 22px;
  padding: 18px;
  border: 1px dashed #bda5d2;
  border-radius: 9px;
  background: #f8f3fc;
}

.document-upload label {
  display: block;
  margin-bottom: 8px;
  color: #351052;
  font-weight: 700;
}

.document-upload input {
  display: block;
  width: 100%;
  color: #54208c;
}

.document-upload small {
  display: block;
  margin-top: 8px;
  color: #706777;
  line-height: 1.5;
}

.upload-status {
  margin: 10px 0 0;
  color: #54208c;
  font-weight: 700;
}

@media (max-width: 800px) {
  .stats-grid { grid-template-columns: repeat(2, 1fr); }

  .story-item {
    grid-template-columns: 130px 1fr;
    gap: 15px;
  }

  .story-image {
    width: 130px;
    height: 120px;
  }
}

@media (max-width: 560px) {
  .admin-content { padding: 25px 4%; }

  .page-heading,
  .panel-heading {
    align-items: flex-start;
    flex-direction: column;
  }

  .page-heading .primary-button { width: 100%; }
  .stats-grid { gap: 10px; }
  .stat-card { padding: 15px; }
  .stories-panel { padding: 17px; }
  .story-item { grid-template-columns: 1fr; }
  .story-image { width: 100%; height: 180px; }
  .form-row { grid-template-columns: 1fr; gap: 0; }
  .story-modal { padding: 20px; }
  .pagination { gap: 10px; font-size: 0.85rem; }
}
</style>
