// The task families the node supports. This file is shared by the node at runtime
// and by scripts/generate-from-openapi.mts, so keep it free of n8n imports.
//
// To add a task family: add an entry to FAMILIES, and if its `output` is a new
// kind, add a mapper for that kind in normalize.ts (OUTPUT_MAPPERS).

/** How the main input of a create request can be given. */
export type SourceMode =
	| 'url' // a single public URL
	| 'urls' // a list of URLs
	| 'binary' // a single n8n binary property, sent as a data URI
	| 'binaries' // several binary properties, sent as data URIs
	| 'taskId'; // a prior Meshy task id

export interface SourceDef {
	/** Modes offered in the "Input Type" selector, first one is the default. */
	modes: SourceMode[];
	/** Body field for url/binary modes. */
	urlField?: string;
	/** Body field for urls/binaries modes. */
	urlsField?: string;
	/** Body field for taskId mode. */
	taskIdField?: string;
	/** What the URL points at. Images and videos have a size limit on binary input. */
	asset: 'image' | 'model' | 'video';
	/** Max number of items for list modes. */
	maxItems?: number;
}

/**
 * How a task's `output` is shaped. Each kind has a mapper in normalize.ts that turns
 * it into the normalised fields (model_urls, image_urls and so on).
 */
export type OutputKind =
	'model' | 'image' | 'rig' | 'animation' | 'analyze' | 'rigCheck' | 'motion';

export interface FamilyDef {
	/** Resource value in the node UI. */
	value: string;
	/** Resource label in the node UI. */
	name: string;
	/** Singular noun used in operation actions, e.g. "image to 3D task". */
	noun: string;
	/** Create route relative to the base URL. Every task is read, listed and deleted on /v2/tasks. */
	createPath: string;
	/** Value of the `type` filter on GET /v2/tasks that lists this family's tasks. */
	listType: string;
	/** Name of the request schema in openapi.yaml. */
	requestSchema: string;
	output: OutputKind;
	/** Task `type` values this family produces. Used by the trigger filter and to pick the family of a task. */
	taskTypes: string[];
	source?: SourceDef;
}

const modelInput = (taskIdField = 'input_task_id'): SourceDef => ({
	modes: ['taskId', 'url', 'binary'],
	urlField: 'model_url',
	taskIdField,
	asset: 'model',
});

