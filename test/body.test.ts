import type { IDataObject } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	buildCreateBody,
	splitList,
	toDataUri,
	V2_NODE_VERSION,
	type ParamReader,
} from '../nodes/Meshy/body';
import { FAMILIES } from '../nodes/Meshy/families';
import { createFields } from '../nodes/Meshy/generated/fields';

function reader(params: IDataObject, binaries: Record<string, string> = {}): ParamReader {
	return {
		get: (name) => (name in params ? params[name] : null),
		binaryToDataUri: vi.fn(async (prop: string) => {
			if (!(prop in binaries)) throw new Error(`no binary ${prop}`);
			return binaries[prop];
		}),
	};
}

/** Parameters as n8n would hand them over with every top-level field left at its default. */
function defaults(family: string): IDataObject {
	const out: IDataObject = {};
	for (const prop of createFields[family]) {
		if (prop.name !== 'additionalFields') out[prop.name] = prop.default as IDataObject[string];
	}
	return out;
}

describe('buildCreateBody', () => {
	it('Model Edit sends the prompt, faces and references for an earlier task', async () => {
		const body = await buildCreateBody(
			'modelEdit',
			reader({
				inputType: 'taskId',
				inputTaskId: 'abc',
				prompt: 'add two horns',
				additionalFields: {
					selectionFaceIndices: '0, 1, 2',
					referenceImageUrls: 'https://example.com/a.png',
				},
			}),
		);
		expect(body).toEqual({
			input_task_id: 'abc',
			prompt: 'add two horns',
			selection_face_indices: [0, 1, 2],
			reference_image_urls: ['https://example.com/a.png'],
		});
	});

	it('Video to Motion sends only video_url, from a URL or a binary file', async () => {
		const fromUrl = await buildCreateBody(
			'videoToMotion',
			reader({ inputType: 'url', sourceUrl: 'https://example.com/a.mp4' }),
		);
		expect(fromUrl).toEqual({ video_url: 'https://example.com/a.mp4' });
		const fromBinary = await buildCreateBody(
			'videoToMotion',
			reader(
				{ inputType: 'binary', binaryPropertyName: 'clip' },
				{ clip: 'data:video/mp4;base64,AAAA' },
			),
		);
		expect(fromBinary).toEqual({ video_url: 'data:video/mp4;base64,AAAA' });
	});

	it('Image to 3D sends the low-poly fields when set', async () => {
		const body = await buildCreateBody(
			'imageTo3d',
			reader({
				inputType: 'url',
				sourceUrl: 'https://example.com/a.png',
				additionalFields: {
					addLowPoly: true,
					lowPolyDetail: 'high',
					lowPolyTargetFormats: ['glb', 'fbx'],
				},
			}),
		);
		expect(body).toMatchObject({
			add_low_poly: true,
			low_poly_detail: 'high',
			low_poly_target_formats: ['glb', 'fbx'],
		});
	});

	it('image to 3D from a URL', async () => {
		const body = await buildCreateBody(
			'imageTo3d',
			reader({
				...defaults('imageTo3d'),
				inputType: 'url',
				sourceUrl: ' https://example.com/a.png ',
			}),
		);
		expect(body.image_url).toBe('https://example.com/a.png');
		expect(body.ai_model).toBe('latest');
		expect(body).not.toHaveProperty('input_task_id');
	});

	it('image to 3D from a binary property becomes a data URI', async () => {
		const body = await buildCreateBody(
			'imageTo3d',
			reader(
				{ inputType: 'binary', binaryPropertyName: 'photo' },
				{ photo: 'data:image/png;base64,AAAA' },
			),
		);
		expect(body.image_url).toBe('data:image/png;base64,AAAA');
	});

	it('image to 3D from a previous task', async () => {
		const body = await buildCreateBody(
			'imageTo3d',
			reader({ inputType: 'taskId', inputTaskId: 'abc' }),
		);
		expect(body).toEqual({ input_task_id: 'abc' });
	});

	it('multi-image rejects more than 4 images', async () => {
		await expect(
			buildCreateBody('multiImageTo3d', reader({ inputType: 'urls', sourceUrls: 'a,b,c,d,e' })),
		).rejects.toThrow(/at most 4/);
	});

	it('multi-image reads several binary properties', async () => {
		const body = await buildCreateBody(
			'multiImageTo3d',
			reader(
				{ inputType: 'binaries', binaryPropertyNames: 'front, back' },
				{ front: 'data:a', back: 'data:b' },
			),
		);
		expect(body.image_urls).toEqual(['data:a', 'data:b']);
	});

	it('sends a custom ai_model when Custom is picked', async () => {
		const body = await buildCreateBody(
			'imageTo3d',
			reader({
				inputType: 'taskId',
				inputTaskId: 'x',
				aiModel: '__custom',
				customAiModel: 'meshy-9',
			}),
		);
		expect(body.ai_model).toBe('meshy-9');
	});

	it('maps Additional Fields, lists and nested objects to API names', async () => {
		const body = await buildCreateBody(
			'imageTo3d',
			reader({
				inputType: 'taskId',
				inputTaskId: 'x',
				additionalFields: {
					targetPolycount: 5000,
					targetFormats: ['glb', 'fbx'],
					shouldTexture: false,
					texturePrompt: '',
				},
			}),
		);
		expect(body).toMatchObject({
			target_polycount: 5000,
			target_formats: ['glb', 'fbx'],
			should_texture: false,
		});
		expect(body).not.toHaveProperty('texture_prompt');
		const anim = await buildCreateBody(
			'animation',
			reader({
				rigTaskId: 'r',
				actionId: 1,
				additionalFields: { postProcess: { operationType: 'change_fps', fps: 30 } },
			}),
		);
		expect(anim.post_process).toEqual({ operation_type: 'change_fps', fps: 30 });
	});

	it('image to 3D sends the promoted texture model by default', async () => {
		const body = await buildCreateBody(
			'imageTo3d',
			reader({ ...defaults('imageTo3d'), inputType: 'taskId', inputTaskId: 'x' }),
		);
		expect(body.texture_model).toBe('meshy-7');
	});

	it('text to 3D One Call sends no mode, and sends the texture model', async () => {
		const body = await buildCreateBody(
			'textTo3d',
			reader({ mode: 'oneCall', prompt: 'a chair', textureModel: 'meshy-7', aiModel: 'latest' }),
		);
		expect(body).toEqual({ prompt: 'a chair', texture_model: 'meshy-7', ai_model: 'latest' });
	});

	it('retexture maps its v1 parameter names onto the v2 fields', async () => {
		const body = await buildCreateBody(
			'retexture',
			reader({
				inputType: 'taskId',
				inputTaskId: 'x',
				textStylePrompt: 'rusty metal',
				aiModel: 'latest',
				additionalFields: { imageStyleUrl: 'https://x.test/a.png' },
			}),
		);
		expect(body).toEqual({
			input_task_id: 'x',
			texture_prompt: 'rusty metal',
			texture_image_url: 'https://x.test/a.png',
			texture_model: 'meshy-7',
		});
	});

	it('text to 3D preview sends mode and prompt, refine sends the preview id', async () => {
		const preview = await buildCreateBody(
			'textTo3d',
			reader({ mode: 'preview', prompt: 'a red chair', aiModel: 'latest' }),
		);
		expect(preview).toMatchObject({ mode: 'preview', prompt: 'a red chair' });
		const refine = await buildCreateBody(
			'textTo3d',
			reader({ mode: 'refine', previewTaskId: 'p1' }),
		);
		expect(refine).toEqual({ mode: 'refine', preview_task_id: 'p1' });
	});

	it('animation uses action_id unless action_ids or a motion task is given', async () => {
		const single = await buildCreateBody('animation', reader({ rigTaskId: 'r', actionId: 92 }));
		expect(single).toEqual({ rig_task_id: 'r', action_id: 92 });
		const many = await buildCreateBody(
			'animation',
			reader({ rigTaskId: 'r', actionId: 0, additionalFields: { actionIds: '1, 2, 3' } }),
		);
		expect(many).toEqual({ rig_task_id: 'r', action_ids: [1, 2, 3] });
	});

	it('rejects non-numeric action ids', async () => {
		await expect(
			buildCreateBody(
				'animation',
				reader({ rigTaskId: 'r', additionalFields: { actionIds: '1, two' } }),
			),
		).rejects.toThrow(/whole numbers/);
	});

	it('requires an input value', async () => {
		await expect(
			buildCreateBody('remesh', reader({ inputType: 'taskId', inputTaskId: ' ' })),
		).rejects.toThrow(/ID of the input task/);
	});

	it('version 1.1 sends no v1 settings and leaves v2 defaults to Meshy', async () => {
		const t2i = await buildCreateBody(
			'textToImage',
			reader({
				aiModel: 'nano-banana',
				prompt: 'x',
				additionalFields: { removeBackground: false },
			}),
		);
		expect(t2i).toEqual({ ai_model: 'nano-banana', prompt: 'x' });
		const rig = await buildCreateBody('rigging', reader({ inputType: 'taskId', inputTaskId: 'x' }));
		expect(rig).toEqual({ input_task_id: 'x' });
		const remesh = await buildCreateBody(
			'remesh',
			reader({ inputType: 'taskId', inputTaskId: 'x', additionalFields: { resizeHeight: 2 } }),
		);
		expect(remesh).toEqual({ input_task_id: 'x' });
	});

	// Every family should produce a body from its defaults plus a minimal input.
	for (const family of FAMILIES) {
		it(`${family.value}: builds a body from default parameters`, async () => {
			const params: IDataObject = {
				...defaults(family.value),
				inputTaskId: 'task-1',
				sourceUrl: 'https://x.test/a',
				sourceUrls: 'https://x.test/a',
			};
			if (family.source)
				params.inputType = family.source.modes.includes('taskId') ? 'taskId' : 'url';
			const body = await buildCreateBody(family.value, reader(params));
			expect(Object.keys(body).length).toBeGreaterThan(0);
			for (const key of Object.keys(body)) expect(key).toMatch(/^[a-z0-9_]+$/);
		});
	}
});

