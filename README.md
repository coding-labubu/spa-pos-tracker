# Phase 5B.3.2C
基于 Phase 5B.3.2B。西班牙语及越南语各新增154条，主词库覆盖589/978，各剩389条。保留原翻译及英文回退。运行代码仅更新版本及缓存标识。
按 ZIP 原路径覆盖文件，其他文件保留。无需修改 Firebase、Square 或数据库。
替换清单：index.html、assets/app.mjs、assets/i18n.mjs、assets/locales/es.json、assets/locales/vi.json、tools/test-spanish-vietnamese.mjs、tools/localization-audit.json、tools/master-catalog.json、tools/master-coverage.json、README.md。
测试：node tools/test-spanish-vietnamese.mjs；node tools/audit-localization.mjs；node tools/build-master-catalog.mjs。全部12个现有测试脚本通过。未执行浏览器、线上支付、母语审核。严格审计仍有287处候选及198处旧词库未收录调用。
