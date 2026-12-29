# Fit Studio

A local-first workout log and planner with a Chinese interface. It supports short dorm workouts, basketball training, timers, progress summaries and private achievement cards. The optional Node server adds accounts and sync. The hosted app uses local plan suggestions. The sample plans and illustrations are awaiting independent professional review.

[Try the browser-only app](https://easitor.github.io/Fit_studio/) · [Source](https://github.com/Easitor/Fit_studio) · [MIT](../LICENSE) · [Asset notes](../CREDITS.md)

## Run a local copy

Use Node.js 22.13 or later. No install step or API key is needed for the local training workflow.

```sh
git clone https://github.com/Easitor/Fit_studio.git
cd Fit_studio
npm test
npm start
```

Open http://127.0.0.1:8081 in a fresh browser profile. Start with fictional data. No physical exercise is required.

|UI text|Action|
|---|---|
|先看篮球示例|Open the basketball example|
|本周训练|Pick a day with a session, such as Monday|
|开始训练|Open the first exercise|
|记第 1 组|Log a set using synthetic values|
|数据记录|Find backups and exports|
|导出训练组 CSV|Download the current profile’s sets for analysis|
|导出当前档案|Save a JSON backup for restore|

The app can run offline after a successful first load and service worker activation. Storage is per browser and origin. Clearing site data may permanently remove unsynced records. Keep personal backups out of bug reports.

## Reuse a small part

Use the [CSV converter](SET_CSV.md) from another Node project, without accessing the web app. The [synthetic backup](../examples/training.json) contains two loaded sets and one timed set. The service and the converter share the [backup validator](../js/backup.js).

## Contribute a first change

Already using a component in another project? [Report an integration or compatibility gap](https://github.com/Easitor/Fit_studio/issues/new?template=integration.md). A public integration link is optional. Do not include private records.

1. Pick a reproducible issue or a task from [maintenance](MAINTENANCE.md). Check existing discussions and explain how to verify the change.
2. Use a separate branch and fictional records. Add a regression test where possible. Keep old backups readable.
3. Run `npm test`, `node tests/release.cjs` and `npm run check:release`. UI changes also need the browser tests described in [maintenance](MAINTENANCE.md).
4. Open a pull request with the steps, expected result, actual result and any untested cases. Include screenshots made with fictional records for UI changes. English and Chinese reports are welcome.

By contributing, confirm you have the right to share the work under the project license. Include provenance for new assets. Follow the [code of conduct](../CODE_OF_CONDUCT.md). Report security and private data issues through the private channels in [SECURITY.md](../SECURITY.md). Never attach real backups, recovery codes or access tokens to issues.
