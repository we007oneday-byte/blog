import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/posts' }),
  schema: z.object({
    title: z.string(),
    date: z.string(),
    category: z.enum(['engineering', 'localai', 'product', 'projects', 'notes']),
    tags: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    summary: z.string(),
    read: z.number().default(8),
    order: z.number().default(99),
  }),
});

export const collections = { posts };
