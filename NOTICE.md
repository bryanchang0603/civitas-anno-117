# Credits and third-party notices

Original Civitas code is licensed under the [MIT license](LICENSE). Derived layout logic and catalog work credit [Taludas, Anno 117 Layout Tool, revision fddaff6](https://github.com/Taludas/Anno-117-Layout-Tool/tree/fddaff6c7134fb6dc0e94ce2ab67e1c3c1cdde63) under its [MIT notice](client/LICENSE.txt). Building metadata, GUIDs, names, research and localized strings reflect game data and community catalog work. The data snapshot can differ from your installed patch.

Anno 117: Pax Romana, its trademarks, game content and original translations belong to Ubisoft and their respective owners. The MIT grant covers the project’s original code only. The repository excludes the game archives and proprietary icon files. Do not submit those assets in pull requests.

The browser uses [Lucide icons](client/lucide-license.txt), [DM Sans](client/dm-sans.txt), [Lora](client/lora.txt) and [bcdec](client/bcdec-license.txt). The optional texture decoder is compiled from [decode.c](codec/decode.c) and [bcdec.h](codec/bcdec.h) using the command in the source header. The Node.js package lock records MCP SDK and validation dependencies. Their upstream licenses apply.

The 14 workforce factors and aggregated goods baselines in `client/profiles.mjs` were derived from [Anno 117 Calculator parameters, revision 8789d63](https://github.com/anno-mods/anno-117-calculator/blob/8789d6306b7fe8a8c8cabc965092b1b7198ea1ec/js/params.js) under the [calculator license](client/calculator-license.txt). Balance values belong to Ubisoft. Rebuild using `node scripts/residence-data.mjs /path/to/js/params.js`. The model assumes all regular non-building goods are supplied, excluding needs gated by items. These are estimates and may differ by patch or progression.
