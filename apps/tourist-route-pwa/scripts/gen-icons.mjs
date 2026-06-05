// Dependency-free PNG icon generator.
// Draws a rounded gradient tile with three route dots connected by a line.
// Outputs icon-192.png, icon-512.png, apple-touch-icon-180.png and a maskable variant.
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const outDir = join(dirname(fileURLToPath(import.meta.url)), "..", "icons");
mkdirSync(outDir, { recursive: true });

function crc32(buf) {
	let c = ~0;
	for (let i = 0; i < buf.length; i++) {
		c ^= buf[i];
		for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
	}
	return ~c >>> 0;
}

function chunk(type, data) {
	const t = Buffer.from(type, "ascii");
	const len = Buffer.alloc(4);
	len.writeUInt32BE(data.length, 0);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
	return Buffer.concat([len, t, data, crc]);
}

function encodePNG(width, height, rgba) {
	const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const ihdr = Buffer.alloc(13);
	ihdr.writeUInt32BE(width, 0);
	ihdr.writeUInt32BE(height, 4);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 6; // RGBA
	// rest 0 (compression, filter, interlace)
	const raw = Buffer.alloc((width * 4 + 1) * height);
	for (let y = 0; y < height; y++) {
		raw[y * (width * 4 + 1)] = 0; // filter: none
		rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
	}
	const idat = deflateSync(raw, { level: 9 });
	return Buffer.concat([sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", Buffer.alloc(0))]);
}

function mix(a, b, t) {
	return [
		Math.round(a[0] + (b[0] - a[0]) * t),
		Math.round(a[1] + (b[1] - a[1]) * t),
		Math.round(a[2] + (b[2] - a[2]) * t),
	];
}

function draw(size, maskable) {
	const buf = Buffer.alloc(size * size * 4);
	const top = [37, 99, 235]; // blue-600
	const bottom = [6, 182, 212]; // cyan-500
	const radius = maskable ? 0 : size * 0.22;
	// Stops (relative coords) connected by a path.
	const pts = [
		[0.28, 0.7],
		[0.5, 0.36],
		[0.74, 0.62],
	].map(([x, y]) => [x * size, y * size]);

	const set = (x, y, r, g, b, a) => {
		const i = (y * size + x) * 4;
		const ia = a / 255;
		buf[i] = Math.round(buf[i] * (1 - ia) + r * ia);
		buf[i + 1] = Math.round(buf[i + 1] * (1 - ia) + g * ia);
		buf[i + 2] = Math.round(buf[i + 2] * (1 - ia) + b * ia);
		buf[i + 3] = Math.max(buf[i + 3], a);
	};

	const inRounded = (x, y) => {
		if (radius <= 0) return true;
		const cx = Math.min(Math.max(x, radius), size - radius);
		const cy = Math.min(Math.max(y, radius), size - radius);
		const dx = x - cx;
		const dy = y - cy;
		return dx * dx + dy * dy <= radius * radius;
	};

	// Background gradient.
	for (let y = 0; y < size; y++) {
		const c = mix(top, bottom, y / size);
		for (let x = 0; x < size; x++) {
			if (inRounded(x, y)) set(x, y, c[0], c[1], c[2], 255);
		}
	}

	// Connecting line (dashed-ish solid) between stops.
	const lineW = size * 0.045;
	for (let s = 0; s < pts.length - 1; s++) {
		const [x0, y0] = pts[s];
		const [x1, y1] = pts[s + 1];
		const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
		for (let t = 0; t <= steps; t++) {
			const px = x0 + ((x1 - x0) * t) / steps;
			const py = y0 + ((y1 - y0) * t) / steps;
			for (let dy = -lineW; dy <= lineW; dy++) {
				for (let dx = -lineW; dx <= lineW; dx++) {
					if (dx * dx + dy * dy > lineW * lineW) continue;
					const x = Math.round(px + dx);
					const y = Math.round(py + dy);
					if (x >= 0 && y >= 0 && x < size && y < size && inRounded(x, y))
						set(x, y, 255, 255, 255, 235);
				}
			}
		}
	}

	// Stop dots (white with blue core).
	const r = size * 0.085;
	for (const [px, py] of pts) {
		for (let dy = -r - 2; dy <= r + 2; dy++) {
			for (let dx = -r - 2; dx <= r + 2; dx++) {
				const d = Math.hypot(dx, dy);
				const x = Math.round(px + dx);
				const y = Math.round(py + dy);
				if (x < 0 || y < 0 || x >= size || y >= size || !inRounded(x, y)) continue;
				if (d <= r) set(x, y, 255, 255, 255, 255);
				if (d <= r * 0.45) set(x, y, top[0], top[1], top[2], 255);
			}
		}
	}

	return encodePNG(size, size, buf);
}

const targets = [
	["icon-192.png", 192, false],
	["icon-512.png", 512, false],
	["icon-maskable-512.png", 512, true],
	["apple-touch-icon-180.png", 180, false],
];
for (const [name, size, maskable] of targets) {
	writeFileSync(join(outDir, name), draw(size, maskable));
	console.log("wrote", name);
}
