import type { IDataObject } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { FAMILIES, familyForType } from '../nodes/Meshy/families';
import { isV2Task, normalizeTask, toIso } from '../nodes/Meshy/normalize';
import { loadFixture, loadV1Fixture, FIXTURE_NAMES } from './fixtures';

const STABLE_KEYS = [
	'id',
	'family',
	'type',
	'status',
	'progress',
	'name',
	'model_urls',
	'thumbnail_url',
	'texture_urls',
	'error',
	'created_at',
	'finished_at',
	'expires_at',
	'consumed_credits',
	'raw',
];

describe('normalizeTask with v2 fixtures', () => {
	for (const family of FAMILIES) {
		const name = FIXTURE_NAMES[family.value];
		it(`${family.value}: get fixture normalises with the full output shape`, () => {
			const raw = loadFixture(name, 'get');
			expect(isV2Task(raw)).toBe(true);
			const task = normalizeTask(raw, family.value, family.output);
			expect(task.id).toBe(raw.id);
			expect(task.family).toBe(family.value);
			expect(task.status).toBe('SUCCEEDED');
			expect(task.raw).toBe(raw);
			expect(task.name).toBeNull();
			expect(task.created_at).toMatch(/^\d{4}-\d\d-\d\dT/);
			expect(task.finished_at).toMatch(/^\d{4}-\d\d-\d\dT/);
			for (const key of STABLE_KEYS) expect(task).toHaveProperty(key);
			if (family.output === 'image') expect(task.image_urls?.length).toBeGreaterThan(0);
			if (['model', 'rig', 'animation', 'motion'].includes(family.output)) {
				// Every model family's example has at least one downloadable model URL.
				expect(Object.keys(task.model_urls).length).toBeGreaterThan(0);
			}
		});

		it(`${family.value}: create fixture is a PENDING task object of this family`, () => {
			const created = loadFixture(name, 'create');
			expect(created.status).toBe('PENDING');
			expect(typeof created.id).toBe('string');
			expect(created.output).toBeNull();
			expect(familyForType(created.type)?.value).toBe(family.value);
		});
	}

	it('maps rigging output files into model_urls', () => {
		const task = normalizeTask(loadFixture('rigging', 'get'), 'rigging', 'rig');
		expect(Object.keys(task.model_urls).sort()).toEqual(['fbx', 'glb']);
		expect(task.model_urls.fbx).toContain('Character_output.fbx');
	});

	it('maps animation output files into model_urls', () => {
		const task = normalizeTask(loadFixture('animations', 'get'), 'animation', 'animation');
		expect(task.model_urls.fbx).toContain('.fbx');
		expect(task.model_urls.glb).toContain('.glb');
	});

	it('maps the motion clip into model_urls.glb', () => {
		const task = normalizeTask(loadFixture('video-to-motion', 'get'), 'videoToMotion', 'motion');
		expect(Object.keys(task.model_urls)).toEqual(['glb']);
		expect(task.model_urls.glb).toContain('motion.glb');
	});

	it('maps rig-check output into rigging_check', () => {
		const task = normalizeTask(loadFixture('rigging-check', 'get'), 'riggingCheck', 'rigCheck');
		expect(task.rigging_check).toBeDefined();
		expect(task.rigging_check.riggable).toBe(false);
		expect(task.rigging_check.animation_type).toBe('biped');
		expect(task.rigging_check.animatable).toBe(false);
		expect(task.rigging_check.reasons).toHaveLength(1);
		expect(task.rigging_check.reasons[0].code).toBe('limbs_not_separated');
		expect(task.rigging_check.reasons[0].message).toContain('T-pose');
	});

	it('reads model_urls, thumbnail and textures from output', () => {
		const raw = loadFixture('image-to-3d', 'get');
		const output = raw.output as IDataObject;
		const task = normalizeTask(raw, 'imageTo3d', 'model');
		expect(task.model_urls.glb).toBe((output.model_urls as IDataObject).glb);
		expect(task.thumbnail_url).toBe(output.thumbnail_url);
		expect(task.texture_urls).toEqual(output.texture_urls);
		expect(task.type).toBe('image-to-3d');
		expect(task.consumed_credits).toBe(raw.consumed_credits);
		expect(task.expires_at).toMatch(/^\d{4}-/);
	});

	it('surfaces a v2 task_error with type, code and doc_url', () => {
		const task = normalizeTask(loadFixture('tasks', 'failed'), 'convert', 'model');
		expect(task.status).toBe('FAILED');
		expect(task.error).toMatchObject({ type: 'invalid_input', code: 'invalid_input' });
		expect(task.error?.doc_url).toMatch(/^https:\/\/docs\.meshy\.ai/);
		expect(task.model_urls).toEqual({});
	});

	it('handles a v2 task that has not finished (output null, null timestamps)', () => {
		const task = normalizeTask(loadFixture('image-to-3d', 'create'), 'imageTo3d', 'model');
		expect(task.model_urls).toEqual({});
		expect(task.thumbnail_url).toBeNull();
		expect(task.finished_at).toBeNull();
		expect(task.expires_at).toBeNull();
		expect(task.error).toBeNull();
	});
});

