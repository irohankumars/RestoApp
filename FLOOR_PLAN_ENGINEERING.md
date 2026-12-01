# Floor Plan Engineering Tracker

| Brick | Verification |
| --- | --- |
| 1. Clean foundation | Native SVG editor opened in Expo Go. |
| 2. Canvas and coordinates | One-finger pan verified previously. Fit and zoom buttons exercised at 100 objects. Current two-finger focal stability unverified. |
| 3. Universal objects | Rectangle, text and table rendered on Android. Versioned schema round trip passed. |
| 4. Construction | Rectangle drawn and set to 17 m × 33 m using on-device inputs. Wall snapping passed in model tests. Walls and circles still need on-device testing. |
| 5. Manipulation | Single selection, exact resize, copy/paste and undo/redo exercised. Remaining transforms and cancellation need device coverage. |
| 6. Text | Label created and edited on Android. |
| 7. Components | Four-seat table placed on Android. Remaining capacities and fixtures need device coverage. |
| 8. Tool controls | Draw, Select, Text and Items exercised. |
| 9. Draft persistence | Supabase draft saved and reopened with 100 objects after route exit and a full Expo Go restart. Full data comparison and isolation remain to be confirmed. |
| 10. Functional verification | 100 objects created by actual UI presses. This is an overlapping-copy stress case. Initial 97 rapid Paste taps produced only 57 copies. Paced taps reached 100. Android gfxinfo recorded 3 of 3 janky frames with a 250 ms 95th percentile in the sampled pan/zoom run. The sample is insufficient for a performance pass. |

Added explicit Zoom In, Zoom Out and Fit controls. Numeric fields submit and blur on Enter. A React memo experiment caused an SVG runtime error and was reverted.
