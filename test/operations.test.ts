import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { runOperation } from '../nodes/Meshy/operations';
import { fakeContext, type FakeResponse } from './helpers';
import { loadFixture } from './fixtures';

/** Builds an execute context with parameters and queued HTTP responses. */
function ctxWith(params: IDataObject, responses: FakeResponse[], typeVersion = 1.1) {
	const { ctx, httpRequestWithAuthentication } = fakeContext(responses);
	const full = {
		...ctx,
		getNode: () => ({ ...ctx.getNode(), typeVersion }),
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string, _i: number, ...fallback: unknown[]) => {
			if (name in params) return params[name];
			if (fallback.length) return fallback[0];
			throw new Error(`missing ${name}`);
		},
	} as unknown as IExecuteFunctions;
	return { ctx: full, httpRequestWithAuthentication };
}

describe('runOperation', () => {
	it('Create returns the id immediately and sends one POST', async () => {
		const { ctx, httpRequestWithAuthentication } = ctxWith(
			{ inputType: 'taskId', inputTaskId: 'abc', additionalFields: {} },
			[{ statusCode: 202, body: loadFixture('remesh', 'create') }],
		);
		const [item] = await runOperation(ctx, 'remesh', 'create', 0);
		const id = loadFixture('remesh', 'create').id;
		expect(item.json).toEqual({ id, status: 'PENDING', family: 'remesh' });
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'meshyApi',
			expect.objectContaining({
				method: 'POST',
				url: 'https://api.meshy.ai/openapi/v2/remesh',
				body: { input_task_id: 'abc' },
			}),
		);
	});

	for (const [resource, path, params, body] of [
		[
			'modelEdit',
			'/v2/model-edit',
			{ inputType: 'taskId', inputTaskId: 'abc', prompt: 'add horns', additionalFields: {} },
			{ input_task_id: 'abc', prompt: 'add horns' },
		],
		[
			'videoToMotion',
			'/v2/video-to-motion',
			{ inputType: 'url', sourceUrl: 'https://example.com/a.mp4' },
			{ video_url: 'https://example.com/a.mp4' },
		],
	] as const) {
		it(`${resource}: Create posts to ${path}`, async () => {
			const fixture = resource === 'modelEdit' ? 'model-edit' : 'video-to-motion';
			const { ctx, httpRequestWithAuthentication } = ctxWith({ ...params }, [
				{ statusCode: 202, body: loadFixture(fixture, 'create') },
			]);
			await runOperation(ctx, resource, 'create', 0);
			expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
				'meshyApi',
				expect.objectContaining({
					method: 'POST',
					url: `https://api.meshy.ai/openapi${path}`,
					body,
				}),
			);
		});
	}

	it("Create takes the ID from Text to 3D's `result` when `id` is missing", async () => {
		const { ctx } = ctxWith({ taskType: 'textTo3d', requestBody: '{"prompt":"a chair"}' }, [
			{ statusCode: 202, body: { result: 'legacy-id' } },
		]);
		const [item] = await runOperation(ctx, 'task', 'create', 0);
		expect(item.json).toMatchObject({ id: 'legacy-id', status: 'PENDING' });
	});

	it('Create passes on the status of a task that is final at once', async () => {
		const { ctx } = ctxWith({ inputType: 'taskId', inputTaskId: 'abc', additionalFields: {} }, [
			{ statusCode: 202, body: { ...loadFixture('print-analyze', 'get') } },
		]);
		const [item] = await runOperation(ctx, 'printAnalyze', 'create', 0);
		expect(item.json.status).toBe('SUCCEEDED');
	});

	it('Create fails clearly when Meshy sends no task ID', async () => {
		const { ctx } = ctxWith({ inputType: 'taskId', inputTaskId: 'abc', additionalFields: {} }, [
			{ statusCode: 202, body: {} },
		]);
		await expect(runOperation(ctx, 'remesh', 'create', 0)).rejects.toThrow(/no task ID/);
	});

	it('Any Task Type creates with a raw JSON body on the chosen family path', async () => {
		const { ctx, httpRequestWithAuthentication } = ctxWith(
			{ taskType: 'textTo3d', requestBody: '{"mode":"preview","prompt":"a chair"}' },
			[{ statusCode: 202, body: { result: 't1' } }],
		);
		const [item] = await runOperation(ctx, 'task', 'create', 0);
		expect(item.json).toMatchObject({ id: 't1', family: 'textTo3d' });
		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'meshyApi',
			expect.objectContaining({
				url: 'https://api.meshy.ai/openapi/v2/text-to-3d',
				body: { mode: 'preview', prompt: 'a chair' },
			}),
		);
	});

	it('Any Task Type rejects a body that is not a JSON object', async () => {
		const { ctx } = ctxWith({ taskType: 'remesh', requestBody: '[1,2]' }, []);
		await expect(runOperation(ctx, 'task', 'create', 0)).rejects.toThrow(/JSON object/);
	});

	it('Get reads /v2/tasks/{id} and returns the normalised task', async () => {
		const { ctx, httpRequestWithAuthentication } = ctxWith({ taskId: 'x' }, [
			{ statusCode: 200, body: loadFixture('rigging', 'get') },
		]);
		const [item] = await runOperation(ctx, 'rigging', 'get', 0);
		expect(item.json).toMatchObject({ family: 'rigging', type: 'rig', status: 'SUCCEEDED' });
		expect(item.json.model_urls).toHaveProperty('fbx');
		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'meshyApi',
			expect.objectContaining({ method: 'GET', url: 'https://api.meshy.ai/openapi/v2/tasks/x' }),
		);
	});

	it('Get normalises by the task type, not the selected resource', async () => {
		const { ctx } = ctxWith({ taskId: 'x' }, [
			{ statusCode: 200, body: loadFixture('rigging', 'get') },
		]);
		const [item] = await runOperation(ctx, 'imageTo3d', 'get', 0);
		expect(item.json).toMatchObject({ family: 'rigging' });
		expect(item.json.model_urls).toHaveProperty('glb');
	});

	it('Get Many lists /v2/tasks by type and pages until the limit', async () => {
		const rows = Array.from({ length: 100 }, (_, n) => ({
			id: `t${n}`,
			type: 'image-to-3d',
			status: 'SUCCEEDED',
			created_at: 1,
			input: {},
			output: null,
		}));
		const { ctx, httpRequestWithAuthentication } = ctxWith(
			{ returnAll: false, limit: 150, sortBy: '-created_at' },
			[
				{ statusCode: 200, body: { data: rows, has_more: true } },
				{ statusCode: 200, body: { data: rows.slice(0, 50), has_more: true } },
			],
		);
		const items = await runOperation(ctx, 'imageTo3d', 'getAll', 0);
		expect(items).toHaveLength(150);
		expect(httpRequestWithAuthentication).toHaveBeenNthCalledWith(
			2,
			'meshyApi',
			expect.objectContaining({
				url: 'https://api.meshy.ai/openapi/v2/tasks',
				qs: { type: 'image-to-3d', sort_by: '-created_at', page_num: 2, page_size: 50 },
			}),
		);
	});

	it('Get Many stops when has_more is false', async () => {
		const { ctx, httpRequestWithAuthentication } = ctxWith(
			{ returnAll: true, sortBy: '-created_at' },
			[{ statusCode: 200, body: { ...loadFixture('tasks', 'list'), has_more: false } }],
		);
		const items = await runOperation(ctx, 'imageTo3d', 'getAll', 0);
		expect(items.length).toBe((loadFixture('tasks', 'list').data as unknown[]).length);
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
	});

	it('Get Usage reads the {data, has_more} page', async () => {
		const { ctx, httpRequestWithAuthentication } = ctxWith(
			{ returnAll: true, sortBy: '-created_at', usageFilters: {} },
			[{ statusCode: 200, body: { ...loadFixture('usage', 'list'), has_more: false } }],
		);
		const items = await runOperation(ctx, 'account', 'getUsage', 0);
		expect(items.length).toBe((loadFixture('usage', 'list').data as unknown[]).length);
		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'meshyApi',
			expect.objectContaining({ url: 'https://api.meshy.ai/openapi/v2/usage/tasks' }),
		);
	});

	it('Get Balance and Get Library use the v2 routes', async () => {
		const { ctx, httpRequestWithAuthentication } = ctxWith({ libraryFilters: {} }, [
			{ statusCode: 200, body: loadFixture('balance', 'get') },
			{ statusCode: 200, body: [{ action_id: 1 }] },
		]);
		const [balance] = await runOperation(ctx, 'account', 'getBalance', 0);
		expect(balance.json).toHaveProperty('balance');
		const library = await runOperation(ctx, 'animation', 'getLibrary', 0);
		expect(library).toHaveLength(1);
		const urls = httpRequestWithAuthentication.mock.calls.map((c) => (c as unknown[])[1]);
		expect(urls).toEqual([
			expect.objectContaining({ url: 'https://api.meshy.ai/openapi/v2/balance' }),
			expect.objectContaining({ url: 'https://api.meshy.ai/openapi/v2/animations/library' }),
		]);
	});

	it('Cancel deletes a PENDING task', async () => {
		const { ctx, httpRequestWithAuthentication } = ctxWith({ taskId: 'x' }, [
			{ statusCode: 200, body: { id: 'x', status: 'PENDING', input: {}, output: null } },
			{ statusCode: 200, body: '' },
		]);
		const [item] = await runOperation(ctx, 'remesh', 'cancel', 0);
		expect(item.json).toEqual({ id: 'x', family: 'remesh', canceled: true });
		expect(httpRequestWithAuthentication).toHaveBeenLastCalledWith(
			'meshyApi',
			expect.objectContaining({ method: 'DELETE', url: 'https://api.meshy.ai/openapi/v2/tasks/x' }),
		);
	});

	it.each(['SUCCEEDED', 'FAILED', 'IN_PROGRESS'])(
		'Cancel leaves a %s task alone instead of deleting it',
		async (status) => {
			const { ctx, httpRequestWithAuthentication } = ctxWith({ taskId: 'x' }, [
				{ statusCode: 200, body: { id: 'x', status, input: {}, output: null } },
			]);
			await expect(runOperation(ctx, 'remesh', 'cancel', 0)).rejects.toThrow(
				new RegExp(`is ${status}, so it was not canceled`),
			);
			expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
		},
	);

	it('Cancel explains the 409 when the task started between the read and the delete', async () => {
		const { ctx } = ctxWith({ taskId: 'x' }, [
			{ statusCode: 200, body: { id: 'x', status: 'PENDING', input: {}, output: null } },
			{
				statusCode: 409,
				body: { type: 'conflict', code: 'task_in_progress', message: 'Task is IN_PROGRESS' },
			},
		]);
		await expect(runOperation(ctx, 'remesh', 'cancel', 0)).rejects.toThrow(
			/Only PENDING tasks can be canceled/,
		);
	});

	it('Wait reports a failed task as an error with the Meshy message', async () => {
		const failed = { id: 'x', status: 'FAILED', task_error: { message: 'Pose estimation failed' } };
		const { ctx } = ctxWith({ taskId: 'x', timeoutMinutes: 10, waitOptions: {} }, [
			{ statusCode: 200, body: failed },
		]);
		await expect(runOperation(ctx, 'rigging', 'wait', 0)).rejects.toThrow(
			/ended as FAILED: Pose estimation failed/,
		);
	});

	it('Wait can return a failed task as output instead', async () => {
		const failed = { id: 'x', status: 'FAILED', task_error: { message: 'nope' } };
		const { ctx } = ctxWith(
			{ taskId: 'x', timeoutMinutes: 10, waitOptions: { failOnTaskError: false } },
			[{ statusCode: 200, body: failed }],
		);
		const [item] = await runOperation(ctx, 'rigging', 'wait', 0);
		expect(item.json).toMatchObject({ status: 'FAILED', error: { message: 'nope' } });
	});
});

describe('Task ID guard', () => {
	it.each(['get', 'cancel', 'wait'])(
		'%s refuses an empty Task ID instead of hitting the list endpoint',
		async (op) => {
			const { ctx, httpRequestWithAuthentication } = ctxWith(
				{ taskId: '  ', timeoutMinutes: 10, waitOptions: {} },
				[],
			);
			await expect(runOperation(ctx, 'remesh', op, 0)).rejects.toThrow(/Task ID is empty/);
			expect(httpRequestWithAuthentication).not.toHaveBeenCalled();
		},
	);
});
