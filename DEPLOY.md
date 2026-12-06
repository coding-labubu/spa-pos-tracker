# 服务计时可更换按摩师与业绩归属

将包内的 index.html、assets/app.mjs 和 assets/occupancy-engine.mjs 一起覆盖到 GitHub Pages 发布源的对应路径并提交。发布版本为 20261206-timer-therapist-transfer。请让门店各设备刷新到该版本。无需更新 Firebase 规则、迁移数据或更新 Square Worker。

进行中的计时卡片可在「更改项目」后点击「更换按摩师」。可选可用的接手按摩师，并指定业绩和提成归属。默认保留当前业绩归属。结账前仍可调整归属。换人沿用原计时和房间安排，原排工轮次仍计为原开单按摩师。结账时小费按现在的服务按摩师录入。

已通过语法检查、仓库现有 13 项测试和本地换人、归属、结账数据及占用冲突测试。尚未部署或在门店验证 Firebase 多设备与 Square。
