---
title: 无尽循环音乐
description: 从小丑牌的音乐机制出发，做一个会随鼠标变化的网页配乐。
status: 已开放体验
category: Web Audio
repository: https://github.com/JonasJoe233/endless-loop-music
demo: https://jonasjoe233.github.io/endless-loop-music/demos/balatro.html
order: 4
mark: ∞
---

一段短短的音乐，为什么听起来没有尽头？

我从小丑牌的音乐和一个个人主页开始研究。
随后把探索做成浏览器里的两个实验。

## 在浏览器里听见变化

小丑牌音乐机让多条同步分轨持续播放。
切换场景时，音乐只改变音量，不重置进度。

鼠标调音实验让指针位置影响音高。
循环的速度也跟着变化，像轻轻拨动磁带。

## 用在自己的主页

项目包含一个没有依赖的 Web Audio 模块。
本站的音乐按钮也使用它。

声音由浏览器合成，没有使用游戏原声。
点击播放后，上下移动鼠标就能听见变化。
