# 第三方资料说明

本仓库只提交应用代码、脚本、配置和文档，不提交以下第三方资料本体：

```text
prototype/data/        资料库索引与目录树
prototype/library/     不全书网页与图片资源
tmp/                   抓取缓存与临时文件
documents/             本地参考解压目录
homebrew/              本地参考资料
```

这些目录已在 `.gitignore` 中排除。下面说明如何在本机重新准备它们。

## 1. 5E 不全书 2014

### 来源

- 不全书项目：<https://github.com/DND5eChm>
- 网页版源码：<https://github.com/DND5eChm/5echm_web>
- 本地原本使用的解压目录为 `documents/_chm/`，其中包含 `5E 不全书 v2024.2.15.hhc`、HTML 页面和图片资源；该目录不进入 Git。

### 放置方式

把解压后的 2014 不全书内容放到：

```text
prototype/library/5e-buwu/
```

要求该目录下直接存在：

```text
5E 不全书 v2024.2.15.hhc
写在前面.html
玩家手册/
城主指南/
怪物图鉴/
...
```

也就是把所有 CHM 解压出的页面和资源直接放在 `prototype/library/5e-buwu/` 下，而不是再嵌套一层文件夹。

### 生成索引

在项目根目录执行：

```powershell
node scripts\build-encyclopedia.cjs
```

该脚本会：

- 读取 `prototype/library/5e-buwu/` 中的 HHC 目录和 HTML 页面；
- 生成 `prototype/data/buwu-index.js`（约 4030 条）；
- 生成 `prototype/data/buwu-tree.js`，并自动跳过实际不存在的目录项；
- 同时准备 5etools 的英文/中文数据并生成 `prototype/data/tools-index.js`。

首次执行需要联网下载 5etools 数据到 `tmp/build-cache/`。

## 2. 5E 不全书 2024

### 来源

- 网页版：<https://5echm.kagangtuya.top/>
- GitHub：<https://github.com/DND5eChm/5echm_web>
- 使用项目脚本 `scripts/fetch-5e2024.cjs` 抓取页面、目录和相关资源。

### 生成方式

在项目根目录执行：

```powershell
node scripts\fetch-5e2024.cjs
```

脚本会：

- 抓取 `webhelpcontents.htm` 并解析目录树；
- 下载有效页面及页面引用的 CSS、JS、图片等资源到 `prototype/library/5e-2024/`；
- 生成 `prototype/data/buwu2024-index.js`（约 7222 条）；
- 生成 `prototype/data/buwu2024-tree.js`。

如果只需重建本地已有页面的索引、不重新联网下载，可以执行：

```powershell
node scripts\fetch-5e2024.cjs --rebuild
```

## 3. 5etools（中文 + 英文）

### 来源

- 英文原始数据：<https://github.com/5etools-mirror-3/5etools-src>
  - 数据目录：`data/conditionsdiseases.json`、`data/spells/spells-phb.json`、`data/spells/spells-xphb.json`、`data/items.json`、`data/races.json`、`data/backgrounds.json`、`data/feats.json`、`data/actions.json`、`data/bestiary/bestiary-mm.json`、`bestiary-xmm.json`、`bestiary-xphb.json`。
- 中文数据：<https://github.com/DraculaCradle/plutonium-cn>
  - 使用其 `data/` 下的同名 JSON，并默认作为 5etools 中文内容。

### 生成方式

执行：

```powershell
node scripts\build-encyclopedia.cjs
```

原始 JSON 缓存在 `tmp/build-cache/5etools/` 和 `tmp/build-cache/5etools-cn/`，合并生成：

```text
prototype/data/tools-index.js
```

当前中文数据约 4916 条，英文全集约 5197 条；中文源缺失的条目不会凭空生成翻译。

## 4. 启动与验证

数据准备完成后执行：

```powershell
node prototype\server.cjs
```

打开 <http://127.0.0.1:8765/index.html>。

也可以运行自动冒烟测试确认数据是否完整、资料库是否能按需加载：

```powershell
node scripts\smoke-test.cjs
```

## 5. 版权与使用说明

- 5E 不全书及其网页页面、翻译内容、图片版权归 DND5eChm 项目及相关原作者/译者所有。
- 5etools 原始数据及其镜像归 5etools 项目作者所有；中文翻译来自 plutonium-cn 项目。
- 本仓库不主张对上述第三方资料拥有版权，仅提供代码侧的读取、索引和展示方式。
- 如需公开分发或商用，请遵循各上游仓库/网站的最新许可与使用规则，并自行确认适用性。
