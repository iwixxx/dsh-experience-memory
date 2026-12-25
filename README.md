# Experience Memory for DeepSeek Harness

[English](README.en.md) · **简体中文**

本地 Cordis 工具插件。通过 stdio 调用 [Experience Memory](https://github.com/iwixxx/experience-memory) 的 Python MCP 服务。已在 Windows、Node 24.22.3、DSH 0.3.0-rc.4、Python 3.11.9 与 Experience Memory bfdaef8 上验证。

| DSH 工具 | MCP 工具 | 用途 |
| --- | --- | --- |
| experience_search | search_memory | 按需检索，默认 3 条，最多 10 条，来源和分数随结果返回 |
| experience_submit | add_memory | 可选。请求 DSH 审批后提交一条经验，返回收件回执 |

## 推荐安装方式

这是社区开发的本地 DSH bundle。插件启动已有的 Python MCP 后端，所有使用同一配置的工作区共享一个库。没有后台对话监听器。工具描述建议 Agent 在任务相关时检索，在最终答复前提出值得保留的经验，或者响应明确的保存请求。是否调用由 Agent 决定。保存建议应在正文写明项目和适用条件，项目名不提供访问隔离。

以下命令在 PowerShell 中执行。需要 Node 24.22.3 或兼容版本、pnpm、Python 3.11 和已安装的 DSH 0.3.0-rc.4。首次体验用新的示例库。已有用户可跳过创建示例库和环境的步骤，填写自己的解释器、仓库和数据库绝对路径，并选择与原库相同的向量模式。

```powershell
git clone https://github.com/iwixxx/experience-memory.git
git clone https://github.com/iwixxx/dsh-experience-memory.git
cd dsh-experience-memory
npm ci
$repo = (Resolve-Path ../experience-memory).Path
py -3.11 -m venv ../memory-venv
$python = (Resolve-Path ../memory-venv/Scripts/python.exe).Path
& $python -m pip install -r "$repo/requirements.txt"
& $python "$repo/scripts/demo.py" build-demo-db --db "$PWD/demo.db"
node configure.js --bundle $python $repo ./demo.db test --write
dsh plugin --profile web add "$PWD"
dsh web
```

去掉 `--write` 即只暴露搜索。配置生成器只新建文件，默认写到用户目录下的 `.dsh-experience-memory.json`，也可在配置和启动时指定同一绝对路径环境变量 `DSH_EXPERIENCE_CONFIG`。修改配置后重启。安装通过本地链接引用插件，请保留两个源码目录。可用 `dsh plugin --profile web remove dsh-experience-memory` 移除，不删除后端数据。插件需要当前轮次中的 DSH 审批服务，未获单次批准会拒绝写入。

## 临时试用（与上面的安装二选一）

准备相邻的 dsh-experience-memory 和 experience-memory 两个目录。以下 PowerShell 在插件目录执行。使用 Node 24.22.3 或兼容的更新版本。首次安装依赖需要网络。请选择尚未使用的演示数据库路径。

```powershell
npm ci
$repo = (Resolve-Path ../experience-memory).Path
py -3.11 -m venv ../memory-venv
$python = (Resolve-Path ../memory-venv/Scripts/python.exe).Path
& $python -m pip install -r "$repo/requirements.txt"
& $python "$repo/scripts/demo.py" build-demo-db --db "$PWD/demo.db"
node configure.js $python $repo ./demo.db test
npx --yes @deepseek-ai/dsh@0.3.0-rc.4 web --patch ./memory.local.yml --host 127.0.0.1
```

配置生成器使用绝对路径，拒绝覆盖现有配置。移动插件或 Python 环境后需要更新配置。Web 打开后，在设置中配置模型，选择一个无私密文件的测试工作区。发送以下请求。

> 请调用 experience_search，查询 HTTP timeout retry deadline，最多返回一条，说明来源和建议。

演示库预期命中 Set bounded HTTP timeouts。test 模式使用确定性测试向量。插件只在工具被调用时启动服务，卸载时关闭连接。

## 写入与隔离

- 默认只暴露检索。要测试提交，在独立演示配置里将 allowWrite 改成 true 后重新启动，也可在首次生成配置时在 test 后加 --write。审核标题、正文和可选来源。只有 DSH approval 返回 allowed-once 才会调用 add_memory。审批策略由宿主管理。若批准后请求超时，先核对收件箱，避免重复写入。
- 离线演示可对已存在的相同标题和正文补充一个新的真实来源。全新内容的归并需要在 Experience Memory 中配置 Reconciler。回执仅表示已提交，不能保证立即可以检索。
- 同一配置中的工作区共享一个数据库。如果需要严格隔离，请分别使用独立数据库和配置。只关闭提交工具并不能阻止 Python 服务处理数据库里原有的待办，也不阻止检索记录写入。
- 检索结果会进入模型上下文。只接入你同意让模型读取的库。按后端文档配置 real 或 auto，并与已有向量匹配。后端读取其自身配置及 .env 文件。插件不复制宿主密钥。不要将本机配置、数据库或 Web 登录链接上传。
- 当前版本只实现按需调用，无自动注入、自动总结或远程同步。DSH 为预览版，升级前重新测试。

## 验证

```powershell
$env:EM_REPO = $repo
$env:EM_PYTHON = $python
npm test
```

未设环境变量时跳过集成测试。集成测试临时创建合成库，通过官方 Cordis 和工具注册表执行搜索，模拟批准后调用真实 Python 服务提交来源，并再次检索确认。测试不会调用付费模型。Web 用户交互与真实模型选用工具需要另行验证。
