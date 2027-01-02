# A character motion reference / Agent Sprite Forge applied to 3D
The approved A mesh, material, proportions, costume, camera and 15-character cast remain unchanged. No 2D sprite frames replace the original model. [Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge) generates 2D assets; its animation-planning, action recipes and review workflow are applied here to continuous 3D skeletal motion, not to generate 2D sprites. Each motion has a fixed reference and ordered phases, stable registration and measured ground contact. All source and retargeted quaternion samples are traceable in the reference JS modules.

Human motion source: [CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/), BVH conversion by Bruce Hahne, [conversion mirror](https://github.com/una-dinosauria/cmu-mocap). The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. Derived retargeted samples only (not a resale/download distribution of the raw data). [Animation Mentor run-cycle reference](https://www.animationmentor.com/blog/animating-dynamic-run-cycles/): contact, compression, passing, push-off, airborne and alternating opposite limbs.

| Clip | Duration | Source and phase plan |
|---|---:|---|
| Idle | 2.40s | 02_05 standing segment; subtle breathing, closed loop |
| Walk | 1.10s | 35_01 full alternating capture cycle; contact → passing → opposite contact |
| Run | 0.79s | 35_18 captured stride; compression → toe-off → flight → opposite landing |
| Sprint | 0.44s | 141_01 high-speed run; 127_08 acceleration upper-body blend; quicker cycle, stronger forward lean (not a claim that source is specifically a sprint recording) |
| Crouch | 1.40s | 69_70 squat; lower → hold → rise |
| Jump | 1.12s | 83_42; load → extend → flight → landing → recover |
| Vault | 1.04s | 127_25 captured obstacle jump; gather → hurdle → land |
| Slide | 1.04s | Authored game-specific slide; compress → extend → slide → retract → stand |
| Roll | 1.10s | 127_24 forward acrobatic roll; plant → rotation → ground contact → stand |
| Attack | 0.78s | 141_14 standing punch; wind-up → strike → follow-through → reset |
| Shove | 0.72s | 81_10 push; loading → extension → recovery |
| Stagger | 0.96s | 22_12 stumble; imbalance → corrective steps → recover |
| Knockback | 1.30s | Authored impact → 140_08 captured ground recovery; fall → support → get up |
| Cheer | 1.70s | 142_09 celebration; raise → jump → settle |
| Dive | 1.22s | Authored game-specific forward dive distinct from roll; crouch → horizontal reach → contact → hands/knees → stand |

For gait, the accepted master foot lengths, actual capture swing timing and phase-smoothed upper-body data combine with planted feet/ankle IK. Actions use quaternion interpolation with explicit phase timing; the game retains collision and root movement authority. Transitions interpolate over 180 ms, and recheck the skinned floor-contact envelope. Dense checks for inversion use every vertex, not estimated foot positions. Short gameplay visual timers have been aligned with the animation without changing hit detection, physics or cooldown. The immediate gameplay attack hit is not a separately timed collision at the animation's visible strike frame. Source-derived motion is not a guarantee of natural motion for every character or every possible interrupted sequence; human playback review remains essential.

## Acceptance
- Fixed framing, ordered eighths of every loop / 8 samples spanning each one-shot; actual WebGL screenshots, not drawn poses.
- Check readback of all 15 characters x 18-clip transition sequence (1,236 frames per character at 60 Hz) for finite vertices, floor penetration and abrupt pose discontinuity.
- Additional 15-character gait and phase transition checks, all action independent sample checks, 80 seeded bot races and mobile input regression.
- [All action contact sheets](docs/motion-review.html); [motion studio](docs/studio.html). 
