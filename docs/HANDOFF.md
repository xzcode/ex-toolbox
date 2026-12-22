# EX Toolbox · v0.9.6 工作台精简

根据用户截图删除底部常用工具推荐区及专用样式。保留数据留存提示、批量入口及原有导航。新增 Tab 按钮采用两层统一样式，标签条在内容较少时收缩到实际宽度，在溢出时仍可滚动且加号保持可见。最后一张新增 Tab 截图未能获取，按钮改造按现有两层标签布局执行。v0.9.5 已公开，版本升至 v0.9.6；不改变既有存档、品牌资源及 Intel 构建验收逻辑。

## v0.9.5 Intel DMG 首轮构建后的文件名修正

Actions 49337553854：Intel 原生 Rust 测试、编译及 Tauri DMG 打包成功；Tauri 实际输出 EX Toolbox_0.9.5_x64.dmg，而旧验收脚本误用 Rust target 的 x86_64 后缀查找文件，导致 ENOENT，未进入最终 Intel DMG 的签名、Mach-O 和图标渲染检查。现在使用实际 Tauri 名称定位 DMG，在附件收集阶段规范化为 EX Toolbox_0.9.5_x86_64.dmg；报告同时记录 nativeDmg、规范发布文件名和相同字节的 SHA-256。新增实际收集脚本的合成文件回归测试。ARM64、Windows、Linux 首轮均已成功；Intel 最终验收仍需新 CI，不以合成测试代替实机。

# EX Toolbox · v0.9.5 Intel Mac 安装包

v0.9.5 尚为草稿，保留版本号并补齐原生 Intel 构建。CI 增加 macos-26-intel / x86_64-apple-darwin，Apple Silicon 保留原 runner；原生 Rust 测试明确目标架构，最终 DMG 验证增加 Mach-O 架构核对，两个 Mac 目标分别上传带架构后缀的图标 PNG、验证报告、SHA-256 与可选 updater 附件。旧版 macOS 最低系统配置与原有图标、功能、存档保持不变。新 Intel 安装包实际构建与旧系统实机兼容性以验收结果为准。

# EX Toolbox · v0.9.5 跨工具标签导航

保留 WorkspaceBar 的每工具多工作台标签。OpenToolsBar 直接从 Workspace.tabs / activeIds 派生打开的工具、顺序与运行状态，不新增存档字段。关闭工具组将该工具全部会话快照移入现有关闭历史，活动工具选择相邻组，至少保留一组；已有工具可直接切换。初次直接打开非 JSON 工具不再生成无关 JSON 标签。顶部 42px 紧凑工具栏和单行标题取代重复面包屑、大标题区；现有系统窗口边框不变（标题栏截图未成功收到）。新文案加入所有 12 种语言，旧历史和密钥保存机制保持不变。

# EX Toolbox · v0.9.4 菜单栏系统模板

用户要求 macOS 菜单栏图标与同栏其他单色图标风格一致。之前 v0.9.2 取消旧代码符号模板后，彩色应用图标直接进入了状态栏。现在使用独立 SVG 派生 36x36 透明黑色立方体遮罩，tray-icon 0.25.1 在 macOS 将其按 18pt 显示，开启模板渲染让系统适配浅/深色外观。Windows/Linux 仍使用固定品牌 PNG。v0.9.3 Dock Assets.car、旧 ICNS、应用标识及所有锁定品牌资源不变。新增像素和平台选择回归测试，不把源代码校验冒充实际菜单栏截图。

## v0.9.3 第二轮构建后的原生渲染器修正

Actions 49206684372 的最终 DMG 已成功只读挂载并复制、弹出，macOS 26.7.3 实际签名包验证通过：Info.plist 产品版本与标识、原 ICNS 哈希、新 AppIcon Assets.car 哈希及签名均通过。唯一失败发生在 Swift 编译阶段：NSBitmapImageRep 初始化缺少 isPlanar，导致后续插值枚举类型推断报错。补上 isPlanar: false，显式指定 NSImageInterpolation.high，提前执行原生 Swift 类型检查；保留 0.88 覆盖率门槛，并在失败时尽量保留两个尺寸的诊断 PNG。尚未实际完成系统渲染，不能认定 Dock 外框已消失。

## v0.9.3 首轮构建后的验收修正

Actions 49200412648：Windows、Linux 及 macOS DMG 生成通过；原生图标 actool 编译成功。macOS 验收失败是因为 Tauri 完成 DMG 后清理临时 .app，PlistBuddy 未找到 Info.plist，并非已检测出双层图标。改为只读挂载本次版本及架构对应的最终 DMG，用 ditto 复制签名应用、卸载磁盘后检查实际包内 Info.plist、原 ICNS 哈希、Assets.car 哈希、签名和 64/512px 系统图标。保留原严格渲染门槛。真实 macOS 渲染仍待新版 CI。

