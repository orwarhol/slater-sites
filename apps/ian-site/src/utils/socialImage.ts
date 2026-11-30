const DEFAULT_IMAGE = '/blog-placeholder-1.jpg';

export function resolveSocialImage(image: string | undefined, site: URL | undefined) {
	const url = new URL(image?.trim() || DEFAULT_IMAGE, site);
	// The checked-in fallback is 960 × 480. Use a compact card for images
	// without a verified wide composition.
	const card = url.origin === site?.origin && url.pathname === DEFAULT_IMAGE
		? 'summary_large_image'
		: 'summary';
	return { url, card };
}
