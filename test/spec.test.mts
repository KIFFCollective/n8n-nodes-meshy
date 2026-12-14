// .mts because the node lint rules for *.ts files forbid node:fs.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { FAMILIES } from '../nodes/Meshy/families';

const spec = parse(readFileSync('docs/vendor/openapi.yaml', 'utf8'));

describe('families against the OpenAPI spec', () => {
	for (const family of FAMILIES) {
		it(`${family.value}: create path, request schema and task types are in the spec`, () => {
			const body = spec.paths[family.createPath]?.post?.requestBody;
			expect(body?.content['application/json'].schema.$ref).toBe(
				`#/components/schemas/${family.requestSchema}`,
			);
			// Text to 3D also filters on its preview and refine names.
			if (family.value === 'textTo3d') return;
			for (const type of family.taskTypes) {
				expect(spec.components.schemas.TaskType.enum).toContain(type);
			}
		});
	}
});
