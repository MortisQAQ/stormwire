# 沉井八号

所有素材由本项目创作。以下描述保留生成意图，工具重新生成的内容会变化。本仓库收录实际使用的图像母稿、可重建的 3D 场景和处理好的声音素材。不要将带有下载地址、授权信息和任务标识的回执放进项目。

## 0.4 夜班打字机

用 GPT Image 为本项目制作两幅 1672 × 941 母稿。标题与舱外环境合在一张图里。局内画稿从本项目的空白纸试稿逐步调整构图，移除前景双手，压低水下环境光，最后对齐键盘位置。没有引入参考游戏的截图、贴图、音频或代码。

- `descent-source.png` 采用横幅构图。水面冷光照进深井，右边的 08 号救生舱只有一个暖色舷窗。左边是磨损的米色喷字「沉井八号」和 STORMWIRE，下面留暗部用于排按钮。菜单的点击区域、配速、好友房、工坊与动效均在运行时实现。
- `watch-source.png` 从值班员坐姿平视一台旧机械打字机。深蓝黑搪瓷机身、磨损金属、暗红色带、英文圆键和完整空格键。左上角台灯照亮略微起皱的纸张，淡水渍集中在左缘，右上角小折痕，中央留白。窗外只画深水、电缆和远处光束。独立渲染七只对手舱，避免断电后仍留在底图上。

从项目根目录用 FFmpeg 编码游戏素材。机位和击锤坐标见[美术指南](../docs/ART.md)。

```sh
ffmpeg -i assets/descent-source.png -c:v libwebp -compression_level 6 -quality 94 assets/descent.webp
ffmpeg -i assets/watch-source.png -c:v libwebp -compression_level 6 -quality 94 assets/watch.webp
```

## 沉井与救援

两幅远景使用 ImageGen 绘制，原始文件均为 2172 × 724。机台、舱位、玻璃、流体和文字单独制作。Blender、Three.js 和浏览器内合成步骤见[美术指南](../docs/ART.md)。

### 水下

```text
Create a high-end photoreal cinematic underwater environment matte painting for an original dark survival video game. Ultra wide 3:1 landscape panoramic image, seen from INSIDE the flooded center of a vast abandoned 1960s industrial diving bell launch shaft, looking approximately horizontal with a slight tilt towards the light. The camera is COMPLETELY SUBMERGED at crushing depth, no sky, no horizon, no surface of water, no stars. The environment behind moving game objects. Composition: the upper center just in from the top has a massive circular overhead steel hatch exit seen obliquely from below in foreshortening, with a few cold white high-pressure lamps shining down through its radial iron ribs and grated metal bridge walkways; a thin vertical cable disappears through the center. A majestic shaft of diffused cold cyan light comes through the steel grids illuminating vertical veils of drifting silt in a blue black liquid void. Through the clear water we see huge curving walls with receding ring shaped maintenance catwalks, iron trusses and lit portholes in extreme atmospheric perspective. Both the far left and far right margins are dramatically close to the viewer: massive aged oceangoing industrial cranes, deep red lead primer, riveted steel columns, yellow-black painted bars, hanging thick snagged chains and cables, and a few small warm orange sodium floodlights under protective steel cages. Scattered ghostly clear air bubbles on the far edges. The middle half of the picture is much more open deep blue-green water with very strong depth and volumetric diagonal god rays, lit from above. Very bottom drifts away into bottomless darkness. Favor a detailed real photographed underwater movie set, fine film grain, controlled lighting, subtle halation on lamps, muscular heavy machinery at an overwhelming scale, lit dust, real tin and rust. Oil, rivets, corrosion, tarnish, imperfect lived-in quality, mesmerising eerie beauty, dramatic chiaroscuro between Prussian teal and muted amber. No spacecraft, no planets, no sci fi UI, no typewriter, no human figures, no vehicles, NO diving pods or bells (those will be separate objects), no words or typography, no cockpit or round border around image, no watermarks, no frame. The shot is all the background set. Extremely wide horizontal panoramic composition.
```

### 海面

