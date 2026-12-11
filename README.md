# PlanFox Blog

PlanFox 的个人博客：本地 AI、桌面与移动端工程、产品设计的记录。

- 静态站点，Astro 构建，GitHub Pages 发布
- 中文在 `/`，英文在 `/en/`，语言切换走路由而不是前端替换文本
- 日间 / 夜间双主题，切换时以按钮为圆心做圆形扩散过渡（View Transitions，逐步降级）
- 无外部字体与 CDN 依赖，配色与排版全部由设计令牌驱动

## 本地开发

```powershell
npm install
npm run dev       # http://localhost:4321/blog/
npm run build     # 产物在 dist/
npm run preview   # 预览构建结果
```

需要 Node 20 以上（CI 使用 Node 22）。

## 目录

```text
src/
├─ components/
│  ├─ HomeView.astro           首页：Hero / 精选文章 / 项目入口 / 关于导语
│  ├─ PostsIndex.astro         文章列表：分类筛选 + 搜索
│  ├─ ProjectsView.astro       项目页：定位、技术栈、进度、要点
│  └─ AboutView.astro          关于页：自我介绍、关注领域、邮箱
├─ content/posts/
│  ├─ zh/                      中文文章（Markdown）
│  └─ en/                      英文文章（Markdown，文件名与中文保持一致）
├─ data/site.ts                站点信息、界面文案、项目数据（中英双语）
├─ layouts/Base.astro          页面骨架、悬浮导航、主题切换、粒子背景、页脚
├─ pages/
│  ├─ index.astro              中文首页
│  ├─ posts/index.astro        中文文章列表
│  ├─ posts/[slug].astro       中文文章页
│  ├─ projects/index.astro     中文项目页
│  ├─ about/index.astro        中文关于页
│  └─ en/                      对应英文页面
└─ styles/global.css           设计令牌与全部样式
```

页面之间不重复堆内容：首页只做导入（Hero + 精选 + 项目入口 + 关于导语），文章详情在文章页，项目详解在项目页，个人信息与邮箱在关于页。

`public/images/` 存放头像与文章配图；原素材放在本机的 `BlogAsstes/` 与 `FrameDeck平台算法文章文件/`，不进入仓库。

## 写一篇新文章

1. 在 `src/content/posts/zh/` 下新建 `<slug>.md`，英文对应 `src/content/posts/en/<slug>.md`（同名即互为翻译）。
2. frontmatter 字段：

```yaml
---
title: '标题'
date: '2026.12.11'
category: 'engineering' # engineering | localai | product | projects | notes
tags: ['FDRI', '架构']
featured: true # 是否进入首页精选（最多展示 2 篇）
summary: '列表页与分享卡片用的一句话摘要'
read: 14 # 预计阅读分钟数
---
```

3. 图片放 `public/images/`，正文里用绝对路径引用：`![说明](/blog/images/xxx.png)`。
4. 图片建议加图注（斜体或单独一行），便于阅读时理解。

## 设计规范

| 用途 | 日间 | 夜间 |
| --- | --- | --- |
| 页面背景 | `#FFFFFF` | `#081220` |
| 卡片背景 | `#FFFFFF` | `#111C2E` |
| 品牌色 | `#2563EB` | `#60A5FA` |
| 标题文字 | `#111827` | `#F8FAFC` |
| 正文文字 | `#374151` | `#CBD5E1` |
| 辅助文字 | `#64748B` | `#A7B4C7` |
| 分割线 | `#E5EAF2` | `#26364D` |

- 字体：中文思源黑体，英文 Inter；无网络字体加载，按系统栈回退
- 圆角：卡片 12px，按钮 8px；阴影极轻，主要靠边框与留白分层
- 动画 150–250ms（主题过渡 320ms），只做轻微位移与透明度变化
- 蓝色仅用于链接、按钮、选中态与重点数据；不使用紫色渐变、发光描边、大面积彩色背景

## 部署

推送到 `main` 后由 `.github/workflows/deploy.yml` 构建并发布到 GitHub Pages：

- 仓库 Settings → Pages → Source 选择 **GitHub Actions**
- 站点地址：https://we007oneday-byte.github.io/blog/

## 许可

内容（文章、图片）版权归作者所有；代码部分可参考但请勿直接复制文章内容。
