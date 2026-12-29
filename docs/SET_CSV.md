# Fit Studio training sets · CSV v1

[Source and issue tracker](https://github.com/Easitor/Fit_studio) · [MIT license](../LICENSE)

Convert a Fit Studio JSON backup into a table with one row per recorded working set. The converter uses Node.js 22.13 or later, runs offline and has no package dependencies. It does not start a server, read your account or upload the backup.

## Try it with synthetic data

Run these commands from the repository or extracted exporter directory.

```sh
node tools/export-sets.cjs examples/training.json
node tools/export-sets.cjs examples/training.json --profile sample --out fitstudio-demo.csv
```

The first command writes the table to standard output. The second creates a new file. If the file exists, the converter refuses to replace it. Use a private directory. In a shared shell, prefer `--out` so records stay out of terminal scrollback. A successful conversion exits with code 0. Invalid input, an ambiguous profile or a write failure returns a nonzero exit code.

```csv
date,exercise_id,set_index,weight_kg,amount,unit,rpe
2026-01-05,goblet-squat,1,12.5,8,reps,7
2026-01-05,goblet-squat,2,12.5,6,reps,
2026-01-05,plank,1,0,25,seconds,
```

## Read the table

UTF-8 without BOM, comma separated, CRLF line endings, one header. Rows follow the original log and set order. The table can be empty except for the header. Import exercise IDs as text to avoid spreadsheet type conversion.

|Field|Meaning|
|---|---|
|date|Selected training day in YYYY-MM-DD format, without a time or timezone|
|exercise_id|Exercise key as stored. Letters, digits, underscore, colon, period and internal hyphens are allowed. A leading hyphen is rejected|
|set_index|One-based position inside that log entry. Multiple entries may share the same date and exercise, so this is not a unique row ID|
|weight_kg|Recorded external load in kilograms. Zero is distinct from missing|
|amount|Positive recorded quantity. Skip rows without positive quantities|
|unit|One of reps, reps_per_side, seconds, meters or blank for unknown. Do not sum different units|
|rpe|Recorded effort rating. Blank when missing or stored as the unset value zero|

The converter uses the stored sets array, even when empty. Older entries with no array use the recorded top-level quantity. Missing units remain blank. The export excludes warm-ups, notes, pain flags, body weight, profile metadata, credentials and shared partner profiles. Dates and training data are still personal. Only share fabricated examples.

## Integrate without a browser

```js
const convert = require('./tools/export-sets.cjs');
const sample = require('./examples/training.json');
const csv = convert(sample, 'sample');
```

The input must be a Fit Studio backup with app value `fit-studio` (v1 or unversioned) or a legacy `fitstudio` entries array. A backup with multiple local profiles requires an explicit local profile ID. The active profile is never chosen implicitly in that case. Invalid backup data fails validation before any output is produced. The library throws on failure. CLI errors omit record contents.

## 中文使用说明

网页入口在「数据记录 → 导出训练组 CSV」。命令行支持单档案、全量 JSON 和旧版 entries。多个本机档案时，用 `--profile` 指定 profiles.list 中的 id，或在网页先导出当前档案的 JSON。无需联网或安装依赖。请用新文件名，工具会拒绝覆盖已有文件。

每行是一组正式训练，依次为日期、动作 ID、组序、负重公斤数、完成量、单位、用力程度。单位对应次数、每侧次数、秒、米。旧记录缺失的单位留空。CSV 适合分析，恢复训练档案仍需原始 JSON。
