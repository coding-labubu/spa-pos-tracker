# 点客奖励

## 更新文件

把 index.html、assets/app.mjs、assets/payroll.mjs 和 assets/occupancy-engine.mjs 一起覆盖到 GitHub Pages 发布目录。版本号为 20261206-booking-request-rewards。员工个人账本沿用上一版的 personal-ledger.rules.txt。

本版沿用现有店主财务和工资单权限。若当前 Firestore Rules 使用字段白名单，应在现有授权条件内加入本版使用的可选字段，并在测试店铺验证再上线。

- 店铺账本根记录 bookingRewardRule，坐标为现有 cloudDocRef。值包含 enabled、mode 和 value。
- 预约 record.requestedStaffId、record.guestArrangements 中的 requestedStaffId，以及计时 record.requestedStaffId。
- 已结账项目 record.bookingRequestReward，包含 staffId、cents、service。Square 付款锁中的 bookingRewardRule 和购物车条目的 requestedStaffId 供恢复结账使用。
- 工资单 requestRewards 是可选数组，每条包含 id、date、service、cents。工资金额结构不变。奖励计入现有 bonus，界面单独列出其中的点客奖励和每笔明细。员工签字更新规则应继续只允许现有签字字段变动，并保留 requestRewards。

## 门店流程

1. 从「商家设置 → 员工与账号 → 点客奖励」启用奖励，选固定美元金额或项目实收百分比。
2. 顾客预约点名时选技师并勾选「顾客点名」。多人预约可逐位勾选。原有预约需要人工核对后标记。
3. 该技师实际服务并结账后生成奖励。百分比按折扣及自定义价格后的项目金额计算，不含小费和另外收取的手续费。拆分付款每个项目只计一次，普通排工和换给其他技师完成的预约不计。
4. 工资单按结账账目日期汇总，员工预览、签字和打印都显示逐笔明细及合计。已签工资单保存当时的快照。重新调整奖励设置不追溯已完成订单。

已通过 JavaScript 语法检查、仓库 13 项测试和本地奖励及工资计算测试。尚未部署，也未验证真实 Firebase 规则、Square 付款恢复或员工端线上签字。