export const FAMILIES: FamilyDef[] = [
	{
		value: 'textTo3d',
		name: 'Text to 3D',
		noun: 'text to 3D task',
		createPath: '/v2/text-to-3d',
		listType: 'text-to-3d',
		requestSchema: 'TextTo3DRequest',
		output: 'model',
		taskTypes: ['text-to-3d', 'text-to-3d-preview', 'text-to-3d-refine'],
	},
	{
		value: 'imageTo3d',
		name: 'Image to 3D',
		noun: 'image to 3D task',
		createPath: '/v2/image-to-3d',
		listType: 'image-to-3d',
		requestSchema: 'ImageTo3DRequest',
		output: 'model',
		taskTypes: ['image-to-3d'],
		source: {
			modes: ['url', 'binary', 'taskId'],
			urlField: 'image_url',
			taskIdField: 'input_task_id',
			asset: 'image',
		},
	},
	{
		value: 'multiImageTo3d',
		name: 'Multi-Image to 3D',
		noun: 'multi-image to 3D task',
		createPath: '/v2/multi-image-to-3d',
		listType: 'multi-image-to-3d',
		requestSchema: 'MultiImageTo3DRequest',
		output: 'model',
		taskTypes: ['multi-image-to-3d'],
		source: {
			modes: ['urls', 'binaries', 'taskId'],
			urlsField: 'image_urls',
			taskIdField: 'input_task_id',
			asset: 'image',
			maxItems: 4,
		},
	},
	{
		value: 'modelEdit',
		name: 'Model Edit',
		noun: 'model edit task',
		createPath: '/v2/model-edit',
		listType: 'model-edit',
		requestSchema: 'ModelEditRequest',
		output: 'model',
		taskTypes: ['model-edit'],
		source: modelInput(),
	},
	{
		value: 'retexture',
		name: 'Retexture',
		noun: 'retexture task',
		createPath: '/v2/retexture',
		listType: 'retexture',
		requestSchema: 'RetextureRequest',
		output: 'model',
		taskTypes: ['retexture'],
		source: modelInput(),
	},
	{
		value: 'remesh',
		name: 'Remesh',
		noun: 'remesh task',
		createPath: '/v2/remesh',
		listType: 'remesh',
		requestSchema: 'RemeshRequest',
		output: 'model',
		taskTypes: ['remesh'],
		source: modelInput(),
	},
	{
		value: 'convert',
		name: 'Convert',
		noun: 'convert task',
		createPath: '/v2/convert',
		listType: 'convert',
		requestSchema: 'ConvertRequest',
		output: 'model',
		taskTypes: ['convert'],
		source: modelInput(),
	},
	{
		value: 'resize',
		name: 'Resize',
		noun: 'resize task',
		createPath: '/v2/resize',
		listType: 'resize',
		requestSchema: 'ResizeRequest',
		output: 'model',
		taskTypes: ['resize'],
		source: modelInput(),
	},
	{
		value: 'uvUnwrap',
		name: 'UV Unwrap',
		noun: 'UV unwrap task',
		createPath: '/v2/uv-unwrap',
		listType: 'uv-unwrap',
		requestSchema: 'UVUnwrapRequest',
		output: 'model',
		taskTypes: ['uv-unwrap'],
		source: modelInput(),
	},
	{
		value: 'rigging',
		name: 'Rigging',
		noun: 'rigging task',
		createPath: '/v2/rigging',
		listType: 'rig',
		requestSchema: 'RiggingRequest',
		output: 'rig',
		taskTypes: ['rig'],
		source: modelInput(),
	},
	{
		value: 'riggingCheck',
		name: 'Rigging Check',
		noun: 'rigging check',
		createPath: '/v2/rigging/check',
		listType: 'rig-check',
		requestSchema: 'RiggingCheckRequest',
		output: 'rigCheck',
		taskTypes: ['rig-check'],
		source: {
			modes: ['taskId'],
			taskIdField: 'input_task_id',
			asset: 'model',
		},
	},
	{
		value: 'animation',
		name: 'Animation',
		noun: 'animation task',
		createPath: '/v2/animations',
		listType: 'animate',
		requestSchema: 'AnimationRequest',
		output: 'animation',
		taskTypes: ['animate'],
	},
	{
		value: 'videoToMotion',
		name: 'Video to Motion',
		noun: 'video to motion task',
		createPath: '/v2/video-to-motion',
		listType: 'video-to-motion',
		requestSchema: 'VideoToMotionRequest',
		output: 'motion',
		taskTypes: ['video-to-motion'],
		source: { modes: ['url', 'binary'], urlField: 'video_url', asset: 'video' },
	},
	{
		value: 'textToImage',
		name: 'Text to Image',
		noun: 'text to image task',
		createPath: '/v2/text-to-image',
		listType: 'text-to-image',
		requestSchema: 'TextToImageRequest',
		output: 'image',
		taskTypes: ['text-to-image'],
	},
	{
		value: 'imageToImage',
		name: 'Image to Image',
		noun: 'image to image task',
		createPath: '/v2/image-to-image',
		listType: 'image-to-image',
		requestSchema: 'ImageToImageRequest',
		output: 'image',
		taskTypes: ['image-to-image'],
		source: {
			modes: ['urls', 'binaries', 'taskId'],
			urlsField: 'reference_image_urls',
			taskIdField: 'input_task_id',
			asset: 'image',
			maxItems: 5,
		},
	},
	{
		value: 'printMultiColor',
		name: 'Print: Multi-Color',
		noun: 'multi-color print task',
		createPath: '/v2/print/multi-color',
		listType: 'print-multi-color',
		requestSchema: 'PrintMultiColorRequest',
		output: 'model',
		taskTypes: ['print-multi-color'],
		source: modelInput(),
	},
	{
		value: 'printSplit',
		name: 'Print: Auto Split',
		noun: 'auto split task',
		createPath: '/v2/print/split',
		listType: 'print-split',
		requestSchema: 'PrintSplitRequest',
		output: 'model',
		taskTypes: ['print-split'],
	},
	{
		value: 'relief',
		name: 'Print: Relief',
		noun: 'relief task',
		createPath: '/v2/relief',
		listType: 'relief',
		requestSchema: 'ReliefRequest',
		output: 'model',
		taskTypes: ['relief'],
		source: { modes: ['url', 'binary'], urlField: 'image_url', asset: 'image' },
	},
	{
		value: 'printRepair',
		name: 'Print: Repair',
		noun: 'print repair task',
		createPath: '/v2/print/repair',
		listType: 'print-repair',
		requestSchema: 'PrintRepairRequest',
		output: 'model',
		taskTypes: ['print-repair'],
		source: modelInput(),
	},
	{
		value: 'printAnalyze',
		name: 'Print: Analyze',
		noun: 'printability analysis task',
		createPath: '/v2/print/analyze',
		listType: 'print-analyze',
		requestSchema: 'PrintAnalyzeRequest',
		output: 'analyze',
		taskTypes: ['print-analyze'],
		source: modelInput(),
	},
];

