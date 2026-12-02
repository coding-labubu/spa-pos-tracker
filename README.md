# Phase 5B.3.3G — 20261202-global-05b33g
基于 5B.3.3F，日语、韩语、泰语各新增40个主词库翻译（共120），覆盖各566/978。按英文基准词条排序选取首40个缺失词条，主要为无记录、未配置、休假等状态。保留已有翻译和英文回退。

## 部署及替换清单
解压 ZIP 到 GitHub 仓库根目录，按原路径覆盖 index.html、assets/app.mjs、assets/i18n.mjs、assets/locales/{ja,ko,th}.json、tools/test-asian-localization.mjs、tools/localization-audit.json、tools/master-coverage.json、README.md。保留其他文件。不需要修改 Firebase Rules、Square Worker 或数据库。提交后刷新页面并核对版本。

## 验收
运行 `node tools/test-asian-localization.mjs`，各566个词条。运行 `node tools/audit-localization.mjs` 和 `node tools/build-master-catalog.mjs`。实际13个测试脚本通过，app/i18n语法检查通过。审计结构错误0，疑似硬编码287，旧词库未收录调用198，不完整双语词条4。未进行母语审核、真实浏览器、Firebase、Square、打印或线上部署测试；严格验收尚未通过。
