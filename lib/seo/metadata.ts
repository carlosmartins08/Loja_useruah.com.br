import type { Metadata } from 'next';

export const DEFAULT_OPEN_GRAPH_IMAGE = {
  url: '/brand/92ppi/logo-wordmark-dark1200x630.jpg',
  width: 1200,
  height: 630,
  alt: 'UseRuah Moda Cristã',
} as const;

export function createPublicPageMetadata(input: {
  title: string;
  description: string;
  path: string;
  image?: string;
}): Metadata {
  const socialTitle = `${input.title} | UseRuah`;
  const openGraphImage = input.image ?? DEFAULT_OPEN_GRAPH_IMAGE;
  const twitterImage = input.image ?? DEFAULT_OPEN_GRAPH_IMAGE.url;
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: input.path },
    openGraph: {
      type: 'website',
      siteName: 'UseRuah',
      locale: 'pt_BR',
      title: socialTitle,
      description: input.description,
      url: input.path,
      images: [openGraphImage],
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description: input.description,
      images: [twitterImage],
    },
  };
}

export function createNonIndexablePageMetadata(input: {
  title: string;
  description: string;
}): Metadata {
  return {
    title: input.title,
    description: input.description,
    robots: { index: false, follow: true },
  };
}
