// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  // the real address: canonical links, share tags and the sitemap are built from it
  site: 'https://tarekshabana.com',
  // listen on the local network too, so the site opens on a phone on the same Wi-Fi
  // (http://<this Mac's address>:4321), not only at localhost on this Mac
  server: { host: true },
  // ClientRouter turns on Astro's hover prefetch for every link by default. The
  // site warms the pages that can come next itself (src/scripts/page-warm.ts),
  // so the hover prefetch would only fetch the same pages a second time.
  prefetch: false,
  image: {
    service: {
      entrypoint: 'astro/assets/services/sharp',
      // The images are mostly UI screens with small text. Lossy WebP at its
      // default quality blurs thin and coloured text, so encode at 90 with
      // smart chroma subsampling, which keeps text edges crisp.
      config: { webp: { quality: 90, smartSubsample: true } },
    },
  },
});
