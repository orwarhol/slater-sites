import { describe, expect, it } from 'vitest';
import { resolveSocialImage } from '../../src/utils/socialImage';

const site = new URL('https://iancharlesslater.com');

describe('social preview image', () => {
	it.each([undefined, '', ' \t '])('uses the wide fallback for %j', (image) => {
		const { url, card } = resolveSocialImage(image, site);
		expect(url.href).toBe('https://iancharlesslater.com/blog-placeholder-1.jpg');
		expect(card).toBe('summary_large_image');
	});

	it('uses a compact card for the explicit square profile photo', () => {
		const { url, card } = resolveSocialImage(' /ian-slater-profile-photo.jpg ', site);
		expect(url.href).toBe('https://iancharlesslater.com/ian-slater-profile-photo.jpg');
		expect(card).toBe('summary');
	});

	it('preserves an explicit remote image and uses a compact card', () => {
		const image = 'https://images.example.org/blog-placeholder-1.jpg?revision=2';
		const { url, card } = resolveSocialImage(image, site);
		expect(url.href).toBe(image);
		expect(card).toBe('summary');
	});
});
