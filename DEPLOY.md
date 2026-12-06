# 会员资料编辑与密码验证

把 index.html、assets/app.mjs 和 assets/occupancy-engine.mjs 一起替换到 GitHub Pages 发布目录对应位置。本版标识为 20261206-member-profile-pin。

在会员中心点击「编辑会员」，可更正姓名、手机号／卡号、邮箱、生日、等级和到期日。提交时使用店长现有的四位操作密码。审计日志记录会员编号及修改字段。会费、储值余额、积分、优惠及已有合同保留原记录。

会员编辑沿用原有 Firestore 财务权限。若尚未部署上版员工个人账本，再按上版说明把 personal-ledger.rules.txt 合并到现有 Firestore Rules。语法、仓库测试及本地模拟事务已通过。尚未部署或在真实 Firebase 验证。
