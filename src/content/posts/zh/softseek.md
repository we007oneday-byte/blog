---
title: 'SOFTSEEK：一个不套壳的 Android AI 客户端长什么样'
date: '2026.12.11'
category: 'projects'
tags: ['SOFTSEEK', 'Android', 'Compose', '本地优先']
featured: true
summary: '无 WebView、无自建服务端、Key 只在本机。SOFTSEEK 把「原生」和「本地优先」当成硬约束，代价是所有东西都得自己写一遍。'
read: 10
order: 2
---

市面上大部分第三方 AI 客户端是套壳：网页塞进 WebView，加个悬浮球，剩下的交给浏览器。够用，但拿不到系统能力，也谈不上体验一致。

SOFTSEEK（简称 SK）走的是另一条路：**纯 Android 原生，Kotlin + Jetpack Compose，不套壳、不自建服务端、不上传数据**。代价很直接——所有东西都得自己实现一遍。

## 三条硬约束

这三条不是宣传语，是写进 README 的验收线，也是 PR 的拒收条件：

1. **无 WebView**：所有界面 Compose 原生实现，不引入 React Native / Flutter / 网页壳。
2. **无自建服务端**：客户端直连你配置的服务商，不提供代理、中转、共享 Key、"免费额度"。
3. **无数据上传**：API Key、聊天记录、记忆池内容只落本机，明文不写盘。

配套的最小权限原则：只按功能申请权限，麦克风声明为可选硬件——没有麦克风的设备也能装。

## 已经做完的部分

### 本地数据与记忆池

Room 四张表（`memory_pool_blocks`、`memory_heap_nodes`、`message_attachments`、`memory_pool_config`），外键级联、枚举转换、schema 导出。记忆池支持新建、重命名、置顶、软删、恢复；清理引擎默认关闭，手动执行时先给预览再确认，阈值、保护期、置顶排除都可配；删除进回收站，每天由 Worker 永久清理超过 7 天的数据。

上下文的拼装也在这里：系统提示、倒序截断、剥离 reasoning 内容、图片按 384 tokens 估算，最后用真实 usage 反向校准估算偏差。

### API Key 与安全

Key 走 Android Keystore 的 AES/GCM 加密，支持多 Key、备注、切换、删除，任何位置都不落明文。Base URL 强制 HTTPS，代理与超时可配，改动下一次请求生效。

### 多模态与参数

PhotoPicker 多选、EXIF 旋转、长边压到 1568、JPEG 85、最多 8 张、缓存上限 100MB。模型列表从 `/models` 拉取并缓存，也允许手填任意模型 ID；模型、思考档位、最大输出都能在会话内切换，参数预设可保存、应用、导出为 JSON。

### 离线语音通话

这是工程量最大的一块，链路是：录音 → Vosk 中文流式识别 → 流式回复 → 系统 TTS 分句播报 → 回到监听。

细节都踩过：模型断点续传 + SHA-256 + zip slip 防护 + 原子替换；16kHz/16bit/mono 录音，优先 `VOICE_COMMUNICATION`，可用时启用回声消除；`MODE_IN_COMMUNICATION` 加音频焦点；Android 12+ 用 `setCommunicationDevice` 切听筒/免提，旧版本回退；前台服务 + 常驻通知 + 2 小时 WakeLock；接近传感器贴近调暗屏幕。

TTS 那条最容易出错：每个片段带 `utteranceId`，只处理当前会话的回调，句末标点分句、超长句 80 字硬切——否则上一轮的播报回调会把这一轮的话打断。

## 现在的状态

**Alpha，功能、数据结构与界面都还在变动。** 按主任务书估算整体约完成 66%～68%，但这个数字只代表工作量，不代表可用程度。语音通话的真机验收（回声、延迟、打断、长时耗电）还没结束；导入导出、全版本适配、发布流程都未开始。

`main` 只留可回溯的稳定基线，多协议改造（OpenAI 兼容 / Anthropic Messages）和十套视觉主题在 `AlphaT` 分支开发，尚未合入。

## 技术栈

Kotlin 2.0 + Jetpack Compose（Material3）+ Hilt + Room + DataStore + Retrofit/OkHttp + kotlinx.serialization + Vosk + WorkManager；`minSdk 30`、`targetSdk 36`、JDK 21。质量门槛是 `ktlintCheck`、`lintDebug`、`testDebugUnitTest` 全过——当前 60 项单测、Lint 0 issue。

## 为什么值得做

因为"本地优先"不是一个漂亮的口号，而是一串具体的取舍：Key 加密要多写一层 Keystore 封装，离线语音要多写一套模型管理和状态机，不套壳意味着每个交互都要自己实现。

但换来的是：断网能用、数据在自己手里、体验跟系统一致。这三件事，套壳版本给不了。