# EX Toolbox · v0.9.3 macOS Dock icon adaptation

The reported grey outer tile is separate from the v0.9.2 tray fix. Build a macOS-only native Icon Composer asset catalog with a full-bleed layer derived from pinned V2.4 brand art and a single system mask. Preserve all existing image files, fallback ICNS and application identity. Native build verification checks the packaged Assets.car, Info.plist and system-resolved renders, with a colored-span gate for a second neutral tile. Real user-device Dock/Finder appearance remains pending until installation.

# EX Toolbox · v0.9.2 托盘图标修复

基于 EX Brand V2.4 更新提交 9975d0f。旧版仅 macOS 托盘引用独立的 tray.png 且启用模板模式，导致菜单栏仍显示旧代码符号。现在所有平台统一引用固定品牌的 32x32.png，关闭模板模式，删除旧 tray.png；保留安装包图标及应用标识。增加源码路径、模板模式、旧资源移除与品牌哈希回归测试。真实 macOS 菜单栏效果待安装版验收。

# EX Toolbox · v0.9.1 品牌迁移

当前仓库：\`xzcode/ex-toolbox\`，默认分支 \`master\`。产品名称统一为 EX Toolbox（此前为 Toolbox EX / My Tools），更新 UI、12 种语言相关文案、README、安装包产品名、发布草稿标题、导出名称与 npm 项目标识。保持 \`io.xzcode.mytools\`、Rust 包名、IPC、存档及 AES 格式、现有 Logo 图像、签名/更新变量不变。新安装默认密钥目录为 EX Toolbox/Keys；此前已有 My Tools/Keys 或 Toolbox EX/Keys 时沿用原路径，显式目录优先，不自动移动文件。补齐 M10 原生语言同步接口权限。以下历史版本的产品名、草稿及附件名称按当时实际情况保留。

构建和真实升级安装验收以实际结果为准。

# Toolbox EX · M10 第一批国际化交接（0.9.0）

M9 的 master 提交 e26afb5 三平台构建成功（Actions 46822878201）。M10 新增全局语言设置，默认跟随 WebView 系统首选语言，支持手动切换并保存，旧偏好缺少 language 字段时保留其他设置。12 种语言选项：简体中文、英语、繁体中文、日语、韩语、德语、法语、西班牙语、葡萄牙语、俄语、印尼语、马来语。英语覆盖主要工作台、工具目录、选项、密码学面板、SVGA、历史和设置；其余十种语言当前覆盖全部 33 项工具名称、分类、主要公共控件、语言设置与托盘，未翻译项回退英文（再回退原始中文）。核心运算错误、原生错误/系统菜单、全部进阶字段及非英语完整翻译尚未完成，不声明完整多语言。存档原始数据、参数值、工具 ID、用户自定义名称及结果不会因语言切换被翻译或改写；旧自动命名的标签仅显示翻译。原生托盘 33 项工具名称与前端目录一致，系统语言由 WebView 同步，原生启动前通过环境语言或英文回退。安装版实际托盘和原生菜单仍须对应平台验收。

本轮已通过 127 项单元测试（含 4 项语言合同测试）、TypeScript、生产构建、3 项新增 Chromium 专项测试（系统语言、实时切换和持久化、快捷窗口、旧设置迁移）。完整浏览器回归及三平台原生 CI 以实际运行结果为准。

# Toolbox EX · M9 交接

版本 0.8.0：新增 bank-card 与 identity-card；注册共享 catalogue、Worker、图标及 Rust 存档 schema；同步版本、README、使用说明。默认结果脱敏，原始输入仍完整保存。离线区划快照固定于 2023-06-30，未知/历史地址码显示不确定；BIN/IIN 仅前缀，无真实发卡银行查询。香港、台湾支持校验码，马来西亚仅结构和日期。旧大陆 15 位需显式开启；台湾旧式统一证号不支持。结果语言跟随系统（中文或英文），全局界面国际化尚未完成。本地前端质量检查和两项新增 Chromium 验收已通过；三平台原生 CI 与真实设备安装尚未确认，见对应提交及 Actions。

# Toolbox EX · M1–M5 与后续增量交接

日期：2026-11-30（Asia/Kuala_Lumpur）。**当前开发版本：0.7.3（SVGA 预览兼容修复）**；首版为 0.1.0。仓库：`xzcode/toolbox-ex`，默认分支 `master`。




## v0.7.3 · SVGA 预览兼容修复

- 用户反馈安装版出现“SVGA 解析超时或格式损坏”。原 svga.lite 1.6.1 解析器依赖 Worker 内动态代码执行，旧版 ZIP 解析还假设图片名等于图层键；错误未正常传回，固定 12 秒超时掩盖真实原因。
- 替换为静态 ZIP/JSON、movie.binary 与 Zlib/Protobuf 解析，独立同源 Worker（不可用时回退）及 Canvas 2D 播放。保留安全策略与解压/尺寸防护；支持资源别名、旧版 ver 字段、遮罩、矢量、KEEP、图片解码错误和取消/重试，含音频文件跳过音频。删除未使用的 svga.lite 依赖。
- 东京服务器本地验证：109 项常规核心测试、生产构建、34 项浏览器验收通过（含 5 项严格 CSP SVGA 专项和 8 项上游公开示例播放测试）。8 个上游示例均通过静态解析与多帧像素非空检查；上游样本只用于临时学习验证，不随仓库分发。
- 用户实际文件尚未提供，无法确认该单个文件的格式或验证其画面。没有进行目标设备 WebView 实机安装验收，三平台新版安装包以 Actions 结果为准。

## v0.7.2 · Toolbox EX 更名

- 仓库更名为 xzcode/toolbox-ex，英文 README 默认展示，简体中文 README.zh-CN.md 可切换。窗口、托盘、设置页、示例、安装包产品名称与发布草稿标题统一为 Toolbox EX。
- 保留原应用标识 io.xzcode.mytools、内部 Rust 包/IPC 及存档格式、浏览器存储键和 AES 密文标识；显式配置的密钥目录不变，旧默认密钥目录存在时继续使用。新默认目录为 Toolbox EX/Keys。旧安装包名称保留真实历史证据。
- v0.7.1 Actions #46003021261 三平台原生测试与安装包全部成功。仓库更名时东京服务器连接超时，v0.7.2 源码直接通过 GitHub 提交。
- 2026-11-28 复核：[Desktop builds #46007945243](https://github.com/xzcode/ex-toolbox/actions/runs/46007945243) 结论 success；源码提交 99fe50ac10c846889e5468f4e92faebd0ec82250。105 项前端核心测试、20 项 Rust 密码学/Java 互通测试、23 项浏览器验收通过；macOS、Windows、Linux 分别通过 14 项原生测试，包括本地完整存档及偏好设置往返。三端安装包、校验文件及截图已上传到草稿 Release 460640687（build-v0.7.2-46007945243-1）。
- 草稿标题 Toolbox EX 0.7.2 · ready to install，入口：[Releases](https://github.com/xzcode/ex-toolbox/releases)。实际附件：

| 平台 | 安装包 | 字节数 |
| --- | --- | ---: |
| macOS ARM64 | Toolbox.EX_0.7.2_aarch64.dmg | 6,503,578 |
| Windows x64 | Toolbox.EX_0.7.2_x64-setup.exe | 5,581,047 |
| Linux x64 | Toolbox.EX_0.7.2_amd64.deb | 7,215,448 |

- 构建验收完成，草稿尚未公开发布。未在真实用户设备上验证从 My Tools 覆盖安装；保留旧应用标识及存档兼容机制不等同于已经完成升级实机验收。

## v0.7.1 · 完整保存、右侧历史栏、多主题

- 依据用户要求取消工作台保存范围和逐项开关，默认完整保存所有工具的参数、输入输出、文件、模板和历史；复制标签、恢复历史、应用自定义 AES 模板保留完整配置，历史不自动淘汰。旧字段已经被裁剪的记录无法重建。
- 新桌面存档使用独立本地随机密钥和 AES-GCM 加密；旧系统凭据存档原样读取与继续保存，不降低原保护。浏览器预览继续使用 IndexedDB。用户无需输入保存密钥，不可读旧存档不会自动覆盖。
- 右侧独立历史栏，宽窗口默认显示，窄窗口按需打开侧边栏，支持筛选、独立滚动、恢复和手动删除。恢复不会关闭历史栏。
- 新增纯黑、灰色、柔和白色主题；Rust 与前端偏好设置均支持并保留原有主题。
- v0.7.0 修复 Windows Perl 后 GitHub Actions #45984130735 三个平台已成功。v0.7.1 构建结果须单独确认。

## v0.7.0 · M8.10 Java 互通与原生构建

- 独立 Java 21 JCA 互通测试真实通过：RSA SHA1/SHA256/SHA512 双向签验、JKS/PKCS12 双向读写及条目口令、可信证书、证书公私钥匹配、AES/ECB/PKCS5Padding 独立对照。JKS 仍支持 ASCII 别名/口令。
- Java 测试代码在 src-tauri/crypto-core/tests/java_interop.rs 和 tests/java/MyToolsInterop.java，CI 通过 setup-java 安装 Java 21，设置 MY_TOOLS_REQUIRE_JAVA_INTEROP=1 禁止跳过。测试仅使用临时密钥。
- 增加真实 Java 21 生成的前端 AES 固定密文向量。
- 远端 master 仍为 19a91f6；直接 git push --dry-run 失败，原因是当前 SSH 主机未配置 GitHub HTTPS 认证。不得将未推送的本地开发提交视为已发布。
- Linux 原生依赖在隔离 Debian 12 容器安装成功；原生检查与实际安装包以最终日志为准。尚无 Windows/macOS 新版构建证据。

## v0.7.0 · 通用密码学工具（M8 第二批）

- 工具总数 31，补齐 JWK、OpenSSH（RSA/Ed25519）、PKCS12/JKS、SM2 C1C3C2/C1C2C3、DES、SM4-GCM、XChaCha20-Poly1305、BLAKE3/CRC32、Argon2id、本地证书链与 SAN、密钥组重命名/删除。原有 29 个工具与多标签、历史、用户资源管理原则保留。
- 原生扩展位于 src-tauri/crypto-core/src/extra.rs；原生目录管理仅处理 My Tools 创建、清单完整且不含额外文件的密钥组，重名拒绝覆盖，删除要求确认组名及预期目录；默认路径变化拒绝旧操作。
- 新增容器密码字段纳入会话密钥保存策略，默认不落盘；原生密码学核心单独纳入 CI。浏览器仅展示界面。
- 验证：独立 Rust 核心 19 项测试通过；npm check 中 103 项核心测试通过。包括 SSH 独立互通、PKCS12/JKS 往返、SM2 三格式、Argon2id 和证书验证。JKS 非 ASCII 别名/口令、独立 Java keytool 互通和三平台完整原生集成仍待确认。证书链不自动联网检查吊销。
- 远端仍以实际 GitHub 状态为准；工作目录 /app/agent/my-tools-m6-20261127/m7，包含尚未推送的 v0.6.2 和 M8 开发提交。

## v0.7.0 · 通用密码学工具（M8 第一批）

- 新增 9 个原生工具：密钥生成、匹配、格式转换、公钥提取（转换工具操作）、数字签名/验签、非对称加解密、对称加解密（高级）、哈希与 HMAC（高级）、密钥派生、证书工具。总工具数 29；旧工具和 v0.6.2 的资源管理原则保留。
- 核心独立 crate：src-tauri/crypto-core。OpenSSL 通过 vendored 构建；原生接口 src-tauri/src/crypto_tools.rs。通用 UI 为 CryptoWorkbench.vue，接入原有工作台和保存投影。浏览器预览不模拟真实原生运算。
- 密钥命名目录保存、独立持久化默认目录、同名不覆盖、当前目录的密钥文件枚举和导入。未实现密钥组重命名/删除；用户仍可在系统文件管理器操作。
- RSA-SHA1、RSA-SHA256 由独立 Node crypto 后端验签，SM2-SM3 使用明确的用户 ID 与外部 OpenSSL 验签；系统 OpenSSL 拒绝 SHA1 的策略未修改。
- 待扩展：JWK、OpenSSH、PKCS12/JKS、SM2 C1C3C2/C1C2C3、DES/SM4-GCM/XChaCha20、BLAKE3/CRC32、Argon2id、证书链与 SAN 等。自签名证书不是 CA 信任链验证。
- 东京服务器工作目录 /app/agent/my-tools-m6-20261127/m7；前置 v0.6.2 本地提交 b292208 未推送。三平台 Tauri 原生集成/安装包尚未验收；不要把浏览器验收或独立 Rust 核心测试写成桌面安装验收。

## v0.6.2 · 用户自行管理资源

- 取消统一工作台 Tab、历史、模板数量以及会话字节数配额，不再自动淘汰历史；前端、浏览器存储、Rust 存档验证同步修改。保留配置/完整加密模式、旧版迁移、用户主动清理、原子写入。
- 取消普通文本输入/输出、剪贴板、文件导入导出、批处理、ECB 明文、AES 前缀、手机号批量及正则/文本对比的产品尺寸配额。所有普通 Worker 任务由用户主动停止，不设置固定运行时限；二进制任务也可主动停止。
- 仍保留针对异常压缩及结构展开、画布和文件格式的专用安全/正确性检查，浏览器非 ZIP64 导出有格式上限。当前仍整份快照写入，超大存档受实际内存、磁盘、运行时和 IPC 容量影响。
- v0.6.1 CI #45957290217 已修复 npm 下载问题，但一项前端验收失败，未生成安装包。本次改为在 CI 已生成的生产构建上验收，避免开发服务器依赖优化导致页面重新载入。

## v0.6.1 · 每工具 100 个标签

- 每个工具独立支持 100 个 Tab，取消原来 96 个全局共享配额；20 项工具理论合计 2000 个。持久化的 32 MiB 内容容量和最近 200 条历史仍保留。
- 同步调整前端创建/恢复和存档校验、Rust 配置存档校验；深层保存监听合并同一轮编辑，快速切换下拉及活动 Tab 滚动可见。
- v0.6.0 GitHub Actions #45956562270 的 npm ci 因锁文件使用腾讯云内网 npm 地址失败；将锁定下载地址改为公网官方 npm registry，保留 integrity 校验。
- 安装包与实际验证结果以本次 GitHub Actions 为准。

## v0.6.0 · 全工具工作台、历史、号码与 SVGA

- 20 项工具共享工作台，独立 Tab ID、每工具活动标签、Worker/二进制/批次任务归属；历史支持恢复、逐条删除及按时间清理。
- 存储 v2 兼容迁移 v1；默认仅非敏感配置，显式完整会话保存使用已有系统凭据保护的 AES-GCM 存档，浏览器预览不等同于 OS 凭据库。32 MiB 存档限制。
- 新增离线国际号码规则校验与国旗区号列表；SVGA 1.x/2.x 本地动画预览、逐帧和播放控制。无音频支持。
- v0.5.0 CI #45927451006 未完成三平台构建：浏览器验收中密文前缀设置标签重名。v0.6.0 已区分字段名称并继续回归。
- 本次实际测试结果与安装包可在对应提交和 GitHub Actions 查看；不将未完成的安装包标为通过。

## v0.5.0 · AES 多标签、密文前缀及会话恢复

本轮新增 AES 多标签、模板、可选完整加密会话保存和精确的字面量密文前缀。保留 v0.4.0 算法兼容性，前缀留空时行为不变。核心状态与保存策略见 src/core/aes-workspace.ts；Worker 分配、标签管理及保存队列见 src/composables/useAesWorkspace.ts（v0.6.0 起统一为 useWorkspace.ts）；原生存档和系统凭据见 src-tauri/src/aes_workspace.rs。浏览器预览的 IndexedDB 存储不是桌面凭据库，不用于真实敏感数据。默认仅保存非敏感配置，完整模式必须用户明确确认，系统凭据不可用时禁止明文降级。存档上限 4 MiB、打开上限 16、关闭历史 10、自定义模板 30。正常退出刷新；强制终止或断电可能丢失尚未落盘的最后修改。真实设备的系统凭据交互与签名安装仍需人工验收。

## v0.4.0 · Java AES/ECB/PKCS5Padding 旧系统兼容

- 原有 **18 项工具**以及 AES 简单模式、GCM/CBC 高级模式保留不变。高级模式增加 **ECB（旧系统兼容）**，不用于新开发的加密协议。
- 与 Java javax.crypto.spec.SecretKeySpec(raw, "AES") + Cipher.getInstance("AES/ECB/PKCS5Padding") 对接：精确使用 raw 密钥字节；AES-128/192/256 需要 16/24/32 字节；例如无连字符的 32 个 ASCII 字符 UUID 经 UTF-8 转换后为 AES-256 Key。若 Java 先解码十六进制则 Key 编码应选 Hex，不能按原字符串长度猜测 Key 长度。
- ECB **不需要 IV**。该模式不展示、不解析、不校验 IV/IV 编码，也不显示随机 IV 按钮；新增「Java ECB/PKCS5」一键预设：高级模式、ECB、AES-256、Key UTF-8、Padding PKCS7、明文 UTF-8、密文 Base64。支持 PKCS7（AES 上与 Java 的 PKCS5Padding 兼容）和 NoPadding。
- 使用系统 Web Crypto AES-CBC 分组操作进行 ECB 兼容变换，没有自己实现 AES 轮算法，也没有增加第三方加密依赖。ECB 加密端有 256 KiB 明文限制，避免逐块异步调用导致长期占用；解密仍受原有单次文本/Worker 大小和超时限制。
- **安全警告：** ECB 不具有密文完整性认证，会暴露重复明文块；填充正确不代表解密结果可信。此模式只用于已有 Java 旧系统兼容；新系统继续推荐 GCM。

### v0.4.0 验证与附件

- 功能与验收源提交：[d719b398](https://github.com/xzcode/ex-toolbox/commit/d719b398a24c267117b9c3ccb034eeffadf4bb18)，随后文档提交不改变已构建源码。
- [GitHub Actions #45136363419](https://github.com/xzcode/ex-toolbox/actions/runs/45136363419) 结论 **success**，83 项 Vitest 核心/Worker 测试与 14 项真实 Chromium 页面操作测试全部通过，且 TypeScript/前端构建、三平台原生测试和安装包构建上传成功。ECB 的独立测试对照 Node.js AES-128/192/256 ECB Base64 输出及 NIST AES-128 ECB NoPadding 向量，并验证旧模式解密兼容。
- 私有草稿：[Releases](https://github.com/xzcode/ex-toolbox/releases) → **My Tools 0.4.0 · ready to install**；构建标签 build-v0.4.0-45136363419-1。使用稳定的列表入口，避免 GitHub 草稿临时地址更新导致失效。

| 目标平台 | 已生成附件 | 大小（字节） | SHA-256 |
| --- | --- | ---: | --- |
| Mac Apple Silicon | My.Tools_0.4.0_aarch64.dmg | 2,741,566 | 2ac7ba31e2f73e360635a7252a01e58d0655fb1500a00a63c0aa8b7b526e4bc4 |
| Windows x64 | My.Tools_0.4.0_x64-setup.exe | 2,183,994 | 519d0e3c914628aa423a8f753c1c90248ceecc5ae2a321b4afb960b8adae22fc |
| Linux x64（Ubuntu 24.04） | My.Tools_0.4.0_amd64.deb | 3,229,982 | e5e41a014fc36103f96bc2005d01b75e93c332385bb33fed3dbfd2611b24ed6f |

同一私有草稿包含三个 SHA256SUMS 校验文件与 UI 验收截图。macOS 默认 ad-hoc 签名，无 Apple 公证；Windows 无商业签名；未在用户真实电脑上做手工安装测试。

---

## v0.3.0 · AES 简单/高级双模式

原有 18 项工具和 v0.2.0 的 AES-256-GCM + PBKDF2 JSON 密文格式保留不变；AES 工具新增“高级模式 · 原始 Key / IV”。

- 算法与 Key：原始 AES-128/192/256 字节密钥；GCM 或 CBC；Key 精确为 16/24/32 字节，支持 UTF-8、Hex、Base64 输入，不做补齐、截断或 PBKDF2。
- IV：GCM 恰好 12 字节、CBC 恰好 16 字节，支持 UTF-8、Hex、Base64；UI 可一键用安全随机数生成新的 Hex IV，但需要用户保存和与密文配对。每次 GCM 加密使用同一 Key 时绝不可重复 IV。
- 编码：明文 UTF-8/Hex/Base64，密文 Base64/Hex；GCM Tag 支持 96/104/112/120/128 bit，合并在密文末尾或单独 JSON ciphertext/tag 字段；可选 AAD。
- CBC Padding：PKCS7（字节层对应 Java AES/CBC/PKCS5Padding）与 NoPadding（需 16 字节整数倍）。Web Crypto 强制 CBC PKCS7，因此 NoPadding 路径使用原生 AES-CBC 对齐前缀加密 / 合成尾部填充块来进行兼容，且与 NIST 测试向量和 Node.js 字节对照验证。
- 风险边界：CBC 不提供完整性认证，不支持 ECB；高级 GCM 需要用户确保 IV 不复用。Key、IV、口令、正文不会持久化；复制到系统剪贴板或导出文件后由用户自行管理。旧版简单模式仍以密码派生 Key 的版本化 JSON 作为密文输入/输出。

### 验证与安装包

- 安装包源提交：[4c1e409f](https://github.com/xzcode/ex-toolbox/commit/4c1e409f00d19bae2b5d2d5e6499b1d2fc58905f)。本交接文档提交在其后，未修改构建应用代码。
- [Desktop builds #44716371232](https://github.com/xzcode/ex-toolbox/actions/runs/44716371232)：最终结论 **success**，75 项 Vitest 单元/Worker 测试、13 项真实 Chromium UI 验收及 TypeScript / Vite 生产构建全部通过；Mac/Windows/Linux 的原生测试、优化构建和安装包上传均成功。
- 私有草稿下载：[仓库 Releases](https://github.com/xzcode/ex-toolbox/releases) → **My Tools 0.3.0 · ready to install**，构建标签为 build-v0.3.0-44716371232-1。GitHub 草稿临时 URL 可能变更，使用稳定 Releases 入口。
  
| 平台 | 实际上传附件 | 大小（字节） | SHA-256 |
| --- | --- | ---: | --- |
| Mac Apple Silicon | My.Tools_0.3.0_aarch64.dmg | 2,739,309 | c0c551bf893550c177fdbbc00a14186bf3b32fe275e2de650e7405f8cb4cf330 |
| Windows x64 | My.Tools_0.3.0_x64-setup.exe | 2,181,573 | 9b9c615cba1eee4321066588dac9d43d03009a76353de20ed594c6ce3507d6d0 |
| Linux x64（Ubuntu 24.04 构建） | My.Tools_0.3.0_amd64.deb | 3,229,476 | e0d9af634c05a42e4ae7e692641d3d6bd044d16e6256e0345ccd9c2db07799fd |

同一私有草稿存有 3 份 SHA256SUMS 校验文件和浏览器界面截图。macOS 默认 ad-hoc 签名未经过 Apple Developer 公证，Windows 未配置商业签名；未在用户真实设备上手动安装验收，因此原生系统交互只声明 CI 原生单元测试和打包已通过。

---

## v0.2.0 · AES 与强密码生成器

新增 2 项工具，总数增至 **18 项**，不改变原有 16 项工具的行为：

- AES 加解密：本地 Web Crypto AES-256-GCM（128 bit 认证标签），PBKDF2-HMAC-SHA256 600,000 次口令派生；每次随机 16 B 盐和 12 B IV；密文以带版本/算法/KDF/参数的 JSON 封装；解密错误口令、版本不符或认证失败不会输出未经验证的明文。口令至少 8 字符，建议使用密码生成器生成长口令。
- 强密码生成器：Web Crypto 安全随机源、拒绝采样和 Fisher–Yates 洗牌；支持 12–128 字符、1–50 条，选择大写、小写、数字、符号及易混淆字符过滤；每条包含至少一个所选类型的字符。
- AES 密码输入框隐藏，示例操作不会自动提供默认密钥，当前工具“清空”会擦除该输入框内容；处理正文、密钥、生成密码都不持久化，只在会话内存中。密文复制到系统剪贴板后由系统自行管理。
- AES JSON 格式只和明确实现了同格式的程序互通，不直接兼容 CryptoJS/OpenSSL 传统盐格式、AES-CBC 或 ECB。**口令丢失后无法从密文恢复明文**。本功能不是文件级全盘加密或密码管理器。

### 测试与安装包

- 功能源码与构建对应提交：[9ddb2e41](https://github.com/xzcode/ex-toolbox/commit/9ddb2e41a134d28bed695bbd60ebdafa963016e5)。
- [Desktop builds #44702779040](https://github.com/xzcode/ex-toolbox/actions/runs/44702779040)：最终结论 **success**；64 项 Vitest 核心/后台任务测试、12 项真实 Chromium 浏览器操作验收、前端类型检查/生产构建，以及 macOS/Windows/Linux 各自 Rust 原生测试与打包上传成功。
- 私有草稿下载：[Releases](https://github.com/xzcode/ex-toolbox/releases)，选择 **My Tools 0.2.0 · ready to install**，对应构建标签为 build-v0.2.0-44702779040-1（草稿临时 URL 可能变化，不作为固定文档链接）。

| 平台 | 已生成附件 | 大小（字节） | SHA-256 |
| --- | --- | ---: | --- |
| macOS Apple Silicon | My.Tools_0.2.0_aarch64.dmg | 2,734,680 | 79e0393afcc2f88cfb117f248042b8b77b4c54ce6b36d9b089dc178d3abd3083 |
| Windows x64 | My.Tools_0.2.0_x64-setup.exe | 2,179,676 | 81f13cea0fd69e660c7d8212ec2ac04d3eba4711f740a36b0aefa4081839ae03 |
| Linux x64（Ubuntu 24.04 runner） | My.Tools_0.2.0_amd64.deb | 3,227,048 | bd4992ee6a338a21bc733915749f20776e0edf71ede2dc02f6fa7577b3c361aa |

草稿中也包含三个 SHA256SUMS 校验文件与界面验收截图。未进行 Apple Developer 公证、Windows 商业签名或用户本机的手动安装验收；可选在线更新仍为默认关闭。后续需要跨工具/语言兼容原始 AES 密钥格式时，应新增明确标识的原始密钥模式，不要以当前带口令 JSON 格式冒充通用 AES-CBC 格式。

---

## 目标与实现

从空仓库实现个人日常桌面工具箱，技术栈 Tauri 2 + Vue 3 + TypeScript + Rust。默认离线，无登录、无后端服务。

| 阶段 | 实现范围 |
| --- | --- |
| M1 | Tauri 工程、工作台、JSON、字符串拼接、Base64、原生剪贴板、文本/二进制文件操作 |
| M2 | 文本、URL、时间戳、UUID/随机文本、SHA/HMAC、JWT、SQL 格式化/IN、正则，共 16 个工具 |
| M3 | 独立快捷窗口、可配置全局快捷键、系统托盘/菜单栏、收藏/最近使用、窗口状态与主题 |
| M4 | JSON 结构 Diff、文本 Diff、JSON/YAML/CSV、批量文件处理、本地 cURL 解析、可中止 Worker |
| M5 | 三平台 CI、安装包收集与 SHA-256、版本一致性检查、可选签名更新接入、发布与使用文档 |

## 已完成验证

- 57 个核心行为/后台任务测试通过，包括长整数、中文/二进制 Base64、SHA/HMAC 向量、SQL 引号、CSV、JSON Diff、输出放大、Worker 超时与取消。
- TypeScript 检查、Vite 生产构建通过。
- macOS、Windows、Linux 各自执行的 9 项 Rust 原生文件/设置测试，以及生产安装包构建、上传步骤均通过。本地 Linux 另已完成 `cargo check`、`cargo check --features updater`，可选更新功能编译通过。
- GitHub 运行 [44697286630](https://github.com/xzcode/ex-toolbox/actions/runs/44697286630) 的 57 项单元/后台任务测试、10 项真实 Chromium 操作验收全部通过。界面验收耗时 16.5 秒，覆盖长整数 JSON、中文/二进制 Base64 往返、快捷搜索、敏感输入不持久化、正则超时恢复、Diff、批量部分失败隔离与本地 cURL 解析。
- 首轮运行 [44696636512](https://github.com/xzcode/ex-toolbox/actions/runs/44696636512) 曾在全部界面测试通过后，因 GitHub Actions artifact storage quota 已满而无法上传截图，导致依赖的安装包作业跳过。已改为私有草稿 Release 保存安装包、截图与校验文件；新运行的三平台安装包均已实际上传。
- 升级开发测试依赖到 Vitest 5.1.1 后重新通过 57 项测试与生产构建；npm audit 当前报告 0 个已知漏洞。

当前交付环境禁止 Chromium 创建所需进程通信套接字，首次本地 Playwright 尝试在浏览器启动阶段报 `socket(): Operation not permitted`。真实界面验收已在 GitHub runner 执行通过，截图通过草稿 Release 保存。

## v0.1.0 首版交付（历史记录）

安装包对应源提交：[`15ef5ae814a002bb082bfeb21d3752d92c0919f0`](https://github.com/xzcode/ex-toolbox/commit/15ef5ae814a002bb082bfeb21d3752d92c0919f0)。后续交接文档与发布导航修正不改变这些安装包中的应用代码。

下载：[仓库 Releases](https://github.com/xzcode/ex-toolbox/releases)，选择 **My Tools 0.1.0 · ready to install**，构建标签为 `build-v0.1.0-44697286630-1`。使用可管理仓库的 GitHub 账号登录后，在 Assets 下载。GitHub 编辑草稿后可能改变其临时 URL，因此这里使用稳定的列表入口与构建标签定位。

本次 [完整工作流](https://github.com/xzcode/ex-toolbox/actions/runs/44697286630) 已结束，结论为 **success**；质量检查、三平台打包和发布收尾均成功。

| 平台 | 安装包附件 | 大小（字节） |
| --- | --- | ---: |
| macOS Apple Silicon | `My.Tools_0.1.0_aarch64.dmg` | 2,733,450 |
| Windows x64 | `My.Tools_0.1.0_x64-setup.exe` | 2,177,995 |
| Linux x64（Ubuntu 24.04 构建） | `My.Tools_0.1.0_amd64.deb` | 3,225,934 |

同一草稿包含三个目标平台的 `SHA256SUMS-<target>.txt`，以及 `workbench.png`、`dark-theme.png`、`launcher.png` 三张真实浏览器界面截图。

GitHub 附件元数据记录的安装包 SHA-256：

```text
30d50e0b5ecf6e0f0b5456fbfcf155c1b098a508c1b0c2658b5a392bda3ee14d  My.Tools_0.1.0_aarch64.dmg
c2e8f393be94daf2a032a15c6360c437ae120ca913074219c0f40b7370570014  My.Tools_0.1.0_x64-setup.exe
ebce235fb1fb2b0a49297eef34cdc2b8c4e65f7e448de9c9c25a4be9e538d772  My.Tools_0.1.0_amd64.deb
```

## 使用方式

安装包查看仓库 Releases 中对应 `Desktop builds` 的私有草稿。macOS 选择 Apple Silicon `.dmg`，Windows 选择 x64 NSIS `.exe`；需要全部目标作业成功才能把草稿视为完整构建。

开发：`npm ci && npm run desktop:dev`。仅界面：`npm run dev`。功能验证：`npm run check`；UI：`npm run test:e2e`；原生：`cargo test --manifest-path src-tauri/Cargo.toml --locked`。

## 边界

- 默认仅持久化非内容偏好。工具正文和密钥只在会话内存。
- 单个导入文件 5 MiB，一批最多 20 个文件/总计 20 MiB。转换输出与批次有上限，不面向任意规模数据。
- 正则超时会销毁 Worker；不是后台长期运行任务。
- JWT 只解码，不验证签名；cURL 只解析，不执行；SQL 只格式化/生成文本。
- 树形视图限制深度/每层节点数；完整输出可在文本视图查看。
- 默认 macOS ad-hoc 签名，不含 Apple 公证；Windows 未配置商业签名。
- 自动更新代码与构建入口可选，未提供用户签名密钥或更新源，因此默认关闭。没有伪造发布源或把 GitHub 凭据嵌入客户端。
- 安装包已经在对应平台 runner 实际生成，原生单元测试通过；尚未在用户的 Mac/Windows 设备上手工安装和验收快捷键、托盘、剪贴板等系统交互。浏览器测试不代替这部分原生体验验收。
- Linux 包在 Ubuntu 24.04 构建，未宣称覆盖所有 Debian/Ubuntu 版本；其他发行版需要核对依赖或本机构建。

## 后续维护入口

先读 `AGENTS.md`。工具元数据在 `src/core/catalog.ts`；处理逻辑在 `src/core`；原生命令在 `src-tauri/src`；平台适配在 `src/platform/desktop.ts`。版本、签名和私有分发方式见 `docs/RELEASING.md`。
