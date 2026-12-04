import { NodeApiError, type IExecuteFunctions } from 'n8n-workflow';
import { describe, expect, it, vi } from 'vitest';
import {
	describeError,
	meshyRequest,
	parseError,
	PendingLimitError,
	retryAfterSeconds,
} from '../nodes/Meshy/transport';
import { fakeContext } from './helpers';

const call = (ctx: unknown, ...args: Parameters<typeof meshyRequest>) =>
	meshyRequest.call(ctx as IExecuteFunctions, ...args);

describe('meshyRequest', () => {
	it('returns the body and headers on success', async () => {
		const { ctx, httpRequestWithAuthentication } = fakeContext([
			{ statusCode: 200, body: { balance: 5 }, headers: { 'retry-after': '3' } },
		]);
		const res = await call(ctx, 'GET', '/v2/balance');
		expect(res.body).toEqual({ balance: 5 });
		expect(httpRequestWithAuthentication).toHaveBeenCalledWith(
			'meshyApi',
			expect.objectContaining({ url: 'https://api.meshy.ai/openapi/v2/balance', method: 'GET' }),
		);
	});

	it('retries a read after 429, waiting Retry-After seconds', async () => {
		const sleepFn = vi.fn(async () => {});
		const { ctx, httpRequestWithAuthentication } = fakeContext([
			{
				statusCode: 429,
				body: { message: 'Rate limit exceeded' },
				headers: { 'retry-after': '2' },
			},
			{ statusCode: 200, body: { ok: true } },
		]);
		const res = await call(ctx, 'GET', '/v2/tasks/abc', { sleepFn });
		expect(res.body).toEqual({ ok: true });
		expect(sleepFn).toHaveBeenCalledWith(2000);
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(2);
	});

	it('gives up on reads after 3 retries', async () => {
		const sleepFn = vi.fn(async () => {});
		const limited = {
			statusCode: 429,
			body: { message: 'Rate limit exceeded' },
			headers: { 'retry-after': '1' },
		};
		const { ctx, httpRequestWithAuthentication } = fakeContext([
			limited,
			limited,
			limited,
			limited,
		]);
		await expect(call(ctx, 'GET', '/v2/tasks', { sleepFn })).rejects.toThrow(/rate limit/i);
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(4);
	});

	it('never retries a create call on 429', async () => {
		const sleepFn = vi.fn(async () => {});
		const { ctx, httpRequestWithAuthentication } = fakeContext([
			{
				statusCode: 429,
				body: { message: 'Rate limit exceeded' },
				headers: { 'retry-after': '1' },
			},
		]);
		await expect(call(ctx, 'POST', '/v2/image-to-3d', { isCreate: true, sleepFn })).rejects.toThrow(
			/not retried/,
		);
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
		expect(sleepFn).not.toHaveBeenCalled();
	});

	it('never retries a create call on 5xx and tells the user to check recent tasks', async () => {
		const { ctx, httpRequestWithAuthentication } = fakeContext([
			{ statusCode: 503, body: { message: 'busy' } },
		]);
		await expect(call(ctx, 'POST', '/v2/rigging', { isCreate: true })).rejects.toThrow(/Get Many/);
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
	});

	it('does not retry the task-limit 429, which has no Retry-After, and marks it for queueing', async () => {
		const { ctx, httpRequestWithAuthentication } = fakeContext([
			{
				statusCode: 429,
				body: {
					type: 'rate_limited',
					code: 'pending_task_limit_reached',
					message: 'Too many tasks are queued or running.',
					doc_url: 'https://docs.meshy.ai/en/api/v2/rate-limits',
				},
			},
		]);
		const error = await call(ctx, 'POST', '/v2/remesh', { isCreate: true }).catch((e) => e);
		expect(error).toBeInstanceOf(PendingLimitError);
		expect(error.message).toMatch(/Too many Meshy tasks/);
		expect(httpRequestWithAuthentication).toHaveBeenCalledTimes(1);
	});

	it('still recognises the v1-style task-limit message (Text to 3D can send bare messages)', async () => {
		const { ctx } = fakeContext([
			{ statusCode: 429, body: { message: 'NoMorePendingTasks: limit reached' } },
		]);
		const error = await call(ctx, 'POST', '/v2/text-to-3d', { isCreate: true }).catch((e) => e);
		expect(error).toBeInstanceOf(PendingLimitError);
	});

	it('does not queue concurrent_task_limit_reached, which means no credits are left', async () => {
		const { ctx } = fakeContext([
			{
				statusCode: 429,
				body: { type: 'rate_limited', code: 'concurrent_task_limit_reached', message: 'x' },
			},
		]);
		const error = await call(ctx, 'POST', '/v2/remesh', { isCreate: true }).catch((e) => e);
		expect(error).not.toBeInstanceOf(PendingLimitError);
		expect(error.message).toMatch(/No Meshy credits are left/);
	});

	it('throws NodeApiError with the Meshy message, code and doc link', async () => {
		const { ctx } = fakeContext([
			{
				statusCode: 400,
				body: {
					type: 'invalid_input',
					code: 'parameter_unknown',
					message: 'Unknown parameter "remove_background". Send "background" instead.',
					doc_url: null,
				},
			},
		]);
		const error = await call(ctx, 'POST', '/v2/image-to-3d', { isCreate: true }).catch((e) => e);
		expect(error).toBeInstanceOf(NodeApiError);
		expect(error.message).toMatch(/does not accept one of the parameters/);
		expect(error.description).toBe(
			'Meshy says: Unknown parameter "remove_background". Send "background" instead. (code: parameter_unknown)',
		);
		expect(error.httpCode).toBe('400');
	});

	it('includes doc_url in the description when Meshy sends one', async () => {
		const { ctx } = fakeContext([
			{
				statusCode: 404,
				body: {
					type: 'not_found',
					code: 'task_not_found',
					message: 'Task "x" not found',
					doc_url: 'https://docs.meshy.ai/en/api/v2/asset-retention',
				},
			},
		]);
		const error = await call(ctx, 'GET', '/v2/tasks/x').catch((e) => e);
		expect(error.description).toContain('See https://docs.meshy.ai/en/api/v2/asset-retention');
	});

	it('handles a bare {message} error body', async () => {
		const { ctx } = fakeContext([{ statusCode: 400, body: { message: 'Invalid image' } }]);
		const error = await call(ctx, 'POST', '/v2/text-to-3d', { isCreate: true }).catch((e) => e);
		expect(error.message).toBe('Meshy rejected the request parameters.');
		expect(error.description).toBe('Meshy says: Invalid image');
	});
});

describe('describeError', () => {
	const err = (code: string, message = '') => parseError({ code, message });
	it.each([
		[401, err('api_key_invalid'), /API key/],
		[402, err('insufficient_credits'), /credits/],
		[402, err('plan_upgrade_required'), /plan/],
		[400, err('', 'Insufficient credits'), /credits/],
		[403, err('moderation_blocked_nsfw'), /moderation/],
		[409, err('task_in_progress'), /PENDING/],
		[404, err('task_not_found'), /could not find/],
		[400, err('parameter_unknown'), /parameters/],
	])('maps %i to a plain message', (status, error, expected) => {
		expect(describeError(status, error, false)).toMatch(expected);
	});
});

describe('retryAfterSeconds', () => {
	it('reads the header in either case and ignores junk', () => {
		expect(retryAfterSeconds({ 'retry-after': '7' })).toBe(7);
		expect(retryAfterSeconds({ 'Retry-After': '1' })).toBe(1);
		expect(retryAfterSeconds({ 'retry-after': 'soon' })).toBeUndefined();
		expect(retryAfterSeconds({})).toBeUndefined();
	});
});
