import type { INodeProperties } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { MeshyApi } from '../credentials/MeshyApi.credentials';
import { FAMILIES } from '../nodes/Meshy/families';
import { Meshy } from '../nodes/Meshy/Meshy.node';

const { description } = new Meshy();
const props = description.properties;

function visibleFor(resource: string, operation: string): INodeProperties[] {
	return props.filter((p) => {
		const show = p.displayOptions?.show ?? {};
		const res = show.resource as string[] | undefined;
		const op = show.operation as string[] | undefined;
		return (
			(!res || res.includes(resource)) && (!op || op.includes(operation)) && p.name !== 'resource'
		);
	});
}

describe('Meshy node description', () => {
	it('lists every family plus Account and Any Task Type as resources', () => {
		const resource = props.find((p) => p.name === 'resource');
		const values = (resource?.options as Array<{ value: string }>).map((o) => o.value);
		expect(values.sort()).toEqual(['account', 'task', ...FAMILIES.map((f) => f.value)].sort());
	});

	for (const family of FAMILIES) {
		it(`${family.value}: has the shared task operations`, () => {
			const op = props.find(
				(p) =>
					p.name === 'operation' &&
					(p.displayOptions?.show?.resource as string[]).includes(family.value),
			);
			const values = (op?.options as Array<{ value: string }>).map((o) => o.value);
			expect(values).toEqual(
				expect.arrayContaining([
					'create',
					'get',
					'getAll',
					'cancel',
					...(family.value === 'riggingCheck' ? [] : ['download']),
					'wait',
				]),
			);
		});

		it(`${family.value}: create form has no duplicate parameter names in the same condition`, () => {
			const create = visibleFor(family.value, 'create').filter((p) => p.name !== 'operation');
			const keys = create.map((p) => `${p.name}|${JSON.stringify(p.displayOptions?.show ?? {})}`);
			expect(new Set(keys).size).toBe(keys.length);
		});
	}

	it('every parameter has a default', () => {
		for (const p of props) expect(p, p.name).toHaveProperty('default');
	});

	it('marks Create as non-retrying in its description', () => {
		const op = props.find(
			(p) => p.name === 'operation' && p.displayOptions?.show?.resource?.includes('imageTo3d'),
		);
		const create = (op?.options as Array<{ value: string; description: string }>).find(
			(o) => o.value === 'create',
		);
		expect(create?.description).toMatch(/Do not turn on Retry On Fail/);
	});

	it('has versions 1 and 1.1, defaulting to 1.1', () => {
		expect(description.version).toEqual([1, 1.1]);
		expect(description.defaultVersion).toBe(1.1);
	});

	it('Text to 3D Mode defaults to Preview on version 1 and One Call on 1.1', () => {
		const modes = props.filter(
			(p) =>
				p.name === 'mode' && (p.displayOptions?.show?.resource as string[])?.includes('textTo3d'),
		);
		const byVersion = Object.fromEntries(
			modes.map((m) => [JSON.stringify(m.displayOptions?.show?.['@version']), m.default]),
		);
		expect(byVersion).toEqual({ '[1]': 'preview', '[{"_cnd":{"gte":1.1}}]': 'oneCall' });
		for (const mode of modes) {
			expect((mode.options as Array<{ value: string }>).map((o) => o.value)).toEqual([
				'oneCall',
				'preview',
				'refine',
			]);
		}
	});

	it('shows v1-only Additional Fields on version 1 only', () => {
		const additional = (resource: string) =>
			props.filter(
				(p) =>
					p.name === 'additionalFields' &&
					(p.displayOptions?.show?.resource as string[])?.includes(resource),
			);
		const names = (p: INodeProperties) => (p.options as INodeProperties[]).map((o) => o.name);
		const [v1, v11] = additional('textToImage');
		expect(v1.displayOptions?.show?.['@version']).toEqual([1]);
		expect(names(v1)).toContain('removeBackground');
		expect(names(v1)).not.toContain('background');
		expect(names(v11)).toContain('background');
		expect(names(v11)).not.toContain('removeBackground');
		const [remeshV1, remeshV11] = additional('remesh');
		expect(names(remeshV1)).toEqual(expect.arrayContaining(['resizeHeight', 'convertFormatOnly']));
		expect(names(remeshV11)).not.toContain('resizeHeight');
		expect(additional('imageTo3d')).toHaveLength(1);
	});

	it('keeps the v1 parameter names for renamed Retexture fields', () => {
		const create = visibleFor('retexture', 'create').map((p) => p.name);
		expect(create).toEqual(expect.arrayContaining(['textStylePrompt', 'aiModel']));
	});

	it('riggingCheck createPath matches the OpenAPI spec', () => {
		const riggingCheck = FAMILIES.find((f) => f.value === 'riggingCheck');
		expect(riggingCheck?.createPath).toBe('/v2/rigging/check');
	});

	it('contains no em dashes in user-facing text', () => {
		expect(JSON.stringify(description)).not.toMatch(/—/);
	});
});

describe('Meshy credential', () => {
	it('tests against GET /v2/balance with a bearer token', () => {
		const cred = new MeshyApi();
		expect(cred.test.request.url).toBe('/v2/balance');
		expect(cred.authenticate.properties.headers?.Authorization).toBe(
			'=Bearer {{$credentials.apiKey}}',
		);
		expect(cred.properties.find((p) => p.name === 'apiKey')?.typeOptions?.password).toBe(true);
	});
});
