import { defineConfig } from 'astro/config';

// 站点发布在 https://we007oneday-byte.github.io/blog/
export default defineConfig({
  site: 'https://we007oneday-byte.github.io',
  base: '/blog',
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  markdown: {
    smartypants: false,
    shikiConfig: {
      themes: { light: 'github-light', dark: 'github-dark' },
    },
  },
});
