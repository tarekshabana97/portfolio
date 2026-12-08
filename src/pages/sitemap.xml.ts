// The sitemap, built from the case studies so a new study is listed without an edit here.
import type { APIRoute } from 'astro';
import { caseStudies } from '../data/site';

export const GET: APIRoute = ({ site }) => {
  const paths = ['/', ...caseStudies.map((s) => `/work/${s.slug}/`), '/work/checkout/test/'];
  const urls = paths.map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n');
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
