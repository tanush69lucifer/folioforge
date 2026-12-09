import { notFound } from 'next/navigation';
import PortfolioRenderer from '@/components/templates';
import { getPublicPortfolio } from '@/lib/server';
import { SITE_URL } from '@/lib/config';
import ViewTracker from './ViewTracker';

export const revalidate = 60; // ISR: page cached and re-generated at most once a minute

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const data = await getPublicPortfolio(slug);
  if (!data) return { title: 'Portfolio not found', robots: { index: false } };
  const title = `${data.name} — ${data.headline || 'Developer portfolio'}`;
  const description = (data.bio || `${data.name}'s projects and skills.`).slice(0, 160);
  const url = `${SITE_URL}/u/${data.slug}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: 'profile', siteName: 'FolioForge' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function PublicPortfolio({ params }) {
  const { slug } = await params;
  const data = await getPublicPortfolio(slug);
  if (!data) notFound();
  const jsonLd = { '@context': 'https://schema.org', '@type': 'Person', name: data.name, jobTitle: data.headline, url: `${SITE_URL}/u/${data.slug}`, sameAs: [data.githubUrl, data.website].filter(Boolean) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <ViewTracker slug={data.slug} />
      <PortfolioRenderer data={data} />
    </>
  );
}
