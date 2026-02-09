import { TYPESENSE_COLLECTION, typesense } from '@/lib/typesense';
import matter from 'gray-matter';
import removeMarkdown from 'remove-markdown';
import path from 'node:path';
import { promises as fs } from 'node:fs';

type Section = {
  heading: string;
  level: number;
  content: string;
  anchor?: string;
  type: 'page' | 'section';
};

type DocRecord = {
  id: string;
  title: string;
  content: string;
  url: string;
  type: string;
  'hierarchy.lvl0'?: string;
  'hierarchy.lvl1'?: string;
  'hierarchy.lvl2'?: string;
  position: number;
};

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-');
}

function toTitleCase(value: string) {
  return value
    .split('-')
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(' ');
}

function trimSlashes(value: string) {
  return value.replace(/\/+$/, '').replace(/^\/+/, '');
}

function extractSections(markdown: string, pageTitle: string): Section[] {
  const lines = markdown.split('\n');
  const sections: Section[] = [];
  let currentHeading = pageTitle;
  let currentLevel = 1;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (!content) return;

    const isPage = currentHeading === pageTitle;
    sections.push({
      heading: currentHeading,
      level: currentLevel,
      content,
      anchor: isPage ? undefined : slugify(currentHeading),
      type: isPage ? 'page' : 'section',
    });
  };

  for (const line of lines) {
    const match = /^(#{1,6})\s+(.*)$/.exec(line);
    if (match) {
      flush();
      currentLevel = match[1].length;
      currentHeading = match[2].trim();
      buffer = [];
    } else {
      buffer.push(line);
    }
  }

  flush();
  return sections;
}

async function walkDir(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkDir(fullPath)));
    } else if (entry.isFile() && entry.name.endsWith('.mdx')) {
      files.push(fullPath);
    }
  }

  return files;
}

async function ensureCollection() {
  try {
    // Delete the collection if it exists to ensure schema consistency
    try {
      await typesense.collections(TYPESENSE_COLLECTION).delete();
    } catch {
      // Ignore error if collection doesn't exist
    }

    await typesense.collections().create({
      name: TYPESENSE_COLLECTION,
      fields: [
        { name: 'id', type: 'string' },
        { name: 'title', type: 'string' },
        { name: 'content', type: 'string' },
        { name: 'url', type: 'string' },
        { name: 'type', type: 'string' },
        { name: 'hierarchy.lvl0', type: 'string', optional: true },
        { name: 'hierarchy.lvl1', type: 'string', optional: true },
        { name: 'hierarchy.lvl2', type: 'string', optional: true },
        { name: 'position', type: 'int32' },
      ],
      default_sorting_field: 'position',
    });
  } catch (error) {
    console.error('Failed to create/reset collection:', error);
    throw error;
  }
}

async function buildRecords() {
  const records: DocRecord[] = [];
  let position = 0;
  const contentRoot = path.join(process.cwd(), 'content', 'docs');
  const baseUrl = process.env.DOCS_BASE_URL ?? '/docs';
  const docsRootTitle = process.env.DOCS_ROOT_TITLE ?? 'Docs';

  const files = await walkDir(contentRoot);

  for (const filePath of files) {
    if (filePath.endsWith('meta.json')) continue;

    const raw = await fs.readFile(filePath, 'utf8');
    const { data, content } = matter(raw);

    const relative = path.relative(contentRoot, filePath);
    const withoutExt = relative.replace(/\.mdx$/, '');
    const segments = withoutExt.split(path.sep);
    const fileName = segments[segments.length - 1];
    const slugParts = fileName === 'index' ? segments.slice(0, -1) : segments;

    const folderSegment = slugParts.length > 1 ? slugParts[0] : undefined;
    const hierarchyL0 = folderSegment ? toTitleCase(folderSegment) : docsRootTitle;

    const pageTitle =
      typeof data.title === 'string' && data.title.trim().length > 0
        ? data.title.trim()
        : toTitleCase(fileName === 'index' ? slugParts.slice(-1)[0] ?? docsRootTitle : fileName);

    const pageSlug = slugParts.join('/');
    const urlBase = `${baseUrl}${pageSlug ? `/${trimSlashes(pageSlug)}` : ''}`;

    const markdown = `# ${pageTitle}\n\n${content}`;
    const sections = extractSections(markdown, pageTitle);

    for (const section of sections) {
      const combined = `${section.heading}\n${section.content}`;
      const text = removeMarkdown(combined).replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const url = section.anchor ? `${urlBase}#${section.anchor}` : urlBase;
      const record: DocRecord = {
        id: `${url}#${section.anchor ?? 'root'}-${position}`,
        title: pageTitle,
        content: text,
        url,
        type: section.type,
        'hierarchy.lvl0': hierarchyL0,
        'hierarchy.lvl1': pageTitle,
        'hierarchy.lvl2': section.heading !== pageTitle ? section.heading : undefined,
        position: position++,
      };

      records.push(record);
    }
  }

  return records;
}

async function main() {
  await ensureCollection();
  const records = await buildRecords();

  if (records.length === 0) {
    throw new Error('No records found to index.');
  }

  try {
    const results = await typesense.collections(TYPESENSE_COLLECTION).documents().import(records, {
      action: 'upsert',
    });

    // Check for failures in the results array (Typesense returns an array of results)
    const failedItems = results.filter(r => !r.success);
    if (failedItems.length > 0) {
      console.error('Failed to index some items. First error:', JSON.stringify(failedItems[0], null, 2));
      throw new Error(`Failed to index ${failedItems.length} items.`);
    }

    console.log(`Indexed ${records.length} records into ${TYPESENSE_COLLECTION}.`);
  } catch (error) {
    console.error('Indexing failed:', error);
    throw error;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
