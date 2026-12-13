# Decisions

Append only. Each row is a decision the owner confirmed. Question numbers match [hig/README.md, section 6](hig/README.md).

| # | Date | Decision | Written into |
|---|---|---|---|
| Q3 | 2026-12-13 | Target the current Apple design generation only: iOS 27 / macOS 27. | docs/decisions.md (research docs still say "26" in places) |
| Q1 | 2026-12-13 | Mimic both iOS and macOS in one codebase; a platform attribute switches the size set. Prototypes start with iOS. | docs/decisions.md |
| Q28 | 2026-12-13 | Build our own library. The owner looked at all existing candidates and rejected them as half implementations. No adoption or fork. | docs/decisions.md |
| Q27 (part) | 2026-12-13 | Owner has a Figma account and an iPhone or iPad, no Mac with Xcode. Sizes come from Apple's iOS 27 / macOS 27 Figma kit through the Figma API; motion timings from high frame rate recordings on the device. Whether provisional third-party values may ship meanwhile is still open. | docs/decisions.md |
| Benchmarks | 2026-12-13 | Enough benchmark runs. The measuring phase is closed with the results in doc 12 (desktop, Android, one iPhone). No older iPhone run and no further Full app runs are planned; the gaps stay listed in doc 12 as known limits. | docs/hig/12-benchmark-results.md |
| Q27 (motion) | 2026-12-13 | The current motion values in the prototypes are good enough to start with. Device recordings are not needed now; timings can be perfected later. Sizes already come from the Figma kit (doc 10). | docs/decisions.md |
| Research phase | 2026-12-13 | The research and documentation phase is finished. It is delivered in pull request #2. | docs/hig/README.md |
