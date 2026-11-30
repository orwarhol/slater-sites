import { test, expect } from '@playwright/test';
import {
	captureErrors,
	expectNoPageErrors,
	expectWellFormedContent,
	gotoOk,
} from './helpers';
import { expectFeedRedirects, expectHead, expectStaticAssets, readCollection, readRss, readSitemap } from './discovery';

/**
 * Built-Worker smoke tests for dad-site's static pages and runtime redirects.
 *
 * Runs against the production build served through the generated Cloudflare
 * Worker (wrangler dev), exercising representative poetry and novels/movies
 * routes affected by the Astro 7 migration.
 */

test.describe('dad-site built worker', () => {
	test('homepage renders well-formed content with primary navigation', async ({
		page,
	}) => {
		const errors = captureErrors(page);
		await gotoOk(page, '/');

		await expect(page.locator('h1', { hasText: 'Welcome' })).toBeVisible();
		await expect(page.locator('body')).toContainText('Charles Slater');
		// Site chrome + primary navigation.
		await expect(page.locator('header nav')).toBeVisible();
		await expect(page.locator('a[href="/poetry"]').first()).toBeVisible();
		await expect(
			page.locator('a[href="/novels-movies"]').first(),
		).toBeVisible();

		await expectWellFormedContent(page);
		expectNoPageErrors(errors);
	});

	const origin = 'https://charlesslater.com';
	const defaultImage = '/charles-portrait.jpg';
	const cover = '/cutting-in-cover-shelley-slater-2015_web.jpg';
	const poetry = readCollection<{ title: string; excerpt: string; date: string; tags?: string[] }>('dad-site', 'poetry');
	const novels = readCollection<{ title: string; synopsis: string; publicationDate?: string }>('dad-site', 'novels');
	const lists = ['/', '/poetry/', '/novels-movies/', '/gallery/'];

	for (const [requestPath, path, image] of [
		['/', '/', defaultImage],
		['/poetry', '/poetry/', defaultImage],
		['/novels-movies/', '/novels-movies/', defaultImage],
		['/gallery', '/gallery/', defaultImage],
		['/poetry/historical-perspective', '/poetry/historical-perspective/', defaultImage],
		['/novels-movies/cutting-in', '/novels-movies/cutting-in/', cover],
		['/poetry/tags/theatre/', '/poetry/tags/theatre/', defaultImage],
	]) {
		test(`${requestPath} has one consistent, production-origin head`, async ({ page, request }) => {
			const errors = captureErrors(page);
			const query = '?ref=preview&i=2';
			const response = await gotoOk(page, requestPath + query);
			expect(response.status()).toBe(200);
			expect(response.headers()['content-type']).toContain('text/html');
			// The gallery may rewrite its selection query after navigation.
			const resolved = new URL(response.url());
			expect(resolved.pathname).toBe(path);
			expect(resolved.search).toBe(query);
			await expectHead(page, request, { origin, path, siteTitle: 'Charles Slater', image, card: 'summary' });
			await expectWellFormedContent(page);
			expectNoPageErrors(errors);
		});
	}

	// Build with TZ=America/Los_Angeles to exercise the UTC date-only contract.
	test('prerendered calendar dates agree with editorial dates and RSS', async ({ page }) => {
		await gotoOk(page, '/poetry/historical-perspective/');
		await expect(page.locator('main time')).toHaveText('December 29, 2004');
		await gotoOk(page, '/novels-movies/cutting-in/');
		await expect(page.locator('main time')).toHaveText('October 30, 2015');
		await gotoOk(page, '/poetry/');
		const years = await page.locator('.year-group').evaluateAll(groups =>
			Object.fromEntries(groups.flatMap(group => {
				const year = group.querySelector('.year-label')?.textContent?.trim();
				return Array.from(group.querySelectorAll('a.poem-title')).map(link => [
					link.getAttribute('href'), year,
				]);
			})));
		expect(years).toEqual(Object.fromEntries(poetry.map(({ id, data }) => [
			`/poetry/${id}`, String(new Date(data.date).getUTCFullYear()),
		])));
		await gotoOk(page, '/poetry/tags/family/');
		const tagYears = await page.locator('a.poem-link').evaluateAll(links =>
			Object.fromEntries(links.map(link => [link.getAttribute('href'),
				link.parentElement?.querySelector('.tag-poem-year')?.textContent?.trim(),
			])));
		expect(tagYears).toEqual(Object.fromEntries(poetry.filter(({ data }) =>
			(data.tags ?? []).some(tag => tag.trim().toLowerCase() === 'family')).map(({ id, data }) => [
			`/poetry/${id}`, `/ ${new Date(data.date).getUTCFullYear()}`,
		])));
	});

	test('sitemap matches the built public HTML for every poem, work and tag', async ({ request }) => {
		// One archive per routable tag slug, including any spelling variants that collapse to that slug.
		const tags = new Set(poetry.flatMap(({ data }) => (data.tags ?? []).map(tag => tag.toLowerCase().trim()
			.replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, ''))));
		const paths = [
			...lists,
			...poetry.map(({ id }) => `/poetry/${id}/`),
			...novels.map(({ id }) => `/novels-movies/${id}/`),
			...[...tags].map(tag => `/poetry/tags/${tag}/`),
		];
		expectStaticAssets('dad-site', [...paths, '/rss.xml']);
		const urls = await readSitemap(request, origin);
		expect(urls.sort()).toEqual(paths.map(path => new URL(path, origin).href).sort());
	});

	test('RSS publishes all works with editorial excerpts, dates and permanent canonical links', async ({ request }) => {
		const { xml, channel } = await readRss(request);
		expect(channel.title).toBe('Charles Slater');
		expect(channel.description).toBe('Poet and Novelist');
		expect(channel.link).toBe(origin + '/');
		const expected = [
			...poetry.map(({ id, data }) => ({
				path: `/poetry/${id}/`, title: data.title, description: data.excerpt, date: data.date,
			})),
			...novels.map(({ id, data }) => ({
				path: `/novels-movies/${id}/`, title: data.title, description: data.synopsis, date: data.publicationDate,
			})),
		];
		const dated = expected.filter(item => item.date).sort((a, b) =>
			Date.parse(b.date!) - Date.parse(a.date!) || a.path.localeCompare(b.path, 'en'));
		const undated = expected.filter(item => !item.date).sort((a, b) => a.path.localeCompare(b.path, 'en'));
		expect(channel.item).toEqual([...dated, ...undated].map(({ path, title, description, date }) => {
			const link = new URL(path, origin).href;
			return {
				title,
				description: description.trim(),
				link,
				...(date ? { pubDate: new Date(date).toUTCString() } : {}),
				guid: { '#text': link, '@_isPermaLink': 'true' },
			};
		}));
		const film = channel.item.find(item => item.title === 'The Bus Ride');
		expect(film).toBeDefined();
		expect(film?.pubDate).toBeUndefined();
		expect(channel.item.find(item => item.title === 'Cutting In')?.pubDate).toBeDefined();
		// This checked-in excerpt contains an HTML entity that must be escaped for RSS XML.
		const entity = channel.item.find(item => item.link.endsWith('/a-letter-to-myself/'));
		expect(entity?.description).toContain('&nbsp;');
		expect(xml).toContain('&amp;nbsp;');
		await expectFeedRedirects(request, xml);
	});

	test('legacy exact, wildcard and dated redirects keep HTTP status, destination and query', async ({ request }) => {
		for (const [from, to] of [
			['/books', '/novels-movies'],
			['/novels', '/novels-movies'],
			['/bio', '/'],
			['/poems/historical-perspective', '/poetry/historical-perspective'],
			['/novels/cutting-in', '/novels-movies/cutting-in'],
			['/poetry/2004/12/historical-perspective', '/poetry/historical-perspective'],
			['/poetry/2005/01/boxes-of-childhood-at-the-curb', '/poetry/boxes-of-childhood-at-the-curb'],
			['/poetry/2005/1/boxes-of-childhood-at-the-curb', '/poetry/boxes-of-childhood-at-the-curb'],
		]) {
			const query = '?ref=legacy&i=2';
			const response = await request.get(from + query, { maxRedirects: 0 });
			expect(response.status(), from).toBe(301);
			expect(response.headers().location).toBe(to + query);
			const target = await request.get(to + query);
			expect(target.status(), to).toBe(200);
			expect(new URL(target.url()).search).toBe(query);
		}
	});

	test('static page and asset routes win, while missing paths produce a genuine 404', async ({ request }) => {
		for (const path of [
			'/unmatched-page', '/poetry/unmatched-poem', '/novels-movies/unmatched-work', '/poetry/tags/unmatched-tag',
		]) {
			const response = await request.get(path, { maxRedirects: 0 });
			expect(response.status(), path).toBe(404);
			expect(response.headers().location).toBeUndefined();
		}
		for (const path of ['/gallery/', '/poetry/historical-perspective/', '/novels-movies/cutting-in/', '/poetry/tags/theatre/']) {
			const response = await request.get(path, { maxRedirects: 0 });
			expect(response.status(), path).toBe(200);
			expect(response.headers()['content-type']).toContain('text/html');
			expect(await response.text(), path).toContain(`rel="canonical" href="${origin}${path}"`);
		}
		const response = await request.get(cover, { maxRedirects: 0 });
		expect(response.status()).toBe(200);
		expect(response.headers()['content-type']).toMatch(/^image\/jpeg\b/);
	});

	test('Cutting In keeps its visible cover and The Bus Ride retains its player and body', async ({ page, request }) => {
		await gotoOk(page, '/novels-movies/cutting-in/');
		await expect(page.locator('main h1')).toHaveText('Cutting In');
		const visibleCover = page.locator('.novel-cover img');
		await expect(visibleCover).toHaveAttribute('src', cover);
		await expect(visibleCover).toHaveAttribute('alt', /Cutting In/);

		await page.route('https://*.cloudflarestream.com/**', route =>
			route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Stream test</title>' }));
		const path = '/novels-movies/the-bus-ride/';
		const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
		expect(response?.status()).toBe(200);
		expect(response?.url()).toBe(new URL(path, page.url()).href);
		await expect(page.locator('main h1')).toHaveText('The Bus Ride');
		await expect(page.locator('main iframe')).toHaveCount(1);
		await expect(page.locator('main iframe')).toHaveAttribute('src', /^https:\/\/[^/]+\.cloudflarestream\.com\/[^/]+\/iframe\?/);
		await expect(page.getByRole('heading', { name: 'Production credits' })).toBeVisible();
		await expectHead(page, request, { origin, path, siteTitle: 'Charles Slater', image: defaultImage, card: 'summary' });
		await expectWellFormedContent(page);
	});

	test('gallery keeps its query-selected photo and keyboard navigation', async ({ page }) => {
		await gotoOk(page, '/gallery?i=2');
		const image = page.locator('#mainImage');
		await expect(page.locator('#currentIndex')).toHaveText('2');
		const initial = await image.getAttribute('src');
		await page.keyboard.press('ArrowLeft');
		await expect(page.locator('#currentIndex')).toHaveText('1');
		await expect(image).not.toHaveAttribute('src', initial!);
		await page.keyboard.press('ArrowRight');
		await expect(image).toHaveAttribute('src', initial!);
	});

	test('poetry listing renders well-formed content', async ({ page }) => {
		const errors = captureErrors(page);
		await gotoOk(page, '/poetry');
		await expect(page.locator('h1', { hasText: 'Poetry' })).toBeVisible();
		await expectWellFormedContent(page);
		expectNoPageErrors(errors);
	});

	test('novels-movies listing renders well-formed content', async ({ page }) => {
		const errors = captureErrors(page);
		await gotoOk(page, '/novels-movies/');
		await expect(
			page.locator('h1', { hasText: 'Novels and Movies' }),
		).toBeVisible();
		await expectWellFormedContent(page);
		expectNoPageErrors(errors);
	});

	// Prerendered route: /poetry/tags/[tag] sets `export const prerender = true`,
	// so it exercises the @astrojs/cloudflare prerenderer. Guards against the
	// default 'workerd' prerenderer serializing the body as "[object Object]".
	test('prerendered poetry tag page renders well-formed content', async ({
		page,
	}) => {
		const errors = captureErrors(page);
		await gotoOk(page, '/poetry/tags/theatre');
		await expect(page.locator('h1', { hasText: 'Tag:' })).toBeVisible();
		await expectWellFormedContent(page);
		expectNoPageErrors(errors);
	});
});

