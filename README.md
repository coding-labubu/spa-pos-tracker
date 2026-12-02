# Global Localization Engine — Phase 5B.3.3E
Build: 20261202-global-05b33e

基于 Phase 5B.3.3D，新增日语、韩语、泰语各45条，共135条。保留已有翻译及英文回退。仅更新语言包、版本缓存标识及测试报告。

部署：解压并按原路径覆盖 GitHub 仓库对应文件，保留其余文件。无需修改 Firebase Rules、Square Worker 或数据库。

替换清单：index.html、assets/app.mjs、assets/i18n.mjs、assets/locales/ja.json、assets/locales/ko.json、assets/locales/th.json、tools/test-asian-localization.mjs、tools/localization-audit.json、tools/master-coverage.json、README.md。

测试：13个 tools/test-*.mjs 全部通过；app.mjs 和 i18n.mjs 语法检查通过。主词库978条，ja/ko/th 各486条。审计结构错误0，疑似硬编码287，旧词库未收录调用198，不完整双语词条4。

本地验收：node tools/test-asian-localization.mjs；node tools/audit-localization.mjs；node tools/build-master-catalog.mjs。

限制：未进行母语审核、浏览器端到端测试、Firebase、Square、打印或线上部署验证。严格国际化验收尚未通过。
