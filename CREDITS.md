# Asset credits

## Avatar

`AvatarSample_L.vrm` by pixiv VRoid Project. The [Tokyo Platform source model](https://github.com/norio/tokyo-platform/blob/main/public/AvatarSample_L.vrm) is reduced to a normalized, depth-only rig in `public/textures/walker.bin` by `scripts/build-shadow.mjs`. See the model's embedded usage terms and [VRM Public License 1.0](https://vrm.dev/licenses/1.0/).

## Webcam tracking

Google MediaPipe tracking runs with `@mediapipe/tasks-vision` and these local model bundles.

- [Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) — [float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task)
- [Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) — [Lite, float16 v1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task)
- [Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker) — [float16 v1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)

## Skies and surfaces

[Poly Haven](https://polyhaven.com/license) provides these assets under CC0.

- [Qwantani Sunrise](https://polyhaven.com/a/qwantani_sunrise_puresky) and [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest
- [Concrete Floor](https://polyhaven.com/a/concrete_floor) and [Forest Floor](https://polyhaven.com/a/forest_floor) by eye-candy.xyz
- [Concrete Floor Worn 001](https://polyhaven.com/a/concrete_floor_worn_001) by Dimitrios Savva and Rico Cilliers
- [Asphalt 02](https://polyhaven.com/a/asphalt_02) and [Concrete Moss](https://polyhaven.com/a/concrete_moss) by Rob Tuytel
- [Corrugated Iron](https://polyhaven.com/a/corrugated_iron) by Dimitrios Savva and Jenelle van Heerden
- [Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) and [Gravel Stones](https://polyhaven.com/a/gravel_stones) by Amal Kumar

## Poster photos and sound

- [Mount Fuji](https://commons.wikimedia.org/wiki/File:0_fuji.JPG) by Shellparakeet and [Spicy miso ramen](https://commons.wikimedia.org/wiki/File:Spicy_miso_ramen.jpg) by Douglas Perkins, both CC0 via Wikimedia Commons
- [Puddle footsteps](https://freesound.org/people/j1987/sounds/106395/) by j1987, CC0 via [SFX Free](https://sfxfree.com/sound/fs-106395-wet-puddle-boot-footsteps), edited into nine steps

## Hangzhou East adaptation

Original engine, summer light, foliage, water, audio and parts of the material pipeline: [Tokyo Platform](https://github.com/norio/tokyo-platform), norio, MIT. Original license included.

[Metal 032](https://ambientcg.com/view?id=Metal032) by ambientCG, CC0. Converted from 1K Colour, Roughness and NormalGL to BC7 and BC5 KTX2. Blender geometry and signage were made for this local adaptation. Photographic adaptations are credited below.

- [Hangzhou East Railway Station Platform 12-13 LED Screen](https://commons.wikimedia.org/wiki/File:Hangzhou_East_Railway_Station_Platform_12-13_LED_Screen.jpg) by [Yxh1433](https://commons.wikimedia.org/wiki/User:Yxh1433), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Original in texture-sources/surfaces/hzd-led.jpg. The cropped, perspective-corrected display in textures/led.webp, including the face with reordered platform numbers and adjusted screen lighting, is distributed under the same CC BY-SA 4.0 license. The photographed service is historical.
- Poly Haven, [Metal Plate 02](https://polyhaven.com/a/metal_plate_02) and [Fabric Pattern 05](https://polyhaven.com/a/fabric_pattern_05), CC0. Surface detail for passenger car paint and seat upholstery. No commercial liveries used.

- [Interior of CRH380B-358703 (second class cabin), 2024](https://commons.wikimedia.org/wiki/File:Interior_of_CRH380B-358703_(second_class_cabin)_20241128174055.jpg), XiaYZ2023, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The front headrest textile crop (textures/cloth.webp), mapped to a folded cover and shaded in the scene, remains licensed CC BY-SA 4.0. Interior only.

The prepared LED faces in textures/depart.webp and textures/return.webp are derivatives of the same Yxh1433 photograph, CC BY-SA 4.0. Edits include a perspective correction, screen luminance, a reconstructed clock face and reversed number placement on one side. No open font files are assumed. The separate raised sign uses locally installed Microsoft YaHei Bold outlines. No font files are bundled.

- [G7681 at Hangzhoudong, January 2023](https://commons.wikimedia.org/wiki/File:G7681_at_Hangzhoudong_(Jan,_2023).jpg) and [杭州东站站台地标](https://commons.wikimedia.org/wiki/File:杭州东站站台地标.jpg) by Leiem, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Source photographs in texture-sources/surfaces/south3.jpg and platform.jpg. Extracted and rectified sign lettering, direction markings and platform graphics in textures/exit.webp, station.webp and platform.webp.
- [Light grey granite rock seamless stone surface texture](https://commons.wikimedia.org/wiki/File:Light_grey_granite_rock_seamless_stone_surface_texture.jpg), CC0. Colour photograph with inferred relief and roughness, converted to granite KTX2 maps.
- [Green Metal Rust](https://polyhaven.com/a/green_metal_rust) by Poly Haven, CC0. Diffuse, normal and roughness adjusted for maintained enamel on the historic coach, converted to enamel KTX2 maps.
