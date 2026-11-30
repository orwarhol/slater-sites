import type { APIRoute } from "astro";

// Preserve the original query on the permanent redirect to the static feed.
export const prerender = false;

export const GET: APIRoute = ({ redirect, url }) =>
	redirect(`/rss.xml${url.search}`, 301);
