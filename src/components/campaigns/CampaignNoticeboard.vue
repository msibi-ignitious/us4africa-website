
<template>
  <section
    class="updates-carousel"
    aria-label="Latest updates"
    @mouseenter="isPaused = true"
    @mouseleave="isPaused = false"
  >
    <div class="updates-inner">
      <div class="carousel-card">
        <!-- Visual panel -->
        <div
          class="slide-visual"
          :class="`visual-${activeSlide.category.toLowerCase()}`"
        >
          <img
            v-if="activeSlide.imageUrl"
            :src="activeSlide.imageUrl"
            :alt="activeSlide.title"
            class="slide-image"
          />

          <div v-else class="visual-placeholder">
            <span class="visual-symbol">{{ activeSlide.symbol }}</span>
            <span class="visual-caption">US4AFRICA</span>
          </div>

          <span class="visual-category">
            {{ activeSlide.category }}
          </span>
        </div>

        <!-- Slide content -->
        <div class="slide-content">
          <div class="slide-topline">
            <span class="slide-label">LATEST UPDATES</span>
            <span class="slide-counter">
              {{ String(currentIndex + 1).padStart(2, '0') }}
              /
              {{ String(slides.length).padStart(2, '0') }}
            </span>
          </div>

          <Transition name="slide-fade" mode="out-in">
            <div :key="activeSlide.key" class="slide-copy">
              <h2>{{ activeSlide.title }}</h2>
              <p>{{ activeSlide.description }}</p>

              <RouterLink :to="activeSlide.link" class="slide-link">
                {{ activeSlide.linkText }}
                <span aria-hidden="true">→</span>
              </RouterLink>
            </div>
          </Transition>

          <!-- Carousel controls -->
          <div class="carousel-controls">
            <div class="carousel-dots" aria-label="Choose an update">
              <button
                v-for="(slide, index) in slides"
                :key="slide.key"
                type="button"
                class="carousel-dot"
                :class="{ active: currentIndex === index }"
                :aria-label="`Show ${slide.category}: ${slide.title}`"
                :aria-current="currentIndex === index ? 'true' : undefined"
                @click="goTo(index)"
              />
            </div>

            <div class="carousel-arrows">
              <button
                type="button"
                class="arrow-button"
                aria-label="Previous update"
                @click="previousSlide"
              >
                ←
              </button>
              <button
                type="button"
                class="arrow-button"
                aria-label="Next update"
                @click="nextSlide"
              >
                →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { publicApiRequest } from '../../services/publicApi';
import type {
  Campaign,
  CampaignListResponse,
} from '../../types/campaign';

interface UpdateSlide {
  key: string;
  category: 'Campaign' | 'News' | 'Story' | 'Event';
  title: string;
  description: string;
  imageUrl: string | null;
  symbol: string;
  link: string;
  linkText: string;
}

const campaigns = ref<Campaign[]>([]);
const currentIndex = ref(0);
const isPaused = ref(false);

let autoplayTimer: ReturnType<typeof setInterval> | undefined;

const slides = computed<UpdateSlide[]>(() => {
  const campaignSlides: UpdateSlide[] = [...campaigns.value]
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
    .slice(0, 5)
    .map((campaign) => ({
      key: `campaign-${campaign.id}`,
      category: 'Campaign',
      title: campaign.title,
      description:
        campaign.shortDescription ||
        'Join us in supporting meaningful change across African communities.',
      imageUrl: campaign.imageUrl,
      symbol: '♡',
      link: `/campaigns/${encodeURIComponent(campaign.slug)}`,
      linkText: 'Explore campaign',
    }));

  // Temporary editorial slides.
  // These will be replaced by admin-managed News and Events
  // and published Blog stories when their data sources are connected.
  const editorialSlides: UpdateSlide[] = [
    {
      key: 'news-placeholder',
      category: 'News',
      title: 'The latest from US4Africa',
      description:
        'Stay informed about our work, organisational announcements and the progress of our mission.',
      imageUrl: null,
      symbol: '✦',
      link: '/about',
      linkText: 'Discover our work',
    },
    {
      key: 'stories-placeholder',
      category: 'Story',
      title: 'Stories that inspire change',
      description:
        'Discover the people, communities and experiences behind the work we do.',
      imageUrl: null,
      symbol: '“',
      link: '/blog',
      linkText: 'Read our stories',
    },
    {
      key: 'events-placeholder',
      category: 'Event',
      title: 'Be part of something meaningful',
      description:
        'Find opportunities to connect, participate and make a difference in our communities.',
      imageUrl: null,
      symbol: '◎',
      link: '/get-involved',
      linkText: 'Get involved',
    },
  ];

  if (campaignSlides.length === 0) {
    campaignSlides.push({
      key: 'campaign-placeholder',
      category: 'Campaign',
      title: 'Together, we can make a difference',
      description:
        'Explore our campaigns and help strengthen ministries and communities across Africa.',
      imageUrl: null,
      symbol: '♡',
      link: '/campaigns',
      linkText: 'View campaigns',
    });
  }

  return [...campaignSlides, ...editorialSlides];
});

const activeSlide = computed(
  () => slides.value[currentIndex.value] || slides.value[0]
);

function nextSlide() {
  currentIndex.value = (currentIndex.value + 1) % slides.value.length;
}

