import type { IDataObject } from 'n8n-workflow';
import type { OutputKind } from './families';

export const TERMINAL_STATUSES = ['SUCCEEDED', 'FAILED', 'CANCELED'];

export interface TaskError {
	message: string;
	code?: string;
	type?: string;
	doc_url?: string;
}

/**
 * The task as this node returns it. The fields are the same for every family and for
 * both Meshy API versions, so workflows can read them without knowing the task shape.
 * The task as Meshy sent it is kept in `raw`.
 */
export interface NormalizedTask extends IDataObject {
	id: string;
	family: string;
	/** Meshy's task type, such as `image-to-3d` or `rig`. */
	type: string | null;
	status: string;
	progress: number;
	/** Only v1 tasks have a name. Always null for v2 tasks. */
	name: string | null;
	model_urls: Record<string, string>;
	thumbnail_url: string | null;
	texture_urls: IDataObject[];
	image_urls?: string[];
	rigging_check?: RiggingCheckResult;
	error: TaskError | null;
	created_at: string | null;
	finished_at: string | null;
	/** When the links in the output stop working. Null when not known or never. */
	expires_at: string | null;
	consumed_credits: number | null;
	raw: IDataObject;
}

/** Epoch milliseconds to ISO. Meshy v1 uses 0 and v2 uses null for "not yet"; both become null. */
export function toIso(value: unknown): string | null {
	if (value === null || value === undefined) return null;
	const ms = Number(value);
	if (!Number.isFinite(ms) || ms <= 0) return null;
	return new Date(ms).toISOString();
}

const asString = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

const asObject = (v: unknown): IDataObject =>
	v && typeof v === 'object' && !Array.isArray(v) ? (v as IDataObject) : {};

function stringRecord(value: unknown): Record<string, string> {
	const out: Record<string, string> = {};
	if (!value || typeof value !== 'object') return out;
	for (const [key, url] of Object.entries(value as Record<string, unknown>)) {
		if (typeof url === 'string' && url !== '') out[key] = url;
	}
	return out;
}

const stringList = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter((u): u is string => typeof u === 'string' && u !== '') : [];

/** The result fields that differ by output kind. */
interface MappedOutput {
	model_urls: Record<string, string>;
	thumbnail_url: string | null;
	texture_urls: IDataObject[];
	image_urls?: string[];
	rigging_check?: RiggingCheckResult;
}

/** Normalised shape for a rig-check result. */
interface RiggingCheckResult {
	riggable: boolean;
	animation_type: string | null;
	animatable: boolean;
	reasons: Array<{ code: string; message: string }>;
}

/**
 * One mapper per output kind. Each reads the place a task keeps its results: `output`
 * on v2, the top level (with `result` for rigging and animation) on v1. To support a
 * new family, add its kind in families.ts and a mapper here.
 *
 * Rigging and animation name their files with long keys. They are mapped to the same
 * `model_urls` shape as other families so Download works the same way everywhere.
 */
export const OUTPUT_MAPPERS: Record<OutputKind, (results: IDataObject) => MappedOutput> = {
	model: (r) => ({
		model_urls: stringRecord(r.model_urls),
		thumbnail_url: asString(r.thumbnail_url),
		texture_urls: Array.isArray(r.texture_urls) ? (r.texture_urls as IDataObject[]) : [],
	}),
	image: (r) => ({
		model_urls: {},
		thumbnail_url: asString(r.thumbnail_url),
		texture_urls: [],
		image_urls: stringList(r.image_urls),
	}),
	rig: (r) => ({
		model_urls: stringRecord({ glb: r.rigged_character_glb_url, fbx: r.rigged_character_fbx_url }),
		thumbnail_url: asString(r.thumbnail_url),
		texture_urls: [],
	}),
	animation: (r) => ({
		model_urls: stringRecord({
			glb: r.animation_glb_url,
			fbx: r.animation_fbx_url,
			usdz: r.processed_usdz_url,
		}),
		thumbnail_url: asString(r.thumbnail_url),
		texture_urls: [],
	}),
	motion: (r) => ({
		model_urls: stringRecord({ glb: r.motion_url }),
		thumbnail_url: null,
		texture_urls: [],
	}),
	analyze: (r) => ({
		model_urls: stringRecord(r.model_urls),
		thumbnail_url: asString(r.thumbnail_url),
		texture_urls: [],
	}),
	rigCheck: (r) => ({
		model_urls: {},
		thumbnail_url: null,
		texture_urls: [],
		rigging_check: {
			riggable: Boolean(r.riggable),
			animation_type: asString(r.animation_type),
			animatable: Boolean(r.animatable),
			reasons: Array.isArray(r.reasons)
				? (r.reasons as IDataObject[]).map((r: IDataObject) => ({
						code: asString(r.code) ?? '',
						message: asString(r.message) ?? '',
				  }))
				: [],
		},
	}),
};

/** True for a v2 task object, which has `input` and `output` keys. */
export function isV2Task(raw: IDataObject): boolean {
	return 'output' in raw || 'input' in raw;
}

/**
 * Where a task keeps its results. v2: `output` (null until it succeeds). v1: the top
 * level, except rigging and animation, which use `result`.
 */
export function taskResults(raw: IDataObject, output: OutputKind): IDataObject {
	if (isV2Task(raw)) return asObject(raw.output);
	if (output === 'rig' || output === 'animation' || output === 'rigCheck')
		return asObject(raw.result);
	return raw;
}

function taskError(raw: IDataObject): TaskError | null {
	const err = raw.task_error as IDataObject | null | undefined;
	if (!err || typeof err !== 'object' || !err.message) return null;
	const out: TaskError = { message: String(err.message) };
	if (err.code) out.code = String(err.code);
	if (err.type) out.type = String(err.type);
	if (err.doc_url) out.doc_url = String(err.doc_url);
	return out;
}

export function normalizeTask(
	raw: IDataObject,
	family: string,
	output: OutputKind,
): NormalizedTask {
	const mapped = OUTPUT_MAPPERS[output](taskResults(raw, output));
	const credits = raw.consumed_credits;
	const task: NormalizedTask = {
		id: String(raw.id ?? ''),
		family,
		type: asString(raw.type),
		status: String(raw.status ?? ''),
		progress: Number(raw.progress ?? 0),
		name: asString(raw.name),
		model_urls: mapped.model_urls,
		thumbnail_url: mapped.thumbnail_url,
		texture_urls: mapped.texture_urls,
		error: taskError(raw),
		created_at: toIso(raw.created_at),
		finished_at: toIso(raw.finished_at),
		expires_at: toIso(raw.expires_at),
		consumed_credits: typeof credits === 'number' ? credits : null,
		raw,
	};
	if (mapped.image_urls) task.image_urls = mapped.image_urls;
	if (mapped.rigging_check) task.rigging_check = mapped.rigging_check;
	return task;
}

export function isTerminal(status: string): boolean {
	return TERMINAL_STATUSES.includes(status);
}
