# 第三方声明

## 紫微斗数开源解读数据集 v4.0（CC BY 4.0）

本项目使用了 紫微斗数开源解读数据集 v4.0（674,976 张命盘 × 13 维）
来源：https://github.com/Renhuai123/ziwei-doushu
作者：王多鱼AI
许可：Creative Commons Attribution 4.0 International（https://creativecommons.org/licenses/by/4.0/legalcode.zh-Hans）

使用方式与改动：从 release `v4.0-13d` 的 1984–1995 年文件中按段去重，记下每段对应的命盘条件，生成 `packages/core/src/ziwei-texts.data.ts`（生成脚本 `scripts/build-ziwei-texts.mts`），运行时按本盘取段，显示在紫微页面的「十三维解读」中。改动：删去数据集中引用的倪海厦《天纪》原话及集数时间码（数据集声明这些原话不在其授权范围内），删去「倪师断法引擎」推导段、子午流注段和随生成年份变化的大限段，删去校勘旁注和原站自述；煞星累计、煞星聚集两类提醒改由本项目按命盘计算生成。数据集按现状提供，解读文本为传统命理的文本演绎，不构成预测或建议。

## ziwei-doushu（代码）

`packages/engine/src/ziwei-extra.ts` 的功能范围、十二神与部分格局判据参考了 https://github.com/Renhuai123/ziwei-doushu 的代码（提交 1eacc04），代码部分按下方 MIT 许可。

MIT License

Copyright (c) 2026 紫微研究

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
