# n8n-nodes-meshy

This is an n8n community node for the [Meshy](https://www.meshy.ai) API. It lets you generate 3D models, textures, rigs, animations and images from your n8n workflows. It uses Meshy API v2.

This package is **unofficial**. It is not made or supported by Meshy.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

## Known gaps

These items are not verified yet, or are not covered:

- Get Usage needs a Studio or Enterprise team key. It is not tested live.
- The move to Meshy API v2 is tested against Meshy's v2 spec and docs examples only. The live tests have not been run against v2 yet.
- Meshy's docs say `Retry-After` is sent with a create and while a task is PENDING or IN_PROGRESS. The node uses it when present and waits 5 seconds when it is absent.
- Creative Lab is not covered, because it is not part of Meshy API v2. Text to Motion is not covered yet. Animation accepts the ID of a Text to Motion or Video to Motion task as its `motion_task_id`.
- Model Edit and Video to Motion are tested against Meshy's v2 spec only. They have not been run live.
- Get Usage does not offer Meshy's `sources` filter, so it lists API tasks only.

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation. The package name is `n8n-nodes-meshy`.

## Operations

The **Meshy** node has one resource per Meshy task type:

Text to 3D, Image to 3D, Multi-Image to 3D, Retexture, Remesh, Convert, Resize, UV Unwrap, Model Edit, Rigging, Rigging Check, Animation, Video to Motion, Text to Image, Image to Image, Print: Multi-Color, Print: Auto Split, Print: Relief, Print: Repair and Print: Analyze.

Each of these resources has the same operations:

| Operation | What it does |
| --- | --- |
| Create | Starts a task. By default it returns the ID straight away. Set **Stop After** to also wait for the task, or to wait and download the file. Credits are charged when the task is created. |
| Get | Gets a task by ID. Any task ID works: the output follows the task's own type. |
| Get Many | Lists tasks of this type, newest first. |
| Cancel | Cancels a task that is still PENDING: Meshy deletes it and refunds the credits. A task that is running or finished is left alone, and Cancel fails with its status. |
| Wait | Checks the task until it succeeds or fails. |
| Download | Saves a result file (GLB, FBX, OBJ, USDZ, STL, 3MF and others) as n8n binary data. (Not available for Rigging Check.) |

Animation also has **Get Library**, which lists the preset animations and their IDs. This call is free.

The **Any Task Type** resource has the same operations. Its task type is a normal parameter, so you can set it with an expression. Its Create operation takes the raw JSON body from the Meshy docs. This is useful in sub-workflows that handle more than one task type.

The **Account** resource has **Get Balance** and **Get Usage**.

The **Meshy Trigger** node starts a workflow when Meshy sends a webhook for a task.

### Node versions

New Meshy nodes are version 1.1. Workflows saved before the move to Meshy API v2 keep version 1, which works the same way as before:

- Text to 3D **Mode** defaults to Preview on version 1 and to **One Call** on version 1.1. One Call makes the model in one task. Meshy stops accepting Preview and Refine on 15 March 2027.
- Text to Image and Image to Image: version 1 keeps the image background unless **Remove Background** is on. Version 1.1 has Meshy's **Background** field, which removes the background by default.
- Version 1 sends the defaults Meshy v1 used where v2 changed them: GLB, FBX, OBJ, USDZ and STL for Image to 3D, Multi-Image to 3D and Retexture, GLB and STL for Relief, and the `meshyrig` skeleton for Rigging. Version 1.1 leaves these to Meshy (GLB only, and the `mixamo` skeleton).
- Retexture **Enable Original UV** stays on version 1 and sends UV Mode `preserve`.
- Remesh can no longer resize, move the origin or convert without remeshing. On version 1, a node with Resize Height, Resize Longest Side, Auto Size, Origin At or Convert Format Only set fails before creating anything. Add a Resize or Convert step instead.

To move a node to version 1.1, delete it and add it again.

### Output

Get, Wait and Get Many return the same fields for every task type:

```json
{
  "id": "018a210d-...",
  "family": "imageTo3d",
  "type": "image-to-3d",
  "status": "SUCCEEDED",
  "progress": 100,
  "name": null,
  "model_urls": { "glb": "https://assets.meshy.ai/...", "fbx": "https://assets.meshy.ai/..." },
  "thumbnail_url": "https://assets.meshy.ai/...",
  "texture_urls": [],
  "error": null,
  "created_at": "2026-11-22T09:53:35.000Z",
  "finished_at": "2026-11-22T09:54:01.000Z",
  "expires_at": "2026-11-25T09:54:01.000Z",
  "consumed_credits": 30,
  "raw": { "...": "the task object from Meshy, with `input` and `output`" }
}
```

Timestamps are ISO strings. The original epoch milliseconds are still in `raw`. `expires_at` is when the file links stop working. `name` is always null for tasks read through Meshy API v2. Errors have `message`, and `code`, `type` and `doc_url` when Meshy sends them. For Rigging and Animation, the rigged and animated files are copied into `model_urls`, so Download works the same way for every task type. Text to Image and Image to Image also return `image_urls`. Rigging Check returns `rigging_check` with the rigging analysis. Video to Motion puts its motion clip in `model_urls.glb`.

## Credentials

1. Create an API key on the [Meshy API settings page](https://www.meshy.ai/settings/api). Keys start with `msy_`.
2. In n8n, create a **Meshy API** credential and paste the key. The credential test reads your credit balance, which is free.
3. Only if you use the Meshy Trigger: also paste your webhook secret into the credential (see below).

Meshy retired its shared test-mode key in September 2026. Every task you create uses real credits.

## Compatibility

Built with `@n8n/node-cli` 0.57. Tested on n8n 2.48.7 (self-hosted, Docker) with Node.js 22.

## Usage

### One node: create, wait and download

Create has a **Stop After** setting:

| Stop After | What you get |
| --- | --- |
| Task Created (default) | `{ id, status: "PENDING", family }`, straight away. This is how Create worked before 0.2.0. |
| Task Finished | The finished task, the same as Wait returns. |
| File Downloaded | The finished task and the chosen file as binary data, the same as Download returns. |

So a text prompt to a GLB file can be one Meshy node (Create, Stop After: File Downloaded) instead of three (Create, Wait, Download). The fields that appear (Timeout, Format, Put Output File in Field and the options) work the same as on Wait and Download. For Text to Image and Image to Image, Format defaults to Image.

With several input items, the node creates every task first, then checks them all together, so a batch takes about as long as its slowest task. If your Meshy plan is already running as many tasks as it allows, the node waits for one of its tasks to finish before it creates the next. Meshy refuses those creates before making a task, so nothing is charged twice. The timeout covers the whole batch.

If something goes wrong after tasks were created, the error lists every task ID from the run. Those tasks keep running on Meshy, so use Get or Wait with the IDs instead of running the node again. With **Continue On Fail** on, each item gets its own result or error instead.

Turn on **Return Task on Timeout** to get a still-running task as normal output instead of an error. You can check its `status` and run Get later. Turn off **Error on Failed Task** to get a failed task as output. No file is downloaded for it.

For long jobs, holding an execution open for many minutes is not ideal. Use Task Created with the Meshy Trigger instead.

| Need | Setup |
| --- | --- |
| Run it and get the file | Create with Stop After: File Downloaded |
| Look at the task before choosing a format | Create with Stop After: Task Finished, then Download with Download From: Input Item |
| Fire and forget, react later | Create with Stop After: Task Created, plus the Meshy Trigger |
| Textured model from text | Two Meshy nodes: preview, then refine with the preview's `id` as Preview Task ID |

`examples/one-node-image-to-3d.json` does the same job as `examples/m1-image-to-3d.json` with one Meshy node.

### Chaining tasks

Most tasks can take the ID of an earlier task as their input. Pick **Previous Task** as the Input Type and use an expression such as `{{ $json.id }}`. A typical chain looks like this:

1. Image to 3D: Create, then Wait
2. Remesh: Create with the previous task ID, then Wait
3. Rigging: Create with the remesh task ID, then Wait
4. Animation: Create with the rig task ID and an action ID from Get Library, then Wait
5. Animation: Download, format FBX

The `examples/` folder has this workflow and several others. You can import them into n8n. After importing, select your Meshy credential in each Meshy node.

### Image inputs

Image fields take a public URL, or an n8n binary property. The node sends binary data as a base64 data URI. Meshy accepts JPG, PNG and WebP images up to 20 MB.

### Model Edit, Video to Motion and low-poly models

Model Edit changes the shape of an untextured, watertight model from a one-sentence prompt. Meshy's docs list which earlier tasks it accepts, for example an Image to 3D task made with **Should Texture** off.

Video to Motion takes a video URL or an n8n binary file (200 MB at most). To play the clip on a biped rig, create an Animation task and set **Motion Task ID** to the Video to Motion task's `id`.

**Add Low Poly** (Text to 3D, Image to 3D and Multi-Image to 3D, under Additional Fields) costs extra credits. The low-poly model is in `raw.output.low_poly`. Use its `id` as a task ID to get or download it.

### Do not turn on Retry On Fail for Create

Meshy has no idempotency key. If a create call is retried after a timeout or a server error, Meshy can create and bill a second task. The node never retries Create by itself. If Create fails with a server error, use Get Many to check whether the task was made before you try again.

Reads (Get, Get Many, Wait, Download) wait for `Retry-After` and retry when Meshy rate-limits them.

### Wait

Wait (and Create with Stop After past Task Created) stops after 10 minutes by default, and at most after 50 minutes. Your n8n instance may have its own execution time limit, which can be shorter, for example on n8n Cloud. When it stops, the task keeps running on Meshy and is not charged again. The error message shows the task ID, so you can run Wait or Get again later.

By default, Wait stops with an error when a task fails or is canceled. Turn off **Error on Failed Task** to get the task as normal output instead. Meshy refunds credits for failed tasks. Turn on **Return Task on Timeout** to get the still-running task as output when the timeout runs out.

### Downloads expire

Meshy keeps generated files for 3 days on plans other than Enterprise. Download them soon after the task succeeds. For safety, the node only downloads over https from `meshy.ai` hosts unless you turn on **Allow Any HTTPS Host**.

### Meshy Trigger

Meshy has no API for creating webhooks, so the node cannot register itself.

1. Activate your workflow, then copy the trigger node's **Production URL**.
2. On the [Meshy webhooks page](https://www.meshy.ai/developers/webhooks), create a webhook with that URL as the Payload URL. Set **Payload version** to v2.
3. Copy the webhook's secret into the **Webhook Secret** field of your Meshy API credential.

Webhooks still on payload version v1 also work: the trigger reads both and returns the same fields. Its output also has `webhook_version` (`v1` or `v2`) and `is_test`, which is true for deliveries sent with **Send test** on Meshy's webhooks page. Skip paid follow-up work for test deliveries.

The trigger rejects deliveries without the right secret. It ignores repeated deliveries of the same task and status, and ignores an IN_PROGRESS update that arrives after the final one. Every active Meshy webhook receives every API task, so use the Task Types and Statuses filters to keep only what you need.

## Development

```sh
npm install
npm run dev        # n8n on http://localhost:5678 with this node loaded
npm run lint
npm run build
npm test           # unit tests, no network
npm run generate   # rebuild create fields from docs/vendor/openapi.yaml
npm run hooks:install  # run lint and format checks before each commit
```

The create fields for each task type are generated from Meshy's API v2 OpenAPI spec by `scripts/generate-from-openapi.mts`. To update after Meshy changes the API, copy the new spec from https://docs.meshy.ai/api/v2/openapi.yaml into `docs/vendor/openapi.yaml` and run `npm run generate`. CI fails if the generated file is out of date, and a weekly job opens an issue when the live spec changes.

Live tests run the real node code against the Meshy API and spend real credits (about 21 per full run). They are off unless you ask for them:

```sh
MESHY_LIVE=1 MESHY_LIVE_MAX_CREDITS=50 npx vitest run test/live
```

The key is read from `MESHY_API_KEY` or a `.env` file. Task IDs are saved in `test/live/.state.json`, so a rerun resumes instead of paying again. Delete that file to start fresh.

Design decisions are listed in [DECISIONS.md](DECISIONS.md).

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Meshy API documentation](https://docs.meshy.ai)
- [Meshy API v2 OpenAPI spec](https://docs.meshy.ai/api/v2/openapi.yaml)

## Version history

See [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE.md)