```text
Create one original photoreal cinematic ultra-wide 3:1 panoramic matte painting. This is a real environment for a survival game, the hopeful last shot, taken from almost sea level after escaping a sunken cable relay station in 1962. Shot with an anamorphic film camera, horizontal, beautifully lit and realistic, not a fantasy illustration. We have just come up for air in an icy North Atlantic swell as a frightening storm finally clears at daybreak. An approaching 1960s ocean-rescue launch, a single modest weathered orange-red and graphite 18-metre working lifeboat with a compact white wheelhouse, two small eye-catching amber deck lights facing us, mast, antennas and a little vermilion nautical pennant, dark rubber fenders, seen clearly from its front starboard quarter as it powers toward us through white spray. One or two small dark crew silhouettes on the deck, too far away for facial details. Vast unbroken horizon and a warm burst of pale yellow sunrise pouring through dark blue storm clouds directly behind and to the RIGHT of the approaching boat. Streaks of burning gold on the water, mist blowing off nearby wave peaks and indigo and bottle-green deep translucent seawater, lower stratum of icy haze, cold white foam, cresting near the lens at far left and right. A few far-off sea birds caught in the rim light. Left distance has a low misty headland with a tiny dark navigation beacon. The story is being found alive. Strong composition, tender, uplifting, golden edged clouds, detailed convincing real materials and shadow. Analog cinematic grade, slight film grain. Composition is critical: panoramic 3:1 frame or wider, HORIZON at the vertical MIDPOINT, launch slightly LEFT of center, at 43% of the width, takes up roughly 17% of the full width. Keep the ENTIRE boat and lights within the middle horizontal band of the picture (between 25% and 66% of image height). The top and bottom 24 percent will be cropped in the game. No window frame, no text or lettering, no readable numbers, no logos, no UI, no visible deck of our own craft, absolutely no typewriter or machinery in foreground, only the view OUT across the ocean at this small approaching lifeboat.
```

```sh
ffmpeg -i assets/shaft-source.png -c:v libwebp -quality 93 -compression_level 5 assets/shaft.webp
ffmpeg -i assets/dawn-source.png -c:v libwebp -quality 91 -compression_level 5 assets/dawn.webp
```

### 接线板下的照片

`keepsake.png` 是 ImageGen 制作的 1536 × 1024 横幅照片。以下是画面要求的摘要。

```text
A full-bleed vintage silver gelatin photograph, 3:2, taken from a boat in the 1950s. A white lighthouse and a keeper’s cottage on a black sea stack. A small figure waves a handkerchief at its foot. Bright wind-blown spray, storm clouds, fine grain, a warm monochrome tint, no desk or frame.
```

[道具脚本](../tools/workshop/effects.py) 给这张照片加纸边、厚度和弯曲，背面卡在接线板下面。两条编织软线在照片前方穿过，投影、反光和遮挡由 Cycles 计算。保存 Blender 文件时图片会嵌入模型。运行版只需要机台图。

## 水下机械声场

用 Sound 生成新的原声素材，FFmpeg 处理。列出的增益是这批录音的后期值。替换素材时请重新测量峰值、试听并核对缓冲区时长，避免机械地沿用增益值。

### 舱室

```text
Foley ambience only, a long seamless stereo interior loop recorded from the operator seat of a small riveted steel diving bell far underwater. Thick muffled water pressure and slow quiet filtered rushing outside the hull, a gentle continuous low rumble from an old electrical circulation pump, distinct intermittent metallic creaks and tiny scattered bubbles sweeping past the portholes, one distant resonant steel knock at 9 seconds, little mechanical tick sounds high up in the space. A heavy, confined, believable underwater atmosphere with long decays, stable bed at both ends. No rhythmic pulse, no music or melody, no voice, no surface waves, no birds, no sonar ping, no typing.
```

从 24 秒中取 1.5 至 22.5 秒为主体，最后 1.5 秒与最初 1.5 秒做等功率交叉淡化后接在主体后。31 Hz 高通，增加 7 dB，用 libmp3lame 质量 2 编码。

### 进纸与泄压