export function getFamily(value: string): FamilyDef {
	const family = FAMILIES.find((f) => f.value === value);
	if (!family) throw new Error(`Unknown Meshy resource: ${value}`);
	return family;
}

/** The family that produces a task `type`, or undefined for a type the node does not know. */
export function familyForType(type: unknown): FamilyDef | undefined {
	if (typeof type !== 'string' || !type) return undefined;
	return FAMILIES.find((f) => f.taskTypes.includes(type));
}

/**
 * Hand-picked overrides for the generator. Keep this small: anything here is a
 * place where the OpenAPI spec alone does not give a good form.
 */
export interface FieldOverride {
	/** Show the field at the top level instead of under Additional Fields. */
	promote?: boolean;
	required?: boolean;
	/** Extra displayOptions.show conditions, e.g. { mode: ['preview'] }. */
	show?: Record<string, string[]>;
	description?: string;
	default?: string | number | boolean;
	/** Offer a free-text "Custom" choice next to the enum options. */
	allowCustom?: boolean;
	/** Leave the field out of the form entirely. */
	skip?: boolean;
	/**
	 * The n8n parameter name, when it differs from the camel-cased API name. Used for
	 * fields Meshy renamed in v2, so values saved in existing workflows still apply.
	 */
	param?: string;
}

const aiModelOverride: FieldOverride = {
	promote: true,
	allowCustom: true,
	description:
		'Model to use. Model names change often, so pick Custom to type any name Meshy accepts. See https://docs.meshy.ai/api/v2/models.',
};

const textureModelOverride: FieldOverride = {
	promote: true,
	default: 'meshy-7',
	description:
		'Model that paints the textures. Meshy needs one for a textured model, and ignores it when Should Texture is off.',
};

export const FIELD_OVERRIDES: Record<string, Record<string, FieldOverride>> = {
	textTo3d: {
		// Mode is hand-written in descriptions.ts: it adds One Call and has a default per node version.
		mode: { skip: true },
		prompt: { promote: true, required: true, show: { mode: ['oneCall', 'preview'] } },
		preview_task_id: {
			promote: true,
			required: true,
			show: { mode: ['refine'] },
			description: 'ID of the succeeded preview task to texture',
		},
		texture_model: { ...textureModelOverride, show: { mode: ['oneCall'] } },
		ai_model: aiModelOverride,
	},
	imageTo3d: { ai_model: aiModelOverride, texture_model: textureModelOverride },
	multiImageTo3d: { ai_model: aiModelOverride, texture_model: textureModelOverride },
	retexture: {
		// v1 names, kept so saved workflows keep their values.
		texture_prompt: { promote: true, param: 'textStylePrompt' },
		texture_image_url: { param: 'imageStyleUrl' },
		texture_model: {
			...aiModelOverride,
			param: 'aiModel',
			default: 'meshy-7',
			description:
				'Model that paints the textures. Pick Custom to type any name Meshy accepts. See https://docs.meshy.ai/api/v2/models.',
		},
	},
	modelEdit: {
		prompt: {
			description:
				'The change of shape to make, in one sentence. To change color or material, use Retexture.',
		},
		selection_face_indices: {
			description:
				'Triangle indices of the faces to edit, numbered from 0. Leave empty to let any part of the model change.',
		},
		// Data URIs contain commas, so they cannot go in a comma-separated list.
		reference_image_urls: {
			description: 'Public URLs of up to 5 images of what the change should look like.',
		},
	},
	animation: {
		action_id: {
			promote: true,
			description:
				'Library animation to apply. Use the Get Library operation to list IDs. Ignored when Action IDs or Motion Task ID is set.',
		},
	},
	textToImage: { ai_model: { ...aiModelOverride, default: 'nano-banana' } },
	imageToImage: { ai_model: { ...aiModelOverride, default: 'nano-banana' } },
};

