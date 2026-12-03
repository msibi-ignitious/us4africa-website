
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const stories = [
  {
    slug: 'a-students-journey',
    title: 'A Student’s Journey',
    category: 'Leadership Development',
    excerpt: 'A story of perseverance, opportunity and the hope that education can bring.',
    date: '2026-11-09',
    readTime: '4 min read',
    featured: true,
    introduction: 'Every journey of growth begins with an opportunity. Education can open doors, build confidence and help young people envision a brighter future.',
    paragraphs: [
      "A student's journey is about more than reaching an academic destination. It is also about perseverance, encouragement and the opportunities that help individuals move forward.",
      'Through partnerships that support local ministries and communities, US4Africa believes in creating opportunities that help people grow and develop their potential.',
      'We celebrate the journeys of individuals who continue to pursue their dreams and the communities that stand alongside them.'
    ]
  },
  {
    slug: 'hope-for-the-children',
    title: 'Hope for the Children',
    category: 'Children Outreach',
    excerpt: 'Creating spaces where children can learn, grow and experience care and encouragement.',
    date: '2026-11-09',
    readTime: '3 min read',
    featured: false,
    introduction: 'Every child deserves an environment where they feel supported, encouraged and given opportunities to flourish.',
    paragraphs: [
      'Children need more than resources. They need caring relationships, safe environments and opportunities to learn, explore and develop.',
      'Through our commitment to supporting local ministries, we seek to strengthen initiatives that care for children and help them discover their potential.',
      'Together, we can contribute to communities where children are valued and encouraged to grow.'
    ]
  },
  {
    slug: 'growing-through-mentorship',
    title: 'Growing Through Mentorship',
    category: 'Youth',
    excerpt: 'Discover the impact of guidance, discipleship and relationships that help people grow.',
    date: '2026-11-09',
    readTime: '4 min read',
    featured: false,
    introduction: 'Growth often happens through relationships. A mentor can provide guidance, encouragement and a positive example for someone navigating their journey.',
    paragraphs: [
      'Mentorship creates opportunities for people to learn from others, develop their abilities and grow in confidence.',
      'At US4Africa, we recognise the importance of investing in emerging leaders and supporting local ministries as they develop the next generation.',
      'By encouraging meaningful relationships and leadership development, we can help build stronger foundations for the future.'
    ]
  },
  {
    slug: 'stronger-communities',
    title: 'Stronger Communities',
    category: 'Community Development',
    excerpt: 'Local people and ministries working together to bring meaningful change to their communities.',
    date: '2026-11-09',
    readTime: '4 min read',
    featured: false,
    introduction: 'Strong communities are built when people work together, support one another and take shared responsibility for positive change.',
    paragraphs: [
      'Local ministries play an important role in serving communities and responding to the needs of the people around them.',
      'Through partnership, service and practical support, communities can strengthen their ability to create lasting impact.',
      'US4Africa exists to support these efforts by connecting people, resources and ministries around a shared commitment to transformation.'
    ]
  }
];

async function main() {
  for (const story of stories) {
    const publicationDate = new Date(`${story.date}T00:00:00.000Z`);

    await prisma.story.upsert({
      where: { slug: story.slug },
      update: {},
      create: {
        ...story,
        date: publicationDate,
        imageUrl: null,
        status: 'PUBLISHED',
        publishedAt: publicationDate
      }
    });

    console.log(`Imported: ${story.title}`);
  }

  console.log('Story import completed.');
}

main()
  .catch(error => {
    console.error('Story import failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