function previousSlide() {
  currentIndex.value =
    (currentIndex.value - 1 + slides.value.length) % slides.value.length;
}

function goTo(index: number) {
  currentIndex.value = index;
}

onMounted(async () => {
  try {
    const response = await publicApiRequest<CampaignListResponse>(
      '/campaigns?page=1&limit=100'
    );

    campaigns.value = response.campaigns || [];
  } catch (error) {
    console.error('Unable to load campaign updates:', error);
  }

  // Respect the visitor's reduced-motion preference.
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  autoplayTimer = setInterval(() => {
    if (!isPaused.value) {
      nextSlide();
    }
  }, 6000);
});

onUnmounted(() => {
  if (autoplayTimer) {
    clearInterval(autoplayTimer);
  }
});
</script>

<style scoped>
.updates-carousel {
  width: 100%;
  padding: 22px 0;
  background: #f8f5fa;
  border-top: 1px solid #eee7f2;
  border-bottom: 1px solid #eee7f2;
}

.updates-inner {
  width: min(1200px, 90%);
  margin: 0 auto;
}

.carousel-card {
  min-height: 190px;
  display: grid;
  grid-template-columns: 34% 1fr;
  overflow: hidden;
  background: #fff;
  border: 1px solid #eee7f2;
  border-radius: 10px;
  box-shadow: 0 5px 22px rgba(48, 25, 65, 0.06);
}

/* Visual panel */
.slide-visual {
  position: relative;
  min-height: 190px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #682d91, #45205f);
}

.visual-news {
  background: linear-gradient(135deg, #45205f, #7a3ba2);
}

.visual-story {
  background: linear-gradient(135deg, #8e2638, #c62836);
}

.visual-event {
  background: linear-gradient(135deg, #682d91, #a34d91);
}

.visual-campaign {
  background: linear-gradient(135deg, #45205f, #682d91);
}

.slide-image {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.slide-image + .visual-category {
  background: rgba(69, 32, 95, 0.9);
}

.visual-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 7px;
  color: white;
}

.visual-symbol {
  font-size: 65px;
  line-height: 1;
  font-weight: 300;
}

.visual-caption {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 4px;
  opacity: 0.8;
}

.visual-category {
  position: absolute;
  left: 18px;
  bottom: 16px;
  padding: 6px 11px;
  border-radius: 3px;
  background: #c62836;
  color: white;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
  text-transform: uppercase;
}

/* Slide content */
.slide-content {
  min-width: 0;
  padding: 20px 27px 16px;
  display: flex;
  flex-direction: column;
}

.slide-topline {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.slide-label {
  color: #c62836;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 1.8px;
}

.slide-counter {
  color: #a69bab;
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.slide-copy {
  flex: 1;
}

.slide-copy h2 {
  margin: 0 0 7px;
  color: #45205f;
  font-size: clamp(19px, 2vw, 25px);
  line-height: 1.25;
  font-weight: 800;
}

.slide-copy p {
  max-width: 650px;
  margin: 0;
  color: #6f6477;
  font-size: 13px;
  line-height: 1.6;
}

.slide-link {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  margin-top: 11px;
  color: #682d91;
  font-size: 12px;
  font-weight: 800;
  text-decoration: none;
}

.slide-link span {
  transition: transform 0.2s ease;
}

.slide-link:hover {
  color: #c62836;
}

.slide-link:hover span {
  transform: translateX(4px);
}

/* Controls */
.carousel-controls {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 12px;
}

.carousel-dots {
  display: flex;
  align-items: center;
  gap: 7px;
}

.carousel-dot {
  width: 7px;
  height: 7px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #d9cddd;
  cursor: pointer;
  transition: width 0.2s ease, background 0.2s ease;
}

.carousel-dot.active {
  width: 21px;
  border-radius: 5px;
  background: #682d91;
}

.carousel-arrows {
  display: flex;
  gap: 7px;
}

.arrow-button {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border: 1px solid #e8dfee;
  border-radius: 50%;
  background: white;
  color: #682d91;
  font-size: 17px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.arrow-button:hover {
  background: #682d91;
  color: white;
}

/* Transition */
.slide-fade-enter-active,
.slide-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.slide-fade-enter-from {
  opacity: 0;
  transform: translateY(7px);
}

.slide-fade-leave-to {
  opacity: 0;
  transform: translateY(-7px);
}

/* Tablet */
@media (max-width: 800px) {
  .updates-inner {
    width: 92%;
  }

  .carousel-card {
    grid-template-columns: 30% 1fr;
  }

  .slide-content {
    padding: 17px 19px 14px;
  }
}

/* Mobile */
@media (max-width: 600px) {
  .updates-carousel {
    padding: 14px 0;
  }

  .carousel-card {
    grid-template-columns: 1fr;
  }

  .slide-visual {
    min-height: 115px;
    max-height: 115px;
  }

  .visual-symbol {
    font-size: 43px;
  }

  .visual-category {
    left: 12px;
    bottom: 10px;
    font-size: 9px;
  }

  .slide-content {
    min-height: 190px;
    padding: 15px 16px 13px;
  }

  .slide-topline {
    margin-bottom: 9px;
  }

  .slide-copy h2 {
    font-size: 19px;
  }

  .slide-copy p {
    font-size: 12px;
  }

  .slide-link {
    margin-top: 9px;
  }

  .carousel-controls {
    margin-top: 12px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
</style>