/**
 * Version 1 of the node was built on Meshy API v1. These settings keep saved
 * version 1 workflows working the same way on v2. Version 1.1 and later use v2 as it is.
 */
export interface LegacyField {
	/** n8n parameter name under Additional Fields. */
	param: string;
	displayName: string;
	description: string;
	type: 'boolean' | 'number' | 'string' | 'options';
	default: string | number | boolean;
	options?: Array<{ name: string; value: string }>;
	/**
	 * v2 has no such parameter. When it is set on a saved node, the node fails
	 * before creating anything and says what to do instead.
	 */
	removed?: string;
}

/** v1-only fields shown under Additional Fields on node version 1, per family. */
export const LEGACY_FIELDS: Record<string, LegacyField[]> = {
	retexture: [
		{
			param: 'enableOriginalUv',
			displayName: 'Enable Original UV',
			description: 'Whether to keep the UVs of the source mesh. Sends UV Mode "preserve".',
			type: 'boolean',
			default: false,
		},
	],
	remesh: [
		{
			param: 'resizeHeight',
			displayName: 'Resize Height',
			description: 'No longer supported by Meshy. Add a Resize step after Remesh instead.',
			type: 'number',
			default: 0,
			removed:
				'Meshy API v2 Remesh no longer resizes. Remove it and add a Resize step after Remesh.',
		},
		{
			param: 'resizeLongestSide',
			displayName: 'Resize Longest Side',
			description: 'No longer supported by Meshy. Add a Resize step after Remesh instead.',
			type: 'number',
			default: 0,
			removed:
				'Meshy API v2 Remesh no longer resizes. Remove it and add a Resize step after Remesh.',
		},
		{
			param: 'autoSize',
			displayName: 'Auto Size',
			description: 'No longer supported by Meshy. Add a Resize step after Remesh instead.',
			type: 'boolean',
			default: false,
			removed:
				'Meshy API v2 Remesh no longer resizes. Remove it and add a Resize step after Remesh.',
		},
		{
			param: 'originAt',
			displayName: 'Origin At',
			description: 'No longer supported by Meshy. Add a Resize step after Remesh instead.',
			type: 'options',
			default: '',
			options: [
				{ name: 'Bottom', value: 'bottom' },
				{ name: 'Center', value: 'center' },
				{ name: 'Not Set', value: '' },
			],
			removed:
				'Meshy API v2 Remesh no longer moves the origin. Remove it and add a Resize step after Remesh.',
		},
		{
			param: 'convertFormatOnly',
			displayName: 'Convert Format Only',
			description: 'No longer supported by Meshy. Use the Convert resource instead.',
			type: 'boolean',
			default: false,
			removed:
				'Meshy API v2 Remesh no longer converts without remeshing. Remove it and use a Convert step instead.',
		},
	],
	textToImage: [
		{
			param: 'removeBackground',
			displayName: 'Remove Background',
			description:
				'Whether to return a transparent cutout. Off returns the image with its background.',
			type: 'boolean',
			default: false,
		},
	],
	imageToImage: [
		{
			param: 'removeBackground',
			displayName: 'Remove Background',
			description:
				'Whether to return a transparent cutout. Off returns the image with its background.',
			type: 'boolean',
			default: false,
		},
	],
};

/** v2 fields hidden on node version 1, because a legacy field above stands in for them. */
export const V2_ONLY_FIELDS: Record<string, string[]> = {
	textToImage: ['background'],
	imageToImage: ['background'],
};

/**
 * Values Meshy v1 used when a field was left out, where v2 uses a different one.
 * Node version 1 sends these when the field is not set, so saved workflows get the
 * same result as before.
 */
export const V1_DEFAULTS: Record<string, Record<string, unknown>> = {
	imageTo3d: { target_formats: ['glb', 'fbx', 'obj', 'usdz', 'stl'] },
	multiImageTo3d: { target_formats: ['glb', 'fbx', 'obj', 'usdz', 'stl'] },
	retexture: { target_formats: ['glb', 'fbx', 'obj', 'usdz', 'stl'] },
	relief: { target_formats: ['glb', 'stl'] },
	rigging: { skeleton_template: 'meshyrig' },
};
