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
