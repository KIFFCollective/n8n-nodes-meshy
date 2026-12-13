# Changelog

## Unreleased

### New features

- New **Model Edit** resource (`/v2/model-edit`): change the shape of a model from a prompt.
- New **Video to Motion** resource (`/v2/video-to-motion`): turn a video of a person into a motion clip, returned as `model_urls.glb`.
- New **Add Low Poly**, **Low Poly Detail** and **Low Poly Target Formats** fields for Text to 3D, Image to 3D and Multi-Image to 3D. New model choices `meshy-7.5` and `meshy-t3-preview`, and `4k` geometry for Multi-Image to 3D.
- Changes on Meshy's side that can affect existing workflows: `latest` (and no model) now means Meshy 7.5; Rigging a model that cannot be rigged now creates a task that fails with `model_not_riggable` instead of refusing the request; Get Usage rows now include `source`, `task_type` and `user.email`, and include past team members' tasks.
- New **Rigging Check** resource. Creates a task that checks whether Meshy can rig and animate a model, and which animation type it fits. Returns `rigging_check` with `riggable`, `animation_type`, `animatable` and `reasons` (code + message). Download is not available for this resource.

### Meshy API v2

Meshy's v1 endpoints stop working on 15 March 2027. The node now uses Meshy API v2 for everything (#3).

- Every task is read, listed and deleted through `/v2/tasks`, and created on `/v2/<task type>`. Balance, usage, the animation library and the credential test use their `/v2` routes.
- The Meshy node has a new version, 1.1, for new nodes. Saved workflows keep version 1, which behaves as before wherever v2 allows it. See "Node versions" in the README.
- Text to 3D has a new **One Call** mode that makes a model, textured or not, in one task. It is the default on version 1.1. Preview and Refine still work but are marked deprecated: Meshy stops accepting them on 15 March 2027.
- Image to 3D, Multi-Image to 3D and Text to 3D (One Call) have a **Texture Model** field, default Meshy 7. Meshy v2 needs one for a textured model.
- Retexture follows Meshy's renames: Text Style Prompt is now **Texture Prompt**, Image Style URL is **Texture Image URL**, and AI Model is **Texture Model** (now required, default Meshy 7; `latest` is sent as `meshy-7`). Saved values carry over. New **UV Mode** field.
- Text to Image and Image to Image have Meshy's **Background** field on version 1.1. Version 1 keeps **Remove Background**.
- Cancel only deletes a task that is still PENDING. Meshy v2 has no cancel: deleting removes a task and its files for good, so Cancel now checks the status first and leaves running and finished tasks alone.
- Errors use Meshy's v2 error codes. The error details show Meshy's message, the code and a link to the docs when Meshy sends one. A parameter Meshy does not accept is named in the details.
- Stop After waits the `Retry-After` the create response asks for before the first poll, and does not poll a task that is already finished when created (Print: Analyze can do this).
- Get, Wait and Download normalise a task by its own type, so a task ID of another type no longer fails.
- Output: new `type`, `expires_at` and `consumed_credits` fields, and errors gain `doc_url`. The other fields keep their names and meaning.
- Meshy Trigger reads both webhook payload versions, and adds `webhook_version` and `is_test` to its output. Set your Meshy webhook's payload version to v2.
- The vendored spec, docs and fixtures are now Meshy's v2 versions, and the weekly spec check watches the v2 spec.

#### Breaking changes

- `raw` is now Meshy's v2 task object: results are under `raw.output` and the request under `raw.input`. Expressions that read v1 fields from `raw` (such as `raw.result`, `raw.model_urls` or `raw.depth_map_url`) need updating. The normalised fields (`model_urls`, `thumbnail_url`, `image_urls` and so on) are unchanged.
- `name` is always null, because v2 tasks have no name.
- Fields Meshy v2 removed are no longer offered or sent: Name (Text to 3D, Image to 3D, Multi-Image to 3D, Rigging, Animation), Experimental, Image to 3D Model Type, Alpha Thumbnail (Image to 3D, Multi-Image to 3D, Retexture, Remesh, Print: Repair) and Retexture Art Style. Values saved in these fields are dropped.
- Remesh can no longer resize, move the origin or only convert. On version 1, a node with Resize Height, Resize Longest Side, Auto Size, Origin At or Convert Format Only set now fails before creating a task. Add a Resize or Convert step instead.
- On version 1.1, Meshy's v2 defaults apply: GLB only for target formats, the `mixamo` skeleton for Rigging, and a transparent background for Text to Image and Image to Image.
- The Retexture AI Model choices `meshy-6` and `latest` are gone. `latest` is sent as `meshy-7`; a saved `meshy-6` is rejected by Meshy.

### Earlier unreleased changes

- Updated to Meshy's latest OpenAPI spec.
- Text to 3D no longer has the **Seed** field, because Meshy removed `seed` from the API. Saved workflows that set Seed will stop sending it.
- New **Thumbnail Resolution** field (512 or 1024 pixels) under Additional Fields for Text to 3D, Image to 3D, Multi-Image to 3D, Retexture, Remesh and Print: Repair.
- New **Auto Polycount** field for Image to 3D. Meshy picks the face count from the image. It only works with Smart Topology and meshy-t2.5.
- Longer description for the print height field on Print: Repair and Print: Analyze.

## 0.2.0 (2026-11-22)

- Create has a new **Stop After** setting: Task Created (default, same as before), Task Finished or File Downloaded. One Meshy node can now create a task, wait for it and download the file.
- With several items, Stop After creates every task first and then checks them all together. When the plan's limit on running tasks is full, the next create waits for a slot. No create is ever sent twice for one item.
- If an error happens after tasks were created, the error lists every task ID from the run.
- Wait has a new option, **Return Task on Timeout**.
- New example: `examples/one-node-image-to-3d.json`.
- Existing workflows work as before. The node version stays 1.

## 0.1.1

- Published from GitHub Actions with npm provenance, which n8n needs for verification. No code changes.

## 0.1.0 (2026-11-22)

First version.

- Meshy node with one resource per task type in Meshy's OpenAPI spec: Create, Get, Get Many, Cancel, Wait and Download for each.
- Any Task Type resource for sub-workflows that handle several task types.
- Animation library lookup, credit balance and usage.
- Meshy Trigger node for Meshy webhooks, with secret check, dedupe and filters.
- Example workflows in `examples/`.
