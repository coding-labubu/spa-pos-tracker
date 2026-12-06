# 电脑、iPad 与 iPhone 响应式界面

把 index.html、assets/app.mjs、assets/payroll.mjs 和 assets/occupancy-engine.mjs 一起替换到 GitHub Pages 发布目录。本包包含此前会员编辑、点客奖励与员工账本更新。版本号 20261206-responsive-calendar。此版布局本身不需要变更 Firestore Rules 或 Square Worker。若此前尚未部署员工个人账本，请按原说明合并 personal-ledger.rules.txt。

- 电脑和 iPad 的预约时间表使用一个独立滚动区域，横向可查看更多技师，纵向可查看较晚时段。表头和时间列固定，同一天刷新数据会保留滚动位置。
- iPhone 日程改为按时间排列的卡片，支持按技师筛选。月历适配窄屏，点击日期可进入日程。设备时间表保留独立滚动。
- 预约表单只有中间内容滚动，关闭按钮和主要操作固定。窄屏使用全屏编辑。通用弹窗使用动态视口高度。

预览图来自本地浏览器实际渲染，使用示例数据。电脑 1440×960，iPad 820×1180，iPhone 393×852。Chromium 验证了这三种尺寸，以及 320 像素窄屏、iPhone 与 iPad 横屏的英文布局。检查了日程和月历页面溢出、设备时间表、横竖滚动位置、预约表单滚动与固定关闭和保存、收款弹窗关闭按钮。尚未部署或使用实体 iPhone、iPad 的 Safari 和系统键盘验证。