```text
One isolated Foley recording of a vintage manual office typewriter returning its carriage a single time. A small, bright brass margin bell rings with a crisp ting, then the mechanism slides back very quickly on its metal rail with a short textured swishing ratchet, ending in a dry satisfying low mechanical click. One complete fast gesture close to the microphone, gently damped resonance with quiet at the tail, warm and real, clean room tone. No typing sequence, no music, no voices, no repeating.

Create one realistic maritime mechanical sound effect for a first-person game, close inside a steel diving bell. At the very start a brass lever unlatches with a heavy, clear double clunk, followed immediately by a powerful refined burst of compressed air venting through a steel valve. Muffled, deep, vigorous air bubbles roil past the hull outside, a short raspy rattle from the shackle, a distant metallic hull resonance naturally fading into quiet by the end. Convincing physical tone, precise transients, low-end weight, no background bed or voice or music or audible interface beeps.
```

- 进纸从 0.245 秒处开始取 0.9 秒，125 Hz 高通，增加 13 dB，起音淡入 4 毫秒，最后 0.17 秒淡出。
- 泄压从 0.785 秒处取 1.6 秒，68 Hz 高通，起音淡入 12 毫秒，最后 0.34 秒淡出。
- 依此顺序连接两段，单声道、48 kHz、libmp3lame 质量 2。播放速度、音量和声像由 [RadioAudio](../src/client/sound.ts) 控制。

### 破水与回应

```text
Realistic maritime Foley only, one short cinematic sound of surfacing at sea. Begin with the soft muffled sound of bubbles rushing very fast across a submerged metal hatch. At 1 second burst up through a wave with a sudden crisp sparkling splash, seawater washes down the sides in bright stereo detail. At 2 seconds an approaching small rescue vessel about fifty metres away answers with a single distant reassuring tugboat air horn blast lasting one second with a natural open water tail. Water drains away to light lapping sea, a single soft gull and quiet wind. End gently. Real sea recording, wide dynamic range. No music or song, no voices, no speech, no beeping, no synthetic effects, no distorted audio.

One isolated real-world Foley sound effect. A single long deep low coarse air horn blast from an old steel rescue trawler fifty meters across the open sea in fog. Clean location audio with very quiet background and no water splashes. One loud, unmistakable sustained ship's foghorn call begins almost immediately, holds steady for one and a half seconds, shuts off and dies away with distant soft echoes across the water for two seconds. Subtle mechanical flutter of forceful compressed air. No speech, no melody, no second horn, no music.
```

水声从 0.54 秒起裁 4.54 秒，52 Hz 高通，增益 10 dB。另录的 4.4 秒远处汽笛从 1.62 秒处加入，66 Hz 高通，原稿很轻，增益 44 dB。两段各自淡出，限幅后以 48 kHz、libmp3lame 质量 3 编码。胜利触发后延迟 0.68 秒播放，与破水过渡同步。

下方保留 0.2 的制作记录。旧版海面属于独立场景，断路器采样、开关和比赛配乐在本版继续使用。

# 0.2 素材制作记录

这些说明记录的是原始创作方向。实际输出取决于生成结果、选段和后期处理。不同次生成会有差异。项目只使用为 Stormwire 独立制作的素材。

## 风暴海面和救援船

ImageGen 生成，用于 `blackwater-source.png 与 blackwater.webp`。

```text
Create a single new photographic cinematic environment matte plate for an original tense offshore radio racing game. ULTRAWIDE 3:1 landscape panorama. Through the open front of a storm watch station at night, direct sight line out at the sea, NO window frame. The ocean is overwhelming, very close, ink-black teal with huge crests and bright veils of spindrift lit from behind. The eye is just above wave height, looking slightly upwards. A large unmistakably real distressed 1970s steel offshore supply ship in three-quarter profile with its bow pointing to the left, sharply heeling to port on top of a wave, the lit superstructure and crooked aerials near x=68%, the whole ship spanning from x=50% to x=81%. Lifeboats, diagonal tension cables, dark orange rusted hull, authentic fine deck railings and a row of bright warm sodium portholes, searchlights cut through horizontal rain and smoke, a single red maritime flare above the vessel with its glowing red smoky tail bent sideways across the sky. On the left third a huge high breaking wave rears up, an icy white fork of lightning inside distant squall clouds in the left middle illuminates the shear of the water, receding tower silhouettes with two crimson warning lights. Very tactile wet surfaces, dangerous, oppressive, black, steel blue and desaturated cyan with intense sodium orange and scarlet focal highlights. High budget disaster film shot, subtle grain, clarity and immense scale, no sci fi. No people, text, icons, interface, radio hardware, tabletop, hands, guns, branding, border, daylight, sunset, stars or illustration. Composition for a game: the lower 35% will be obscured by a separate foreground cockpit. Keep all crucial details, vessel cabin, big wave crest and flare, in the upper half, from 10% down to 54% of image height. Dark foam-filled sea below the waterline about halfway down. Use the widest landscape ratio available.
```

