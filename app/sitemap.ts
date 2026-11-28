import { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = 'https://useruah.com.br';

  return [
    { url: baseUrl, changeFrequency: 'daily', priority: 1 },
    { url: `${baseUrl}/shop`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${baseUrl}/journal`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${baseUrl}/quem-somos`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/help-center`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/policies`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/returns`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${baseUrl}/product/1`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${baseUrl}/category/autoral`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/category/campanhas`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/category/acessorios`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${baseUrl}/category/fardamento`, changeFrequency: 'weekly', priority: 0.8 },
  ];
}
