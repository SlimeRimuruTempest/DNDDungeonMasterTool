# DND Dungeon Master Tool

面向 D&D 地下城主（DM）的本地优先跑团工作台原型，重点覆盖战役管理、角色卡、会话、跑团笔记、资料库与战斗辅助。

## 当前功能

- **战役**：创建、编辑、规则版本选择（D&D 5E 2014 / 2024）、归档/恢复、删除、JSON 备份导入导出。
- **角色**：角色卡创建/编辑、队伍列表、JSON 导入导出、DM/PL 权限区分。
- **会话**：会话时间线、会话日志、玩家回顾（Recap）、按会话归档的笔记与遭遇战斗。
- **跑团笔记**：全局笔记、会话笔记、即时（临时）笔记；草稿与正式保存。
- **资料库**
  - 5E 不全书（2014 / 2024）CHM 目录树 + 原始 HTML 页面阅读。
  - 5etools 中英文数据页，默认中文，可切换 English。
  - 我的资料：导入 HTML/TXT/Markdown/JSON 文件，并按文件夹/文件方式管理（IndexedDB）。
- **遭遇与战斗**：从战役会话进入，参战者管理、先攻排序、轮次、HP/AC/状态记录与掷骰。

## 快速运行

环境要求：Node.js（建议 20+）、现代浏览器（Chrome / Edge）。

```powershell
cd D:\ToolApps\DNDDungeonMasterTool
node prototype\server.cjs
```

打开：

- DM 端：<http://127.0.0.1:8765/index.html?role=dm>
- PL 端：<http://127.0.0.1:8765/index.html?role=pl>

## 项目结构

```text
prototype/
  index.html        单页原型入口
  app.js            前端交互与业务逻辑
  app-core.js       数值/存储等可测试核心逻辑
  app-core.test.js  Vitest 测试
  styles.css        样式
  server.cjs        本地静态服务
  data/             资料库索引与目录树
  library/          内置不全书 HTML 与资源
scripts/
  build-encyclopedia.cjs  生成 2014 不全书与 5etools 索引
  fetch-5e2024.cjs        抓取并生成 2024 不全书页面与索引
  smoke-test.cjs          无头浏览器 smoke 测试
src/                TS 规则/导入模块（含单元测试）
PROJECT_PLAN.md     项目规划与实现状态
```

## 测试

```powershell
npm test
node scripts\smoke-test.cjs
```

`smoke-test.cjs` 会优先使用已在 8765 端口运行的本地服务，未运行时自动启动 `prototype/server.cjs`，并用无头 Chrome 检查资料库 2014/2024/5etools 与我的资料视图。

## 资料库数据说明

- 完整的第三方资料准备、更新和版权说明见 [THIRD_PARTY_DATA.md](THIRD_PARTY_DATA.md)。
- 本仓库只包含应用源码、脚本、配置和文档；`prototype/data/`、`prototype/library/` 中的第三方资料体积较大且版权归原作者所有，不纳入 Git，需要在本地运行数据生成脚本或自行放置后使用。
- 5E 不全书 2014：来自 `DND5eChm` 体系的不全书 CHM 解压页面，内置于 `prototype/library/5e-buwu/`。
- 5E 不全书 2024：由 `scripts/fetch-5e2024.cjs` 从 <https://5echm.kagangtuya.top/> 抓取并生成，内置于 `prototype/library/5e-2024/`。
  - 页面内少量源站遗留失效链接或不存在的 WPS 临时图片已在构建/修复时处理。
- 5etools：中文数据来自 `DraculaCradle/plutonium-cn`，英文原始数据来自 `5etools-mirror-3/5etools-src`，通过 `scripts/build-encyclopedia.cjs` 合并为 `prototype/data/tools-index.js`。
- 资料库页面与翻译内容版权归原作者所有，本仓库仅用于本地原型展示与个人学习研究，请勿将内置资料用于商业分发。

重新生成数据前，原始缓存会放在 `tmp/build-cache/`，不纳入版本库。

## 已知限制

- 5etools 中文数据约 4916 条，少于英文全集的 5197 条，部分新扩展内容暂无中文翻译。
- 5E 2024 不全书页面中仍有少量源站遗留失效链接（不影响目录树进入与正文阅读）。
- 角色导入只支持文本 JSON；角色立绘存储在浏览器 IndexedDB 中，不随 JSON 备份导出。
- 当前为本地原型，未接入真实账号、云同步与在线多人协作。
