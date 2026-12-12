# 拾章小说工坊

Lianghuan 维护的 AiCode 小说创作插件：从故事构思、章节执行卡到正文、修订与定稿复盘。

## 项目目录

插件源码、AiCode 清单、技能、审读角色、页面、工具和测试均在 [`chapter-workshop/`](chapter-workshop/)。项目说明见 [`chapter-workshop/README.md`](chapter-workshop/README.md)，来源记录见 [`chapter-workshop/SOURCES.md`](chapter-workshop/SOURCES.md)。

## 本地验证

```sh
cd chapter-workshop
npm test
npm run check
npm run build
```

## 创作边界

章节执行卡和故事正史由作者确认。定稿复盘只校验引用是否逐字出现在原文，并保存为候选资料；它不会自动更改故事事实。文字检查用于编辑参考，不鉴定文本作者，也不保证任何 AI 检测结果。

## 许可

项目代码按 MIT License 提供。小说正文与用户资料仍由各自权利人保有。