## 断路器

Sound 生成，用于 `breaker.wav 的金属尾音`。

```text
Cinematic location sound effects sheet, three different single high-voltage circuit breaker explosions from an offshore station, sharp gunshot-like reports. At 0.35 seconds one punchy explosive electrical crack, deep concussive thump and natural metallic room slap then short fizz cutting to quiet. At 3 seconds a second slightly more distant powerful snap and deep steel resonance, dying into silence. At 5.7 seconds a final violent single contactor bang with short sparking tail. Extremely transient, visceral, clear, high fidelity. Long quiet gaps between impacts, clean tail. No music, no voices, no ambient wind.
```

## 信号枪

Sound 生成，用于 `breaker.wav 的瞬态`。

```text
An isolated, single loud emergency flare pistol blast outdoors from the deck of a ship. A short interval of absolute silence, then at 0.35 seconds a single sudden enormous gunshot, a very sharp high snapping CRACK and simultaneous chesty explosive boom, rolls off the steel wall with a quick slapback echo, and a diminishing natural reverberation tail to absolute silence. Very realistic location foley recording of an actual single report, dynamic transient, designed for a dramatic game elimination. Just one shot. No other sounds, no percussion, no scoring, no speech, no wind.
```

## 开关

Sound 生成，用于 `switches.wav`。

```text
Foley library for a heavy vintage naval radio, close studio recording, tactile dry metal. Three separate mechanical sounds, with silence between: at 0.3 seconds one crisp substantial metal switch lever ker-CHUNK with spring return. At 2.6 seconds a rattling relay jams with a fast mechanical double clack and short electrical zap, stops abruptly. At 4.8 seconds one single clean resonant mechanical typewriter carriage bell, small brass ding with delicate natural decaying tail. Quiet background and isolation, no music or speech.
```

## 赛中配乐

Sound 生成，用于 `surge.mp3`。

```text
Original instrumental survival thriller game score, a loop of precisely 24 bars in 4/4 at 120 BPM. Enter immediately on the downbeat at full tense pulse and keep a continuous fast, nervous eighth-note ostinato in low muted cellos and heavily damped industrial drum thuds. Hypnotic sub bass heartbeat, icy bow friction and eerie breathy low brass overtones. An ominously rising two-chord harmonic tension slowly swells without relief, a storm closing over a radio ship in the dark. Leave lots of space from 1 kHz upwards for real mechanical key sounds. Claustrophobic, intimate and cinematic, no lead melody, no epic hits, no voice. Maintain pulse through the very last beat, no intro and no ending, last bar dovetails rhythmically into the first.
```

## 接入

- 图像母稿为 2172 × 724。转成 WebP 后作为海面层。探照灯锚点在画面宽度的 67.5%、高度的 27% 附近，信号弹在宽度的 51.5%、高度的 13.2% 附近。天气、光束和接收机独立于底图。
- 断讯采样在 48 kHz 下把单次信号枪爆响和有金属回声的电路跳闸混合。保留约 3.5 毫秒起音余量，归一化后峰值约 0.945，成品 1.717 秒。游戏用座位决定声像，并用轻微变速区分相邻声源。
- 机械开关采样按 0.6 秒等长分段，供菜单、比赛提示与过载声使用。新配乐经过首尾交叉淡化，成品循环为 47.5 秒。最终成品均在浏览器混音后复听过。