describe('normalizeTask with v1 task objects', () => {
	it('reads v1 model tasks from the top level', () => {
		const raw = loadV1Fixture('image-to-3d');
		expect(isV2Task(raw)).toBe(false);
		const task = normalizeTask(raw, 'imageTo3d', 'model');
		expect(task.model_urls.glb).toBe((raw.model_urls as IDataObject).glb);
		expect(task.thumbnail_url).toBe(raw.thumbnail_url);
		for (const key of STABLE_KEYS) expect(task).toHaveProperty(key);
	});

	it('reads v1 rigging and animation files from result', () => {
		const rig = normalizeTask(loadV1Fixture('rigging'), 'rigging', 'rig');
		expect(Object.keys(rig.model_urls).sort()).toEqual(['fbx', 'glb']);
		const anim = normalizeTask(loadV1Fixture('animations'), 'animation', 'animation');
		expect(anim.model_urls.glb).toContain('.glb');
	});

	it('reads v1 image_urls', () => {
		const task = normalizeTask(loadV1Fixture('text-to-image'), 'textToImage', 'image');
		expect(task.image_urls?.length).toBeGreaterThan(0);
	});
});

describe('normalizeTask edge cases', () => {
	it('keeps only formats that are present and non-empty', () => {
		const raw: IDataObject = {
			id: 'x',
			status: 'SUCCEEDED',
			input: {},
			output: { model_urls: { glb: 'https://assets.meshy.ai/a.glb', fbx: '' } },
		};
		expect(normalizeTask(raw, 'remesh', 'model').model_urls).toEqual({
			glb: 'https://assets.meshy.ai/a.glb',
		});
	});

	it('drops null rig files', () => {
		const raw: IDataObject = {
			id: 'x',
			status: 'SUCCEEDED',
			output: {
				rigged_character_glb_url: 'https://assets.meshy.ai/a.glb',
				rigged_character_fbx_url: null,
			},
		};
		expect(normalizeTask(raw, 'rigging', 'rig').model_urls).toEqual({
			glb: 'https://assets.meshy.ai/a.glb',
		});
	});

	it('treats an empty task_error message as no error', () => {
		const raw: IDataObject = { id: 'x', status: 'SUCCEEDED', task_error: { message: '' } };
		expect(normalizeTask(raw, 'imageTo3d', 'model').error).toBeNull();
	});

	it('converts epoch ms to ISO, and 0 and null to null', () => {
		expect(toIso(1692771650657)).toBe('2023-08-23T06:20:50.657Z');
		expect(toIso(0)).toBeNull();
		expect(toIso(null)).toBeNull();
		expect(toIso(undefined)).toBeNull();
	});
});
