// Index of the JSON fixtures extracted from the Meshy v2 docs (scripts/extract-fixtures.mjs),
// plus a few v1 task objects in fixtures/v1 for the code that still reads v1 shapes
// (v1 webhooks, items from older runs). Static imports keep the tests free of fs access.
import type { IDataObject } from 'n8n-workflow';
import f0 from './fixtures/animation-library.list.json';
import f1 from './fixtures/animations.create.json';
import f2 from './fixtures/animations.get.json';
import f3 from './fixtures/balance.get.json';
import f4 from './fixtures/convert.create.json';
import f5 from './fixtures/convert.get.json';
import f6 from './fixtures/image-to-3d.create.json';
import f7 from './fixtures/image-to-3d.get.json';
import f8 from './fixtures/image-to-image.create.json';
import f9 from './fixtures/image-to-image.get.json';
import f10 from './fixtures/multi-image-to-3d.create.json';
import f11 from './fixtures/multi-image-to-3d.get.json';
import f12 from './fixtures/print-analyze.create.json';
import f13 from './fixtures/print-analyze.get.json';
import f14 from './fixtures/print-multi-color.create.json';
import f15 from './fixtures/print-multi-color.get.json';
import f16 from './fixtures/print-repair.create.json';
import f17 from './fixtures/print-repair.get.json';
import f18 from './fixtures/print-split.create.json';
import f19 from './fixtures/print-split.get.json';
import f20 from './fixtures/relief.create.json';
import f21 from './fixtures/relief.get.json';
import f22 from './fixtures/remesh.create.json';
import f23 from './fixtures/remesh.get.json';
import f24 from './fixtures/resize.create.json';
import f25 from './fixtures/resize.get.json';
import f26 from './fixtures/retexture.create.json';
import f27 from './fixtures/retexture.get.json';
import f28 from './fixtures/rigging-check.create.json';
import f29 from './fixtures/rigging-check.get.json';
import f30 from './fixtures/rigging.create.json';
import f31 from './fixtures/rigging.get.json';
import f32 from './fixtures/tasks.failed.json';
import f33 from './fixtures/tasks.list.json';
import f34 from './fixtures/text-to-3d.create.json';
import f35 from './fixtures/text-to-3d.get.json';
import f36 from './fixtures/text-to-image.create.json';
import f37 from './fixtures/text-to-image.get.json';
import f38 from './fixtures/usage.list.json';
import f39 from './fixtures/uv-unwrap.create.json';
import f40 from './fixtures/uv-unwrap.get.json';
// Written by hand from the response schemas in openapi.yaml: the vendored docs have no example.
import f41 from './fixtures/model-edit.create.json';
import f42 from './fixtures/model-edit.get.json';
import f43 from './fixtures/video-to-motion.create.json';
import f44 from './fixtures/video-to-motion.get.json';
import v0 from './fixtures/v1/animations.get.json';
import v1 from './fixtures/v1/image-to-3d.get.json';
import v2 from './fixtures/v1/relief.get.json';
import v3 from './fixtures/v1/rigging.get.json';
import v4 from './fixtures/v1/text-to-3d.get.json';
import v5 from './fixtures/v1/text-to-image.get.json';

const ALL: Record<string, unknown> = {
	'animation-library.list': f0,
	'animations.create': f1,
	'animations.get': f2,
	'balance.get': f3,
	'convert.create': f4,
	'convert.get': f5,
	'image-to-3d.create': f6,
	'image-to-3d.get': f7,
	'image-to-image.create': f8,
	'image-to-image.get': f9,
	'multi-image-to-3d.create': f10,
	'multi-image-to-3d.get': f11,
	'print-analyze.create': f12,
	'print-analyze.get': f13,
	'print-multi-color.create': f14,
	'print-multi-color.get': f15,
	'print-repair.create': f16,
	'print-repair.get': f17,
	'print-split.create': f18,
	'print-split.get': f19,
	'relief.create': f20,
	'relief.get': f21,
	'remesh.create': f22,
	'remesh.get': f23,
	'resize.create': f24,
	'resize.get': f25,
	'retexture.create': f26,
	'retexture.get': f27,
	'rigging-check.create': f28,
	'rigging-check.get': f29,
	'rigging.create': f30,
	'rigging.get': f31,
	'tasks.failed': f32,
	'tasks.list': f33,
	'text-to-3d.create': f34,
	'text-to-3d.get': f35,
	'text-to-image.create': f36,
	'text-to-image.get': f37,
	'usage.list': f38,
	'uv-unwrap.create': f39,
	'uv-unwrap.get': f40,
	'model-edit.create': f41,
	'model-edit.get': f42,
	'video-to-motion.create': f43,
	'video-to-motion.get': f44,
};

const V1: Record<string, unknown> = {
	'animations.get': v0,
	'image-to-3d.get': v1,
	'relief.get': v2,
	'rigging.get': v3,
	'text-to-3d.get': v4,
	'text-to-image.get': v5,
};

/** Family value in the node -> fixture file prefix. */
export const FIXTURE_NAMES: Record<string, string> = {
	textTo3d: 'text-to-3d',
	imageTo3d: 'image-to-3d',
	multiImageTo3d: 'multi-image-to-3d',
	modelEdit: 'model-edit',
	retexture: 'retexture',
	videoToMotion: 'video-to-motion',
	remesh: 'remesh',
	convert: 'convert',
	resize: 'resize',
	uvUnwrap: 'uv-unwrap',
	rigging: 'rigging',
	riggingCheck: 'rigging-check',
	animation: 'animations',
	textToImage: 'text-to-image',
	imageToImage: 'image-to-image',
	printMultiColor: 'print-multi-color',
	printSplit: 'print-split',
	relief: 'relief',
	printRepair: 'print-repair',
	printAnalyze: 'print-analyze',
};

/** A v2 fixture: `<name>.get` (a SUCCEEDED task), `<name>.create` (the 202 body) and so on. */
export function loadFixture(name: string, kind: 'get' | 'create' | 'list' | 'failed'): IDataObject {
	const data = ALL[`${name}.${kind}`];
	if (!data) throw new Error(`Missing fixture ${name}.${kind}.json`);
	return structuredClone(data) as IDataObject;
}

/** A v1 task object (Meshy API v1 shape), from fixtures/v1. */
export function loadV1Fixture(name: string): IDataObject {
	const data = V1[`${name}.get`];
	if (!data) throw new Error(`Missing fixture v1/${name}.get.json`);
	return structuredClone(data) as IDataObject;
}

export function loadArray(name: string): IDataObject[] {
	return structuredClone((ALL[name] ?? []) as IDataObject[]);
}
