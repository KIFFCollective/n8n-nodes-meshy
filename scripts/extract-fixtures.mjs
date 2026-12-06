// Pulls example task objects out of the vendored Meshy v2 docs into test fixtures.
// The docs examples are public and already scrubbed (signed URL parts are "***"),
// so they are safe to commit. Run: node scripts/extract-fixtures.mjs
//
// Writes, per family: <family>.create.json (the 202 task object, PENDING) and
// <family>.get.json (the richest SUCCEEDED task object). Also tasks.list.json,
// tasks.failed.json, usage.list.json, balance.get.json and animation-library.list.json.
// The v1 fixtures in test/fixtures/v1 are kept by hand for the v1-shape code paths.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const text = readFileSync(join(root, 'docs/vendor/llms-full.txt'), 'utf8');
const outDir = join(root, 'test/fixtures');
mkdirSync(outDir, { recursive: true });

// docs slug -> fixture prefix
const sections = {
	'text-to-3d': 'text-to-3d',
	'image-to-3d': 'image-to-3d',
	'multi-image-to-3d': 'multi-image-to-3d',
	remesh: 'remesh',
	convert: 'convert',
	resize: 'resize',
	'uv-unwrap': 'uv-unwrap',
	rigging: 'rigging',
	'rigging-check': 'rigging-check',
	animation: 'animations',
	retexture: 'retexture',
	'text-to-image': 'text-to-image',
	'image-to-image': 'image-to-image',
	'multi-color-print': 'print-multi-color',
	'analyze-printability': 'print-analyze',
	'repair-printability': 'print-repair',
	'auto-split': 'print-split',
	relief: 'relief',
	tasks: 'tasks',
	balance: 'balance',
	usage: 'usage',
};

const starts = [...text.matchAll(/^Source: https:\/\/docs\.meshy\.ai\/api\/v2\/([a-z0-9-]+)$/gm)];

const save = (name, data) => {
	// Scrub account ids embedded in asset paths.
	const json = JSON.stringify(data, null, '\t').replace(
		/(assets\.meshy\.ai\/)[0-9a-f-]{36}\//g,
		'$1***/',
	);
	writeFileSync(join(outDir, `${name}.json`), json + '\n');
};

for (let i = 0; i < starts.length; i++) {
	const slug = starts[i][1];
	const prefix = sections[slug];
	if (!prefix) continue;
	const body = text.slice(starts[i].index, starts[i + 1]?.index ?? text.length);

	const blocks = [];
	for (const m of body.matchAll(/```json\n([\s\S]*?)```/g)) {
		try {
			blocks.push(JSON.parse(m[1]));
		} catch {
			// Some doc blocks are request bodies with placeholders. Skip them.
		}
	}

	const isTask = (b) => b && typeof b === 'object' && !Array.isArray(b) && b.id && b.status;
	const written = [];
	const put = (name, data) => {
		save(`${prefix}.${name}`, data);
		written.push(name);
	};

	if (prefix === 'tasks') {
		const page = blocks.find((b) => b && Array.isArray(b.data));
		if (page) put('list', page);
		const failed = blocks.find((b) => isTask(b) && b.status === 'FAILED');
		if (failed) put('failed', failed);
	} else if (prefix === 'usage') {
		const page = blocks.find((b) => b && Array.isArray(b.data));
		if (page) put('list', page);
	} else if (prefix === 'balance') {
		const balance = blocks.find((b) => b && typeof b.balance === 'number');
		if (balance) put('get', balance);
	} else {
		const succeeded = blocks.filter((b) => isTask(b) && b.status === 'SUCCEEDED' && b.output);
		const created = blocks.find((b) => isTask(b) && b.status === 'PENDING');
		if (succeeded.length) {
			const richest = succeeded.sort(
				(a, b) => Object.keys(b.output).length - Object.keys(a.output).length,
			)[0];
			put('get', richest);
		}
		if (created) put('create', created);
		if (prefix === 'animations') {
			const library = blocks.find((b) => Array.isArray(b) && b.length > 0);
			if (library) save('animation-library.list', library);
		}
	}
	console.log(`${prefix}: ${written.join(', ') || 'nothing found'}`);
}
