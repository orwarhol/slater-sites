import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { slug as githubSlug } from 'github-slugger';
import { parse } from 'yaml';

type App = 'dad-site' | 'ian-site';
const appRoot = (app: App) => fileURLToPath(new URL(`../../apps/${app}/`, import.meta.url));

export function readCollection<Data>(app: App, collection: string) {
	const directory = resolve(appRoot(app), 'src/content', collection);
	return readdirSync(directory, { recursive: true })
		.filter(file => !file.split(/[\\/]/).some(part => part.startsWith('.')) && /\.(md|mdx)$/.test(file))
		.map(file => {
			const source = readFileSync(resolve(directory, file), 'utf8');
			const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1];
			expect(frontmatter, file).toBeDefined();
			const data = parse(frontmatter!) as Data & { slug?: string };
			const id = data.slug || file.replace(/\.(md|mdx)$/, '').split(/[\\/]/)
				.map(segment => githubSlug(segment)).join('/').replace(/\/index$/, '');
			return { id, data };
		});
}

export function expectStaticAssets(app: App, paths: string[]) {
	const configPath = resolve(appRoot(app), 'dist/server/wrangler.json');
	const { assets } = JSON.parse(readFileSync(configPath, 'utf8')) as { assets: { directory: string } };
	const directory = resolve(dirname(configPath), assets.directory);
	for (const path of paths) {
		const relative = path.slice(1) + (path.endsWith('/') ? 'index.html' : '');
		expect(existsSync(resolve(directory, relative)), `built asset for ${path}`).toBe(true);
	}
}

const parser = new XMLParser({
	ignoreAttributes: false,
	parseTagValue: false,
	isArray: name => ['sitemap', 'url', 'item'].includes(name),
});

async function getXml<T>(request: APIRequestContext, path: string, mime: RegExp) {
	const response = await request.get(path, { maxRedirects: 0 });
	expect(response.status(), path).toBe(200);
	expect(response.headers()['content-type'], path).toMatch(mime);
	const xml = await response.text();
	expect(XMLValidator.validate(xml), path).toBe(true);
	return { xml, document: parser.parse(xml) as T };
}

export async function readSitemap(request: APIRequestContext, origin: string) {
	const indexPath = '/sitemap-index.xml';
	const robots = await request.get('/robots.txt', { maxRedirects: 0 });
	expect(robots.status()).toBe(200);
	expect(robots.headers()['content-type']).toMatch(/^text\/plain\b/);
	expect((await robots.text()).trim().split(/\r?\n/).filter(Boolean)).toEqual([
		'User-agent: *', 'Allow: /', `Sitemap: ${origin}${indexPath}`,
	]);

	const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
	const mime = /^(application|text)\/xml\b/;
	const { document: { sitemapindex } } = await getXml<{
		sitemapindex: { '@_xmlns': string; sitemap: { loc: string }[] };
	}>(request, indexPath, mime);
	expect(sitemapindex['@_xmlns']).toBe(namespace);
	expect(sitemapindex.sitemap.length).toBeGreaterThan(0);
	const children = sitemapindex.sitemap.map(entry => entry.loc);
	expect(new Set(children).size).toBe(children.length);
	const urls: string[] = [];
	for (const url of children.map(value => new URL(value))) {
		expect(url.origin).toBe(origin);
		expect(url.pathname).toMatch(/^\/sitemap-\d+\.xml$/);
		expect(url.search + url.hash).toBe('');
		const { document: { urlset } } = await getXml<{
			urlset: { '@_xmlns': string; url: { loc: string; lastmod?: string; priority?: string; changefreq?: string }[] };
		}>(request, url.pathname, mime);
		expect(urlset['@_xmlns']).toBe(namespace);
		for (const entry of urlset.url) {
			expect(entry.lastmod).toBeUndefined();
			expect(entry.priority).toBeUndefined();
			expect(entry.changefreq).toBeUndefined();
			urls.push(entry.loc);
		}
	}
	expect(new Set(urls).size).toBe(urls.length);
	expect(urls.length).toBeGreaterThan(0);
	return urls;
}

type RssItem = {
	title: string;
	description: string;
	link: string;
	pubDate?: string;
	guid: { '#text': string; '@_isPermaLink': string };
	'content:encoded'?: string;
};
type Rss = { rss: { '@_version': string; channel: { title: string; description: string; link: string; item: RssItem[] } } };
const rssMime = /^application\/rss\+xml; charset=utf-8$/;

export async function readRss(request: APIRequestContext, path = '/rss.xml') {
	const { xml, document } = await getXml<Rss>(request, path, rssMime);
	expect(document.rss['@_version']).toBe('2.0');
	return { xml, channel: document.rss.channel };
}

export async function expectFeedRedirects(request: APIRequestContext, canonicalXml: string) {
	for (const alias of ['/feed', '/feed/']) {
		for (const query of ['', '?ref=abc&i=2']) {
			const response = await request.get(alias + query, { maxRedirects: 0 });
			expect(response.status(), alias + query).toBe(301);
			const location = response.headers().location;
			expect(location).toBe('/rss.xml' + query);
			const target = await readRss(request, location);
			expect(target.xml).toBe(canonicalXml);
		}
	}
}

export async function expectHead(
	page: Page,
	request: APIRequestContext,
	{ origin, path, siteTitle, image, card }: {
		origin: string; path: string; siteTitle: string; image: string; card: 'summary' | 'summary_large_image';
	},
) {
	const canonical = origin + path;
	const preview = new URL(image, origin);
	expect(preview.protocol).toBe('https:');
	const head = page.locator('head');
	await expect(head.locator('title')).toHaveCount(1);
	const title = await page.title();
	const description = await head.locator('meta[name="description"]').getAttribute('content');
	expect(title.trim()).not.toBe('');
	expect(title).not.toContain('[object Object]');
	expect(description?.trim()).toBeTruthy();
	const meta = {
		title,
		description: description!,
		'og:type': 'website',
		'og:url': canonical,
		'og:title': title,
		'og:description': description!,
		'og:image': preview.href,
		'twitter:card': card,
		'twitter:url': canonical,
		'twitter:title': title,
		'twitter:description': description!,
		'twitter:image': preview.href,
	};
	for (const [name, value] of Object.entries(meta)) {
		const attribute = name.startsWith('og:') ? 'property' : 'name';
		const other = attribute === 'property' ? 'name' : 'property';
		const locator = head.locator(`meta[${attribute}="${name}"]`);
		await expect(locator).toHaveCount(1);
		await expect(locator).toHaveAttribute('content', value);
		await expect(head.locator(`meta[${other}="${name}"]`)).toHaveCount(0);
	}
	await expect(head.locator('link[rel="canonical"]')).toHaveCount(1);
	await expect(head.locator('link[rel="canonical"]')).toHaveAttribute('href', canonical);
	await expect(head.locator('link[rel="sitemap"]')).toHaveCount(1);
	await expect(head.locator('link[rel="sitemap"]')).toHaveAttribute('href', '/sitemap-index.xml');
	const feed = head.locator('link[rel="alternate"][type="application/rss+xml"]');
	await expect(feed).toHaveCount(1);
	await expect(feed).toHaveAttribute('href', `${origin}/rss.xml`);
	await expect(feed).toHaveAttribute('title', siteTitle);
	if (preview.origin === origin) {
		const asset = await request.get(preview.pathname + preview.search, { maxRedirects: 0 });
		expect(asset.status()).toBe(200);
		expect(asset.headers()['content-type']).toMatch(/^image\//);
	}
}
