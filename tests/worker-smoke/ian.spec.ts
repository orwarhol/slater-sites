import { test, expect } from '@playwright/test';
import { XMLValidator } from 'fast-xml-parser';
import {
	captureErrors,
	expectNoPageErrors,
	expectWellFormedContent,
	gotoOk,
} from './helpers';
import { expectFeedRedirects, expectHead, expectStaticAssets, readCollection, readRss, readSitemap } from './discovery';

/**
 * Built-Worker smoke tests for ian-site.
 *
 * These run against the *production build* served through the generated
 * Cloudflare Worker (wrangler dev), not the Astro dev server. They exist to
 * catch regressions that only manifest in the built/deployed output — most
 * notably the `[object Object]` prerender defect that a dev-only smoke missed.
 */

test.describe('ian-site built worker', () => {
	test('homepage renders well-formed primary content', async ({ page }) => {
		const errors = captureErrors(page);
		await gotoOk(page, '/');

		await expect(page.locator('h1', { hasText: 'Ian Slater' })).toBeVisible();
		// Recognizable biography content.
		await expect(page.locator('body')).toContainText('Ian Charles Slater');
		// Latest-project section is present when project content exists.
		const latest = page.locator('.featured-project');
		await expect(latest).toBeVisible();
		// The featured project must have a real, human-readable title (not empty
		// and not a malformed object serialization).
		const projectTitle = (
			await latest.locator('.project-title').innerText()
		).trim();
		expect(projectTitle.length).toBeGreaterThan(0);
		expect(projectTitle).not.toContain('[object Object]');
		// Intended navigation + footer.
		await expect(page.locator('header')).toBeVisible();
		await expect(page.locator('footer')).toBeVisible();

		await expectWellFormedContent(page);
		expectNoPageErrors(errors);
	});

	const origin = 'https://iancharlesslater.com';
	const lists = ['/', '/blog/', '/projects/', '/gallery/'];
	const fallbackImage = '/blog-placeholder-1.jpg';
	const profileImage = '/ian-slater-profile-photo.jpg';
	const blog = readCollection<{ title: string; description: string; pubDate: string; heroImage?: string; seoDescription?: string }>('ian-site', 'blog');
	const projects = readCollection<{ heroImage?: string }>('ian-site', 'projects');
	const [resume] = readCollection<{ heroImage?: string; seoTitle: string; seoDescription: string }>('ian-site', 'resume');
	const detailPages = [
		...blog.map(({ id, data }) => ({ path: `/blog/${id}/`, image: data.heroImage?.trim() || fallbackImage })),
		...projects.map(({ id, data }) => ({ path: `/projects/${id}/`, image: data.heroImage?.trim() || fallbackImage })),
	];
	const publicPaths = [...lists, ...detailPages.map(({ path }) => path)];

	test.describe('ian-site native metadata and discovery', () => {
		for (const { path, image } of [
			...lists.map(path => ({ path, image: profileImage })),
			...detailPages,
			{ path: '/resume/', image: resume.data.heroImage?.trim() || fallbackImage },
		]) {
			test(`${path} has one consistent, production-origin head`, async ({ page, request }) => {
				const errors = captureErrors(page);
				const response = await gotoOk(page, `${path}?ref=preview&i=2`);
				expect(response.status()).toBe(200);
				expect(response.headers()['content-type']).toContain('text/html');
				const card = image === fallbackImage ? 'summary_large_image' : 'summary';
				await expectHead(page, request, { origin, path, siteTitle: 'Ian Slater', image, card });
				expectNoPageErrors(errors);
			});
		}

		test('blog and résumé SEO overrides still take precedence', async ({ page }) => {
			const post = blog.find(({ id }) => id === 'hello-world-again')!;
			await gotoOk(page, '/blog/hello-world-again/');
			await expect(page.locator('main h1')).toHaveText(post.data.title);
			await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', post.data.seoDescription!);
			await gotoOk(page, '/resume/');
			await expect(page).toHaveTitle(resume.data.seoTitle);
			await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', resume.data.seoDescription);
		});

		test('generated sitemap index and all children contain exactly the canonical public pages', async ({ request, page }) => {
			expectStaticAssets('ian-site', [...publicPaths, '/resume/', '/rss.xml']);
			const urls = await readSitemap(request, origin);
			expect(urls.sort()).toEqual(publicPaths.map(path => new URL(path, origin).href).sort());
			// Check one URL per content type and each public index through the Worker.
			for (const path of [...lists, '/blog/hello-world-again/', '/projects/hattie/']) {
				const response = await request.get(path, { maxRedirects: 0 });
				expect(response.status(), path).toBe(200);
				expect(response.headers()['content-type']).toContain('text/html');
				await page.goto(path);
				await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', origin + path);
				await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
			}
		});

		test('built Worker RSS stays blog-only and feed aliases redirect once with query preservation', async ({ request }) => {
			const { xml, channel } = await readRss(request);
			expect(channel.title).toBe('Ian Slater');
			expect(channel.link).toBe(origin + '/');
			const expected = blog.map(({ id, data }) => ({
				link: new URL(`/blog/${id}/`, origin).href,
				title: data.title,
				description: data.description.trim(),
				pubDate: new Date(data.pubDate).toUTCString(),
			})).sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate));
			// Ian's existing feed specifies descending dates only. Preserve that policy
			// while comparing the full set independently of order within equal dates.
			expect(channel.item.map(item => Date.parse(item.pubDate!))).toEqual(expected.map(item => Date.parse(item.pubDate)));
			expect([...channel.item].sort((a, b) => a.link.localeCompare(b.link))).toEqual(
				expected.sort((a, b) => a.link.localeCompare(b.link)).map(item => ({
					...item,
					guid: { '#text': item.link, '@_isPermaLink': 'true' },
				})),
			);
			const representative = await request.get('/blog/hello-world-again/', { maxRedirects: 0 });
			expect(representative.status()).toBe(200);
			await expectFeedRedirects(request, xml);
		});

		test('legacy photography and sitemap routes remain HTTP redirects in the Worker', async ({ request }) => {
			for (const query of ['', '?ref=abc']) {
				const sitemap = await request.get('/sitemap.xml' + query, { maxRedirects: 0 });
				expect(sitemap.status()).toBe(301);
				expect(sitemap.headers().location).toBe('/sitemap-index.xml' + query);
				const target = await request.get(sitemap.headers().location, { maxRedirects: 0 });
				expect(target.status()).toBe(200);
				expect(target.headers()['content-type']).toContain('xml');
				expect(XMLValidator.validate(await target.text())).toBe(true);

				const photography = await request.get('/photography' + query, { maxRedirects: 0 });
				expect(photography.status()).toBe(301);
				expect(photography.headers().location).toBe('/gallery' + query);
				const gallery = await request.get(photography.headers().location);
				expect(gallery.status()).toBe(200);
				expect(new URL(gallery.url()).pathname).toBe('/gallery/');
				expect(new URL(gallery.url()).search).toBe(query);
			}
			const unknown = await request.get('/unmatched-page', { maxRedirects: 0 });
			expect(unknown.status()).toBe(404);
		});

		test('gallery keyboard navigation and resume controls remain interactive', async ({ page }) => {
			const errors = captureErrors(page);
			await gotoOk(page, '/gallery/?i=1');
			const image = page.locator('#mainImage');
			const first = await image.getAttribute('src');
			await page.keyboard.press('ArrowRight');
			await expect(image).not.toHaveAttribute('src', first!);
			await page.keyboard.press('ArrowLeft');
			await expect(image).toHaveAttribute('src', first!);
			await gotoOk(page, '/resume');
			await expect(page.locator('#deck-dots button.is-active')).toHaveCount(1);
			await page.click('#next-btn');
			await expect(page.locator('#deck-dots button').nth(1)).toHaveAttribute('aria-pressed', 'true');
			await page.locator('#deck-stage').focus();
			await page.keyboard.press('ArrowLeft');
			await expect(page.locator('#deck-dots button').first()).toHaveAttribute('aria-pressed', 'true');
			expectNoPageErrors(errors);
		});
	});

	test('projects listing renders well-formed content', async ({ page }) => {
		const errors = captureErrors(page);
		await gotoOk(page, '/projects/');
		await expectWellFormedContent(page);
		expectNoPageErrors(errors);
	});
});
