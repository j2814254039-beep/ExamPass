# 离线英汉词典

在题目、解析、章节考点或原始资料里选中英文，点「查词」。也可以用练习页的「查词」或资料库的「查单词」直接输入。关闭词典就能继续阅读或答题。

- 输入 `studies` 可以查到 `study`。如果变形本身也有独立释义，例如 `running`，会优先展示它，点「原形 run」可以继续查原形。
- 输入 `algori` 可以从候选词中点选 `algorithm`。词库只收录部分短语，查不到时可以缩短选区。
- 输入、选词和按回车都在本机完成。只有点「用 AI 查询」或「用 AI 补充释义」才会将查询内容发送给配置的模型并按用量计费。本机最多保留 100 条 AI 释义，命中记录时不会重复请求。
- 题目和关联资料的 AI 查词费用计入所属题库。独立资料的费用只计入应用总用量。

## 词库与构建

采用 [ECDICT 的固定版本](https://github.com/skywind3000/ECDICT/tree/39cfb9672c0906b63569e0453c2e6abfb9ab182a)，[MIT 授权文本](../src/features/dictionary/LICENSE) 随应用打包。选取带考试标签或 BNC、FRQ 任一排名在前 20,000 的英文词条，补充常见计算机术语和课程释义，共 26,308 条。音标、词形与释义的覆盖范围因词而异。

日常构建直接嵌入仓库中的压缩词库，无需下载。需要重新生成时，从上述版本取出 `ecdict.csv`，确认其 SHA-256 为 `d1ecbdf9ee2b920afb6f430ca6b6bb9f559588cf0dff86e04bd255f9390843cc`，在项目根目录执行以下命令。

```bash
python3 scripts/dictionary.py /path/to/ecdict.csv
npm test
npm run build
```