describe('buildCreateBody on node version 1 (saved workflows from before Meshy API v2)', () => {
	const V1 = 1;
	const build = (family: string, params: IDataObject) =>
		buildCreateBody(family, reader(params), V1);

	it('keeps the image background unless Remove Background is on', async () => {
		const base = { aiModel: 'nano-banana', prompt: 'x', inputType: 'taskId', inputTaskId: 't' };
		expect((await build('textToImage', base)).background).toBe('opaque');
		expect(
			(await build('imageToImage', { ...base, additionalFields: { removeBackground: true } }))
				.background,
		).toBe('transparent');
	});

	it('sends no background with multi-view, which is always transparent', async () => {
		const body = await build('textToImage', {
			aiModel: 'nano-banana',
			prompt: 'x',
			additionalFields: { generateMultiView: true },
		});
		expect(body).not.toHaveProperty('background');
		expect(body).not.toHaveProperty('remove_background');
	});

	it('maps Enable Original UV to uv_mode preserve', async () => {
		const body = await build('retexture', {
			inputType: 'taskId',
			inputTaskId: 'x',
			aiModel: 'meshy-7',
			additionalFields: { enableOriginalUv: true },
		});
		expect(body.uv_mode).toBe('preserve');
		expect(body).not.toHaveProperty('enable_original_uv');
	});

	it('sends v1 defaults that v2 changed, unless the field is set', async () => {
		const rig = await build('rigging', { inputType: 'taskId', inputTaskId: 'x' });
		expect(rig.skeleton_template).toBe('meshyrig');
		const relief = await build('relief', { inputType: 'url', sourceUrl: 'https://x.test/a.png' });
		expect(relief.target_formats).toEqual(['glb', 'stl']);
		const i23d = await build('imageTo3d', {
			inputType: 'taskId',
			inputTaskId: 'x',
			additionalFields: { targetFormats: ['glb'] },
		});
		expect(i23d.target_formats).toEqual(['glb']);
	});

	it.each([
		['resizeHeight', 1.5, 'Resize Height', /Resize step/],
		['resizeLongestSide', 2, 'Resize Longest Side', /Resize step/],
		['autoSize', true, 'Auto Size', /Resize step/],
		['originAt', 'bottom', 'Origin At', /Resize step/],
		['convertFormatOnly', true, 'Convert Format Only', /Convert step/],
	])('fails before creating when Remesh %s is set', async (param, value, label, hint) => {
		const error = await build('remesh', {
			inputType: 'taskId',
			inputTaskId: 'x',
			additionalFields: { [param]: value },
		}).catch((e) => e as Error);
		expect(error).toBeInstanceOf(Error);
		expect(error.message).toContain(`"${label}" is set`);
		expect(error.message).toMatch(hint);
	});

	it('ignores Remesh legacy fields left at their empty values', async () => {
		const body = await build('remesh', {
			inputType: 'taskId',
			inputTaskId: 'x',
			additionalFields: {
				autoSize: false,
				convertFormatOnly: false,
				resizeHeight: 0,
				originAt: '',
			},
		});
		expect(body).toEqual({ input_task_id: 'x' });
	});

	it('version 1.1 is the v2 version', () => {
		expect(V2_NODE_VERSION).toBe(1.1);
	});
});

describe('helpers', () => {
	it('splitList handles commas, new lines and blanks', () => {
		expect(splitList('a, b\nc,,')).toEqual(['a', 'b', 'c']);
		expect(splitList(undefined)).toEqual([]);
	});

	it('toDataUri builds a base64 data URI', () => {
		expect(toDataUri(Buffer.from('hi').toString('base64'), 'image/png')).toBe(
			'data:image/png;base64,aGk=',
		);
		expect(toDataUri('AA==', '')).toBe('data:application/octet-stream;base64,AA==');
	});
});