const decorativePoems = [
	['boxes-of-childhood-at-the-curb', 'house.png'],
	['sue-could-be-a-lion-tamer', 'marriage.png'],
	['international-sweetness', 'vanagon.png'],
	['historical-perspective', 'sand-dunes.png'],
	['working', 'carpentry.png'],
	['auditioning-shrew', 'rose.png'],
	['eureka', 'carpentry.png'],
] as const;

test.describe('dad-site decorative poetry headers', () => {
	test('renders and decodes the approved local illustrations without inline duplicates', async ({ page }) => {
		test.setTimeout(120_000);
		const errors = captureErrors(page);
		for (const [slug, filename] of decorativePoems) {
			await gotoOk(page, `/poetry/${slug}`);
			const wrapper = page.locator('.poem-header .decorative-image-wrap');
			await expect(wrapper, slug).toHaveCount(1);
			await expect(wrapper, slug).toHaveAttribute('aria-hidden', 'true');
			const image = wrapper.locator('img');
			await expect(image, slug).toHaveCount(1);
			await expect(page.locator('.poem-header img'), slug).toHaveCount(1);
			await expect(image, slug).toHaveAttribute('src', `/poetry/${filename}`);
			await expect(image, slug).toHaveAttribute('alt', '');
			const dimensions = await image.evaluate(async element => {
				const img = element as HTMLImageElement;
				await img.decode();
				return { complete: img.complete, width: img.naturalWidth, height: img.naturalHeight };
			});
			expect(dimensions.complete, slug).toBe(true);
			expect(dimensions.width, slug).toBeGreaterThan(0);
			expect(dimensions.height, slug).toBeGreaterThan(0);
			await expect(page.locator('.poem-content img'), slug).toHaveCount(0);
		}
		expectNoPageErrors(errors);
	});

	test('keeps responsive headers clear and artwork loaded in both reader modes', async ({ page }) => {
		test.setTimeout(120_000);
		const errors = captureErrors(page);
		for (const width of [1280, 390]) {
			await page.setViewportSize({ width, height: 900 });
			for (const [slug] of decorativePoems.filter(([name]) =>
				['boxes-of-childhood-at-the-curb', 'sue-could-be-a-lion-tamer', 'auditioning-shrew'].includes(name))) {
				await gotoOk(page, `/poetry/${slug}`);
				const wrapper = page.locator('.poem-header .decorative-image-wrap');
				const image = wrapper.locator('img');
				const heading = page.locator('.poem-header h1');
				const checkbox = page.locator('#dark-reader-toggle');
				for (const dark of [false, true]) {
					await checkbox.setChecked(dark);
					await expect(page.locator('[data-poetry-reader]')).toHaveClass(dark ? /is-dark/ : /^(?!.*\bis-dark\b).*$/);
					const box = await wrapper.boundingBox();
					const title = await heading.boundingBox();
					expect(box, `${slug} at ${width}px`).not.toBeNull();
					expect(title, `${slug} at ${width}px`).not.toBeNull();
					const size = width <= 600 ? 72 : 90;
					expect(box!.width, `${slug} at ${width}px`).toBe(size);
					expect(box!.height, `${slug} at ${width}px`).toBe(size);
					expect(title!.x + title!.width, `${slug} at ${width}px`).toBeLessThanOrEqual(box!.x);
					const state = await image.evaluate(element => {
						const img = element as HTMLImageElement;
						const title = document.querySelector('.poem-header h1');
						if (!title || !img.parentElement) throw new Error('Missing poem heading or image wrapper');
						const text = document.createRange();
						text.selectNodeContents(title);
						const illustration = img.parentElement.getBoundingClientRect();
						const textOverlapsImage = Array.from(text.getClientRects()).some(rect =>
							rect.right > illustration.left && rect.left < illustration.right
							&& rect.bottom > illustration.top && rect.top < illustration.bottom);
						const filters: string[] = [];
						for (let ancestor: HTMLElement | null = img; ancestor; ancestor = ancestor.parentElement) {
							const filter = getComputedStyle(ancestor).filter;
							if (filter !== 'none') filters.push(filter);
						}
						return {
							loaded: img.complete && img.naturalWidth > 0 && img.naturalHeight > 0,
							objectFit: getComputedStyle(img).objectFit,
							filters,
							textOverlapsImage,
							overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) > window.innerWidth,
						};
					});
					expect(state.loaded, slug).toBe(true);
					expect(state.objectFit, slug).toBe('contain');
					expect(state.filters, slug).toEqual([]);
					expect(state.textOverlapsImage, `${slug} at ${width}px`).toBe(false);
					expect(state.overflow, `${slug} at ${width}px`).toBe(false);
				}
			}
		}
		expectNoPageErrors(errors);
	});
});
