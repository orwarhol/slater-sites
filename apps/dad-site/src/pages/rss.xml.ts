import type { APIRoute } from 'astro';
import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';

export const GET: APIRoute = async ({ site }) => {
	if (!site) throw new Error('RSS requires a configured site URL.');

	const [poems, novels] = await Promise.all([getCollection('poetry'), getCollection('novels')]);
	const items = [
		...poems.map(({ id, data }) => ({
			title: data.title,
			description: data.excerpt,
			pubDate: data.date,
			link: `/poetry/${id}/`,
		})),
		...novels.map(({ id, data }) => ({
			title: data.title,
			description: data.synopsis,
			pubDate: data.publicationDate,
			link: `/novels-movies/${id}/`,
		})),
	];
	items.sort((a, b) => {
		const difference = (b.pubDate?.getTime() ?? -Infinity) - (a.pubDate?.getTime() ?? -Infinity);
		return difference || a.link.localeCompare(b.link, 'en');
	});

	const response = await rss({ site, title: SITE_TITLE, description: SITE_DESCRIPTION, items });
	response.headers.set('Content-Type', 'application/rss+xml; charset=utf-8');
	return response;
};
